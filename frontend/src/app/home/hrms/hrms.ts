import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import {
  Advance,
  AuditRecord,
  AttendanceStatus,
  HrmsApi,
  Payroll,
  Payment,
  Worker,
} from './hrms-api.service';
import { downloadCsv } from '../report-export';

type AttendanceChoice = 'unrecorded' | AttendanceStatus;
type HrmsSection = 'attendance' | 'payroll' | 'workers';

interface WeekDay {
  date: string;
  label: string;
  dayNumber: string;
}

@Component({
  imports: [],
  selector: 'app-hrms',
  templateUrl: './hrms.html',
})
export class Hrms implements OnInit {
  private readonly api = inject(HrmsApi);
  private loadSequence = 0;

  protected readonly workers = signal<Worker[]>([]);
  protected readonly payroll = signal<Payroll[]>([]);
  protected readonly advances = signal<Advance[]>([]);
  protected readonly settlements = signal<Payment[]>([]);
  protected readonly auditRecords = signal<AuditRecord[]>([]);
  protected readonly auditTitle = signal('');
  protected readonly auditError = signal('');
  protected readonly auditLoading = signal(false);
  protected readonly auditDialogOpen = signal(false);
  protected readonly loading = signal(true);
  protected readonly pageError = signal('');
  protected readonly selectedSection = signal<HrmsSection>('attendance');
  protected readonly selectedWeek = signal(this.getMonday(new Date()));
  protected readonly workerFormOpen = signal(false);
  protected readonly editingWorker = signal<Worker | null>(null);
  protected readonly editingAdvance = signal<Advance | null>(null);
  protected readonly advanceWorkerId = signal<number | ''>('');
  protected readonly advanceDayIndex = signal(this.getCurrentWorkDayIndex());
  protected readonly advanceFormOpen = signal(false);
  protected readonly paymentWorker = signal<Worker | null>(null);
  protected readonly paymentDeduction = signal(0);
  protected readonly paymentError = signal('');
  protected readonly deleteCandidate = signal<Worker | null>(null);
  protected readonly deleteError = signal('');
  protected readonly archivedVisible = signal(false);
  protected readonly formError = signal('');
  protected readonly printWorkerIds = signal<number[]>([]);

  protected readonly weekDays = computed<WeekDay[]>(() => {
    const start = new Date(`${this.selectedWeek()}T12:00:00`);
    const labels = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

    return labels.map((label, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return {
        date: this.toIsoDate(date),
        label,
        dayNumber: new Intl.DateTimeFormat('fr-FR', { day: '2-digit' }).format(date),
      };
    });
  });

  protected readonly activeWorkers = computed(() =>
    this.workers().filter((worker) => worker.active),
  );
  protected readonly archivedWorkers = computed(() =>
    this.workers().filter((worker) => !worker.active),
  );
  protected readonly allWorkersSettled = computed(
    () =>
      this.activeWorkers().length > 0 &&
      this.activeWorkers().every((worker) => this.isWeekSettled(worker.id)),
  );
  protected readonly advanceEligibleWorkers = computed(() =>
    this.activeWorkers().filter((worker) => !this.isWeekSettled(worker.id)),
  );
  protected readonly recentAdvances = computed(() => {
    const weekStart = this.selectedWeek();
    return this.advances()
      .filter(
        (advance) =>
          this.getMonday(new Date(`${advance.date}T12:00:00`)) === weekStart,
      )
      .sort((left, right) => right.date.localeCompare(left.date));
  });
  protected readonly weeklyAdvanceTotal = computed(() =>
    this.advances()
      .filter((advance) => this.getMonday(new Date(`${advance.date}T12:00:00`)) === this.selectedWeek())
      .reduce((total, advance) => total + advance.amount, 0),
  );
  protected readonly recentSettlements = computed(() => {
    const weekStart = this.selectedWeek();
    return this.settlements()
      .filter((payment) => payment.weekStart === weekStart)
      .sort((left, right) => right.paidOn.localeCompare(left.paidOn));
  });
  protected readonly accruedWagesTotal = computed(() =>
    this.activeWorkers().reduce((total, worker) => total + this.getEarnedPay(worker), 0),
  );
  protected readonly settledPayrollTotal = computed(() =>
    this.settlements()
      .filter((payment) => payment.weekStart === this.selectedWeek())
      .reduce((total, payment) => total + payment.cashPaid, 0),
  );

  ngOnInit(): void {
    void this.loadData();
  }

  protected async loadData(): Promise<void> {
    const sequence = ++this.loadSequence;
    this.loading.set(true);
    this.pageError.set('');
    try {
      const [workers, payroll, advances, settlements] = await Promise.all([
        this.api.getWorkers(this.selectedWeek()),
        this.api.getPayroll(this.selectedWeek()),
        this.api.getAdvances(),
        this.api.getPayments(),
      ]);
      if (sequence !== this.loadSequence) return;
      this.workers.set(workers);
      this.payroll.set(payroll);
      this.advances.set(advances);
      this.settlements.set(settlements);
    } catch (error: unknown) {
      if (sequence === this.loadSequence) this.pageError.set(this.getErrorMessage(error));
    } finally {
      if (sequence === this.loadSequence) this.loading.set(false);
    }
  }

  protected setSection(section: HrmsSection): void {
    this.selectedSection.set(section);
    this.formError.set('');
  }

  protected getWorkedDays(worker: Worker): number {
    return this.getPayroll(worker.id)?.daysWorked ??
      Object.entries(worker.attendance)
        .filter(([date]) => date >= this.selectedWeek() && date <= this.weekDays()[5].date)
        .reduce((days, [, status]) => days + (status === 'FULL_DAY' ? 1 : status === 'HALF_DAY' ? 0.5 : 0), 0);
  }

  protected getAttendance(worker: Worker, dayIndex: number): AttendanceChoice {
    return worker.attendance[this.weekDays()[dayIndex]?.date] ?? 'unrecorded';
  }

  protected getEarnedPay(worker: Worker): number {
    return this.getPayroll(worker.id)?.earnedPay ?? 0;
  }

  protected getAdvanceBalance(worker: Worker): number {
    const record = this.getPayroll(worker.id);
    return record?.payment?.carryOver ?? record?.advanceBalance ?? 0;
  }

  protected getPlannedDeduction(worker: Worker): number {
    const payment = this.getPayroll(worker.id)?.payment;
    return payment?.advanceDeduction ?? this.getPayroll(worker.id)?.maximumDeduction ?? 0;
  }

  protected getMaximumDeduction(worker: Worker): number {
    return this.getPayroll(worker.id)?.maximumDeduction ?? 0;
  }

  protected getPayAmount(worker: Worker): number {
    const payment = this.getPayroll(worker.id)?.payment;
    if (payment) return payment.cashPaid;
    const selected = this.paymentWorker()?.id === worker.id
      ? this.paymentDeduction()
      : this.getPlannedDeduction(worker);
    return Math.max(0, this.getEarnedPay(worker) - selected);
  }

  protected getCarryOut(worker: Worker): number {
    const payment = this.getPayroll(worker.id)?.payment;
    if (payment) return payment.carryOver;
    return Math.max(0, this.getAdvanceBalance(worker) - this.getPlannedDeduction(worker));
  }

  protected isWeekSettled(workerId: number): boolean {
    const payment = this.getPayroll(workerId)?.payment;
    return payment !== null && payment !== undefined;
  }

  protected hasCompleteAttendance(worker: Worker): boolean {
    return this.getPayroll(worker.id)?.attendanceComplete ?? this.weekDays().every(
      (day) => worker.attendance[day.date] !== undefined,
    );
  }

  protected canClosePayroll(worker: Worker): boolean {
    return (
      worker.active &&
      !this.isWeekSettled(worker.id) &&
      this.isExpectedPayrollWeek(worker) &&
      this.hasCompleteAttendance(worker)
    );
  }

  protected getPayrollStatus(worker: Worker): string {
    if (this.isWeekSettled(worker.id)) return 'Semaine réglée';
    if (!this.isExpectedPayrollWeek(worker)) return 'Clôturez les semaines précédentes';
    if (!this.hasCompleteAttendance(worker)) return 'Complétez les 6 présences';
    return 'Prêt à régler';
  }

  protected getAttendanceStatus(worker: Worker): string {
    const recorded = this.weekDays().filter((day) => worker.attendance[day.date] !== undefined).length;
    return `${recorded} / 6 jours saisis`;
  }

  protected getAdvanceAmount(workerId: number, dayIndex: number): number {
    const date = this.weekDays()[dayIndex]?.date;
    if (!date) return 0;
    return this.advances()
      .filter((advance) => advance.workerId === workerId && advance.date === date)
      .reduce((total, advance) => total + advance.amount, 0);
  }

  protected formatAmount(amount: number): string {
    return new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    }).format(amount);
  }

  protected formatDays(days: number): string {
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(days);
  }

  protected formatDate(date: string): string {
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(
      new Date(`${date}T12:00:00`),
    );
  }

  protected openWorkerForm(worker?: Worker): void {
    this.formError.set('');
    this.editingWorker.set(worker ?? null);
    this.workerFormOpen.set(true);
  }

  protected closeWorkerForm(): void {
    this.workerFormOpen.set(false);
    this.editingWorker.set(null);
    this.formError.set('');
  }

  protected async saveWorker(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);
    const workerData = {
      name: String(data.get('name') ?? '').trim(),
      role: String(data.get('role') ?? '').trim(),
      phone: String(data.get('phone') ?? '').trim(),
      weeklySalary: Number(data.get('weeklySalary')),
    };
    if (!workerData.name || !workerData.role || !Number.isFinite(workerData.weeklySalary) || workerData.weeklySalary <= 0) {
      this.formError.set('Vérifiez le nom, le poste et le salaire hebdomadaire.');
      return;
    }

    try {
      const current = this.editingWorker();
      if (current) await this.api.updateWorker(current.id, workerData);
      else await this.api.createWorker(workerData);
      this.closeWorkerForm();
      await this.loadData();
    } catch (error: unknown) {
      this.formError.set(this.getErrorMessage(error));
    }
  }

  protected async setAttendance(workerId: number, dayIndex: number, event: Event): Promise<void> {
    const status = (event.target as HTMLSelectElement).value as AttendanceChoice;
    if (!['unrecorded', 'ABSENT', 'HALF_DAY', 'FULL_DAY'].includes(status) || this.isWeekSettled(workerId)) {
      return;
    }
    try {
      await this.api.setAttendance(workerId, this.weekDays()[dayIndex].date, status === 'unrecorded' ? null : status);
      await this.loadData();
    } catch (error: unknown) {
      this.pageError.set(this.getErrorMessage(error));
    }
  }

  protected changeWeek(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (!value) return;
    this.selectedWeek.set(this.getMonday(new Date(`${value}T12:00:00`)));
    void this.loadData();
  }

  protected shiftWeek(offset: number): void {
    const date = new Date(`${this.selectedWeek()}T12:00:00`);
    date.setDate(date.getDate() + offset * 7);
    this.selectedWeek.set(this.toIsoDate(date));
    void this.loadData();
  }

  protected openAdvanceForm(workerId: number | '' = '', advance?: Advance): void {
    this.formError.set('');
    this.editingAdvance.set(advance ?? null);
    this.advanceWorkerId.set(advance?.workerId ?? workerId);
    this.advanceDayIndex.set(advance ? this.getDayIndex(advance.date) : this.getCurrentWorkDayIndex());
    this.advanceFormOpen.set(true);
  }

  protected selectAdvanceWorker(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.advanceWorkerId.set(value ? Number(value) : '');
  }

  protected selectAdvanceDay(event: Event): void {
    this.advanceDayIndex.set(Number((event.target as HTMLSelectElement).value));
  }

  protected closeAdvanceForm(): void {
    this.advanceWorkerId.set('');
    this.advanceDayIndex.set(this.getCurrentWorkDayIndex());
    this.editingAdvance.set(null);
    this.advanceFormOpen.set(false);
    this.formError.set('');
  }

  protected async saveAdvance(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const workerId = this.editingAdvance()?.workerId ?? this.advanceWorkerId();
    const date = this.shiftedDate(this.selectedWeek(), this.advanceDayIndex());
    const amount = Number(data.get('amount'));
    const note = String(data.get('note') ?? '').trim();
    const selectedWorker = typeof workerId === 'number'
      ? this.workers().find((worker) => worker.id === workerId && worker.active)
      : undefined;

    if (
      typeof workerId !== 'number' ||
      !selectedWorker ||
      this.getMonday(new Date(`${date}T12:00:00`)) !== this.selectedWeek() ||
      this.isWeekSettled(workerId) ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      this.formError.set('Vérifiez le travailleur, la semaine et le montant de l’avance.');
      return;
    }
    try {
      const advance = this.editingAdvance();
      if (advance) {
        await this.api.updateAdvance(advance.id, { amount, date, note: note || null });
      } else {
        await this.api.createAdvance(workerId, { amount, date, note: note || null });
      }
      this.closeAdvanceForm();
      await this.loadData();
    } catch (error: unknown) {
      this.formError.set(this.getErrorMessage(error));
    }
  }

  protected async deleteAdvance(advance: Advance): Promise<void> {
    if (
      !window.confirm(
        `Supprimer l’avance de ${this.formatAmount(advance.amount)} pour ${advance.workerName} ?`,
      )
    ) {
      return;
    }
    try {
      await this.api.deleteAdvance(advance.id);
      await this.loadData();
    } catch (error: unknown) {
      this.pageError.set(this.getErrorMessage(error));
    }
  }

  protected openPaymentConfirmation(worker: Worker): void {
    if (!this.canClosePayroll(worker)) return;
    this.paymentDeduction.set(this.getPlannedDeduction(worker));
    this.paymentError.set('');
    this.paymentWorker.set(worker);
  }

  protected setPaymentDeduction(event: Event): void {
    this.paymentDeduction.set(Number((event.target as HTMLInputElement).value));
  }

  protected closePaymentConfirmation(): void {
    this.paymentWorker.set(null);
    this.paymentError.set('');
  }

  protected async confirmPayment(): Promise<void> {
    const worker = this.paymentWorker();
    const deduction = this.paymentDeduction();
    const maximum = worker ? this.getPayroll(worker.id)?.maximumDeduction ?? 0 : 0;
    if (!worker || !this.canClosePayroll(worker)) return;
    if (!Number.isFinite(deduction) || deduction < 0 || deduction > maximum) {
      this.paymentError.set('La déduction doit être comprise entre 0 et le maximum indiqué.');
      return;
    }

    try {
      await this.api.settlePayroll(worker.id, this.selectedWeek(), deduction);
      this.closePaymentConfirmation();
      await this.loadData();
    } catch (error: unknown) {
      this.paymentError.set(this.getErrorMessage(error));
    }
  }

  protected async openAuditHistory(
    entityType: AuditRecord['entityType'],
    entityId: number,
    title: string,
  ): Promise<void> {
    this.auditTitle.set(title);
    this.auditRecords.set([]);
    this.auditError.set('');
    this.auditLoading.set(true);
    this.auditDialogOpen.set(true);
    try {
      this.auditRecords.set(await this.api.getAuditHistory(entityType, entityId));
    } catch (error: unknown) {
      this.auditError.set(this.getErrorMessage(error));
    } finally {
      this.auditLoading.set(false);
    }
  }

  protected closeAuditHistory(): void {
    this.auditDialogOpen.set(false);
    this.auditError.set('');
  }

  protected exportPayrollCsv(): void {
    downloadCsv(
      `paie-${this.selectedWeek()}.csv`,
      this.settlements(),
      [
        { header: 'Travailleur', value: (payment) => payment.workerName },
        { header: 'Semaine', value: (payment) => payment.weekStart },
        { header: 'Date de règlement', value: (payment) => payment.paidOn },
        { header: 'Salaire acquis', value: (payment) => payment.earnedPay },
        { header: 'Avances déduites', value: (payment) => payment.advanceDeduction },
        { header: 'Montant payé', value: (payment) => payment.cashPaid },
        { header: 'Solde reporté', value: (payment) => payment.carryOver },
        { header: 'Réglé par', value: (payment) => payment.paidBy },
      ],
    );
  }

  protected printPayroll(workerId?: number): void {
    const workers = workerId == null
      ? this.activeWorkers()
      : this.activeWorkers().filter((worker) => worker.id === workerId);
    if (workers.length === 0) return;
    this.printWorkerIds.set(workers.map((worker) => worker.id));
    document.body.classList.add('hrms-payroll-print-mode');
    window.setTimeout(() => window.print(), 0);
  }

  protected printableWorkers(): Worker[] {
    const selected = new Set(this.printWorkerIds());
    return this.activeWorkers().filter((worker) => selected.has(worker.id));
  }

  protected getWeekAdvances(workerId: number): Advance[] {
    return this.recentAdvances().filter((advance) => advance.workerId === workerId);
  }

  protected getDayAdvances(workerId: number, date: string): Advance[] {
    return this.recentAdvances().filter(
      (advance) => advance.workerId === workerId && advance.date === date,
    );
  }

  protected getWeekAdvanceTotal(workerId: number): number {
    return this.getWeekAdvances(workerId)
      .reduce((total, advance) => total + Math.round(advance.amount * 1000), 0) / 1000;
  }

  protected attendanceLabel(status: AttendanceChoice): string {
    switch (status) {
      case 'FULL_DAY':
        return 'Journée complète';
      case 'HALF_DAY':
        return 'Demi-journée';
      case 'ABSENT':
        return 'Absent';
      default:
        return 'Non saisie';
    }
  }

  protected getWeekPayment(workerId: number): Payment | null {
    return this.getPayroll(workerId)?.payment ?? null;
  }

  protected getTotalPaidThisWeek(workerId: number): number {
    const advances = Math.round(this.getWeekAdvanceTotal(workerId) * 1000);
    const paid = Math.round((this.getWeekPayment(workerId)?.cashPaid ?? 0) * 1000);
    return (advances + paid) / 1000;
  }

  protected getRemainingPay(workerId: number): number {
    const payroll = this.getPayroll(workerId);
    if (!payroll) return 0;
    const gross = Math.round(payroll.earnedPay * 1000);
    const paid = Math.round((payroll.payment?.cashPaid ?? 0) * 1000);
    const deducted = Math.round((payroll.payment?.advanceDeduction ?? 0) * 1000);
    return Math.max(0, gross - paid - deducted) / 1000;
  }

  @HostListener('window:afterprint')
  protected finishPayrollPrint(): void {
    document.body.classList.remove('hrms-payroll-print-mode');
    this.printWorkerIds.set([]);
  }

  protected isExpectedPayrollWeek(worker: Worker): boolean {
    const lastSettlement = this.settlements()
      .filter((payment) => payment.workerId === worker.id)
      .sort((left, right) => right.weekStart.localeCompare(left.weekStart))[0];
    const expectedWeek = lastSettlement
      ? this.shiftedDate(lastSettlement.weekStart, 7)
      : worker.createdWeek;
    return this.selectedWeek() === expectedWeek;
  }

  protected requestDelete(worker: Worker): void {
    this.deleteCandidate.set(worker);
    this.deleteError.set('');
  }

  protected closeDeleteConfirmation(): void {
    this.deleteCandidate.set(null);
    this.deleteError.set('');
  }

  protected hasWorkerHistory(worker: Worker): boolean {
    return (
      this.advances().some((advance) => advance.workerId === worker.id) ||
      this.settlements().some((payment) => payment.workerId === worker.id) ||
      Object.keys(worker.attendance).length > 0
    );
  }

  protected async confirmDelete(): Promise<void> {
    const worker = this.deleteCandidate();
    if (!worker) return;
    if (this.hasWorkerHistory(worker)) {
      this.deleteError.set('Cette fiche contient un historique. Archivez-la pour préserver les présences et paiements.');
      return;
    }
    try {
      await this.api.deleteWorker(worker.id);
      this.closeDeleteConfirmation();
      await this.loadData();
    } catch (error: unknown) {
      this.deleteError.set(this.getErrorMessage(error));
    }
  }

  protected async archiveWorker(workerId: number): Promise<void> {
    try {
      await this.api.setWorkerActive(workerId, false);
      await this.loadData();
    } catch (error: unknown) {
      this.pageError.set(this.getErrorMessage(error));
    }
  }

  protected async restoreWorker(workerId: number): Promise<void> {
    try {
      await this.api.setWorkerActive(workerId, true);
      await this.loadData();
    } catch (error: unknown) {
      this.pageError.set(this.getErrorMessage(error));
    }
  }

  protected toggleArchived(): void {
    this.archivedVisible.update((visible) => !visible);
  }

  private getPayroll(workerId: number): Payroll | undefined {
    return this.payroll().find((record) => record.workerId === workerId);
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = typeof error.error?.message === 'string' ? error.error.message : '';
      if (message) return message;
      if (error.status === 0) return 'Le serveur HRMS est indisponible. Vérifiez que le serveur est démarré.';
      if (error.status === 401) return 'Votre session a expiré. Reconnectez-vous pour continuer.';
    }
    return 'L’opération a échoué. Réessayez et vérifiez les informations saisies.';
  }

  private getMonday(date: Date): string {
    const monday = new Date(date);
    monday.setHours(12, 0, 0, 0);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return this.toIsoDate(monday);
  }

  private shiftedDate(date: string, days: number): string {
    const shifted = new Date(`${date}T12:00:00`);
    shifted.setDate(shifted.getDate() + days);
    return this.toIsoDate(shifted);
  }

  private getDayIndex(date: string): number {
    const day = new Date(`${date}T12:00:00`);
    return (day.getDay() + 6) % 7;
  }

  private getCurrentWorkDayIndex(): number {
    const dayIndex = (new Date().getDay() + 6) % 7;
    return dayIndex < 6 ? dayIndex : 0;
  }

  private toIsoDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
