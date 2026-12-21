import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  Advance,
  AuditRecord,
  CashDirection,
  HrmsApi,
  MoneyMovement,
  MoneyPool,
  Payment,
  PoolSummary,
  Worker,
} from './hrms/hrms-api.service';
import { downloadCsv, printReport } from './report-export';
import { AuthService } from '../auth.service';
import { Isuzu } from './isuzu/isuzu';
import {
  PlateauCarrier,
  PlateauCarrierStatus,
  PlateauDashboard,
  PlateauSpecialApi,
} from './plateau-special/plateau-special-api.service';

interface WorkerMonthStats {
  workerId: number;
  name: string;
  role: string;
  active: boolean;
  fullDays: number;
  halfDays: number;
  absentDays: number;
  attendanceRecords: number;
  attendedDayEquivalents: number;
  attendanceRate: number | null;
  advanceCount: number;
  advancesPaid: number;
  advanceAmountsByDay: number[];
  paymentCount: number;
  payrollCashPaid: number;
}

interface WeekMonthStats {
  weekStart: string;
  fullDays: number;
  halfDays: number;
  absentDays: number;
  advancesPaid: number;
  payrollCashPaid: number;
  otherCashOutflow: number;
  cashInflow: number;
  attendanceRate: number | null;
  totalCashOutflow: number;
  outflowWidth: number;
}

interface CompanyTransaction {
  id: string;
  auditType: AuditRecord['entityType'];
  auditId: number;
  direction: CashDirection;
  moneyPool: MoneyPool;
  category: string;
  description: string;
  occurredOn: string;
  amount: number;
}

interface TrackingMember {
  name: string;
  bureauWithdrawals: number;
  bankWithdrawals: number;
  bureauIncome: number;
  bankIncome: number;
}

interface TrackingMonthStats {
  members: TrackingMember[];
}

interface HrmsMonthStats {
  activeWorkerCount: number;
  attendanceRecords: number;
  fullDays: number;
  halfDays: number;
  absentDays: number;
  attendanceRate: number | null;
  advanceCount: number;
  advancesPaid: number;
  averageAdvancePerWeek: number;
  advanceDayAverages: number[];
  outstandingAdvanceBalance: number;
  paymentCount: number;
  payrollCashPaid: number;
  payrollCarryOver: number;
  advanceDeducted: number;
  otherCashOutflow: number;
  totalCashInflow: number;
  totalCashOutflow: number;
  netCashMovement: number;
  workers: WorkerMonthStats[];
  weeks: WeekMonthStats[];
  transactions: CompanyTransaction[];
  tracking: TrackingMonthStats;
}

interface AnnualMonthStats {
  key: string;
  label: string;
  inflow: number;
  outflow: number;
  net: number;
}

interface AnnualFinanceStats {
  year: number;
  totalInflow: number;
  totalOutflow: number;
  netCashMovement: number;
  payrollPaid: number;
  advancesPaid: number;
  otherExpenses: number;
  transactionCount: number;
  averageMonthlyInflow: number;
  averageMonthlyOutflow: number;
  chartMaximum: number;
  bestIncomeMonth: AnnualMonthStats | null;
  highestExpenseMonth: AnnualMonthStats | null;
  months: AnnualMonthStats[];
}

interface WeekMonthBuilder {
  weekStart: string;
  fullDays: number;
  halfDays: number;
  absentDays: number;
  advancesPaid: number;
  payrollCashPaid: number;
  otherCashOutflow: number;
  cashInflow: number;
}

interface MoneyMovementDraft {
  direction: CashDirection;
  moneyPool: MoneyPool;
  category: string;
  amount: string;
  occurredOn: string;
  description: string;
}

@Component({
  imports: [Isuzu],
  selector: 'app-home-dashboard',
  templateUrl: './home-dashboard.html',
})
export class HomeDashboard implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly hrmsApi = inject(HrmsApi);
  private readonly plateauApi = inject(PlateauSpecialApi);
  private loadSequence = 0;
  private annualLoadSequence = 0;
  private plateauLoadSequence = 0;

  protected readonly selectedMonth = signal(this.getMonthKey(new Date()));
  protected readonly maxMonth = this.getMonthKey(new Date());
  protected readonly maxDate = this.toIsoDate(new Date());
  protected readonly personalSpendingStartDate = '2024-06-16';
  protected readonly annualYear = signal(new Date().getFullYear());
  protected readonly maxYear = new Date().getFullYear();
  protected readonly selectedMonthStart = computed(() => `${this.selectedMonth()}-01`);
  protected readonly selectedMonthEnd = computed(
    () => this.getMonthBounds(this.selectedMonth()).end,
  );
  protected readonly monthLabel = computed(() => this.formatMonth(this.selectedMonth()));
  protected readonly selectedFinanceWeek = signal('ALL');
  protected readonly hrmsLoading = signal(true);
  protected readonly hrmsError = signal('');
  protected readonly hrmsStats = signal<HrmsMonthStats | null>(null);
  protected readonly annualLoading = signal(true);
  protected readonly annualError = signal('');
  protected readonly annualStats = signal<AnnualFinanceStats | null>(null);
  protected readonly poolSummary = signal<PoolSummary>({
    bureauTotal: 0,
    bankTotal: 0,
    companyTotal: 0,
  });
  protected readonly filteredTransactions = computed(() => {
    const stats = this.hrmsStats();
    const selectedWeek = this.selectedFinanceWeek();
    if (!stats) return [];
    if (selectedWeek === 'ALL') return stats.transactions;

    return stats.transactions.filter(
      (transaction) => this.getWeekStart(transaction.occurredOn) === selectedWeek,
    );
  });
  protected readonly plateauLoading = signal(true);
  protected readonly plateauError = signal('');
  protected readonly plateauDashboard = signal<PlateauDashboard | null>(null);
  protected readonly recentPlateauCarriers = computed<PlateauCarrier[]>(() =>
    [...(this.plateauDashboard()?.carriers ?? [])]
      .sort((first, second) => second.createdOn.localeCompare(first.createdOn))
      .slice(0, 5),
  );
  protected readonly trackingPeriodStats = computed<TrackingMonthStats | null>(() => {
    return this.hrmsStats()?.tracking ?? null;
  });
  protected readonly movementSubmitting = signal(false);
  protected readonly movementError = signal('');
  protected readonly movementFeedback = signal('');
  protected readonly auditRecords = signal<AuditRecord[]>([]);
  protected readonly auditTitle = signal('');
  protected readonly auditError = signal('');
  protected readonly auditLoading = signal(false);
  protected readonly auditDialogOpen = signal(false);
  protected readonly movementDraft = signal<MoneyMovementDraft>(this.createMovementDraft('INFLOW'));
  protected readonly personalSpending = signal(false);
  @ViewChild('movementDialog', { static: true })
  private movementDialog?: ElementRef<HTMLDialogElement>;

  ngOnInit(): void {
    void this.loadMonth();
    void this.loadAnnualStats();
    void this.loadPlateauDashboard();
  }

  protected async loadPlateauDashboard(): Promise<void> {
    const sequence = ++this.plateauLoadSequence;
    this.plateauLoading.set(true);
    this.plateauError.set('');

    try {
      const dashboard = await this.plateauApi.getDashboard();
      if (sequence === this.plateauLoadSequence) this.plateauDashboard.set(dashboard);
    } catch (error: unknown) {
      if (sequence === this.plateauLoadSequence) {
        this.plateauError.set(this.getPlateauErrorMessage(error));
      }
    } finally {
      if (sequence === this.plateauLoadSequence) this.plateauLoading.set(false);
    }
  }

  protected plateauStatusWidth(count: number): number {
    const total = this.plateauDashboard()?.summary.totalCount ?? 0;
    return total > 0 ? Math.max(0, Math.min((count / total) * 100, 100)) : 0;
  }

  protected plateauStatusLabel(status: PlateauCarrierStatus): string {
    switch (status) {
      case 'IN_PROGRESS':
        return 'En fabrication';
      case 'DELIVERED':
        return 'Livré · à régler';
      case 'PAID':
        return 'Réglé';
    }
  }

  protected async loadMonth(): Promise<void> {
    const sequence = ++this.loadSequence;
    const month = this.selectedMonth();
    this.hrmsLoading.set(true);
    this.hrmsError.set('');
    this.hrmsStats.set(null);

    try {
      const weekStarts = this.getWeekStarts(month);
      const { start, end } = this.getMonthBounds(month);
      const [
        advances,
        payments,
        workerWeeks,
        movements,
        trackableMovements,
        poolSummary,
      ] = await Promise.all([
        this.hrmsApi.getAdvances(),
        this.hrmsApi.getPayments(),
        Promise.all(weekStarts.map((weekStart) => this.hrmsApi.getWorkers(weekStart))),
        this.hrmsApi.getMoneyMovements(start, end),
        this.hrmsApi.getTrackableMoneyMovements(),
        this.hrmsApi.getPoolSummary(),
      ]);
      if (sequence !== this.loadSequence) return;
      this.poolSummary.set(poolSummary);
      this.hrmsStats.set(
        this.buildMonthStats(
          month,
          workerWeeks,
          advances,
          payments,
          movements,
          trackableMovements,
        ),
      );
    } catch (error: unknown) {
      if (sequence === this.loadSequence) this.hrmsError.set(this.getErrorMessage(error));
    } finally {
      if (sequence === this.loadSequence) this.hrmsLoading.set(false);
    }
  }

  protected async loadAnnualStats(): Promise<void> {
    const sequence = ++this.annualLoadSequence;
    const year = this.annualYear();
    this.annualLoading.set(true);
    this.annualError.set('');
    this.annualStats.set(null);

    try {
      const start = `${year}-01-01`;
      const end = `${year}-12-31`;
      const [advances, payments, movements, trackableMovements] = await Promise.all([
        this.hrmsApi.getAdvances(),
        this.hrmsApi.getPayments(),
        this.hrmsApi.getMoneyMovements(start, end),
        this.hrmsApi.getTrackableMoneyMovements(),
      ]);
      if (sequence !== this.annualLoadSequence) return;
      this.annualStats.set(
        this.buildAnnualStats(year, advances, payments, movements, trackableMovements),
      );
    } catch (error: unknown) {
      if (sequence === this.annualLoadSequence) {
        this.annualError.set(this.getErrorMessage(error));
      }
    } finally {
      if (sequence === this.annualLoadSequence) this.annualLoading.set(false);
    }
  }

  protected changeMonth(event: Event): void {
    const month = (event.target as HTMLInputElement).value;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > this.maxMonth) {
      this.hrmsError.set('Choisissez un mois valide qui n’est pas dans le futur.');
      return;
    }

    this.selectedMonth.set(month);
    this.selectedFinanceWeek.set('ALL');
    void this.loadMonth();
  }

  protected changeAnnualYear(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const year = Number(value);
    if (!/^\d{4}$/.test(value) || year < 2000 || year > this.maxYear) {
      this.annualError.set(`Choisissez une année entre 2000 et ${this.maxYear}.`);
      return;
    }

    this.annualYear.set(year);
    void this.loadAnnualStats();
  }

  protected changeFinanceWeek(event: Event): void {
    this.selectedFinanceWeek.set((event.target as HTMLSelectElement).value);
  }

  protected async openAuditHistory(transaction: CompanyTransaction): Promise<void> {
    this.auditTitle.set(`${transaction.category} · ${transaction.description}`);
    this.auditRecords.set([]);
    this.auditError.set('');
    this.auditLoading.set(true);
    this.auditDialogOpen.set(true);
    try {
      this.auditRecords.set(
        await this.hrmsApi.getAuditHistory(transaction.auditType, transaction.auditId),
      );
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

  protected exportFinanceCsv(): void {
    downloadCsv(
      `finances-${this.selectedMonth()}.csv`,
      this.filteredTransactions(),
      [
        { header: 'Date', value: (transaction) => transaction.occurredOn },
        { header: 'Type', value: (transaction) => transaction.direction },
        { header: 'Catégorie', value: (transaction) => transaction.category },
        { header: 'Description', value: (transaction) => transaction.description },
        { header: 'Montant', value: (transaction) => transaction.amount },
      ],
    );
  }

  protected printFinanceReport(): void {
    printReport('#company-finance-report');
  }

  protected openMovementForm(direction: CashDirection): void {
    this.personalSpending.set(false);
    this.movementDraft.set(this.createMovementDraft(direction));
    this.movementError.set('');
    this.movementFeedback.set('');
    const dialog = this.movementDialog?.nativeElement;
    if (!dialog) throw new Error('The money movement dialog is not available.');
    if (!dialog.open) dialog.showModal();
  }

  protected openPersonalSpendingForm(): void {
    this.personalSpending.set(true);
    this.movementDraft.set({
      ...this.createMovementDraft('OUTFLOW'),
      category: 'Spending',
    });
    this.movementError.set('');
    this.movementFeedback.set('');
    const dialog = this.movementDialog?.nativeElement;
    if (!dialog) throw new Error('The money movement dialog is not available.');
    if (!dialog.open) dialog.showModal();
  }

  protected closeMovementForm(): void {
    this.movementError.set('');
    this.personalSpending.set(false);
    this.movementDialog?.nativeElement.close();
  }

  protected closeMovementDialogOnBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeMovementForm();
  }

  protected handleMovementDialogClose(): void {
    this.movementError.set('');
    this.personalSpending.set(false);
  }

  protected updateMovementText(
    field: 'category' | 'amount' | 'occurredOn' | 'description',
    event: Event,
  ): void {
    const value = (event.target as HTMLInputElement).value;
    this.movementDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected updateMovementDirection(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value !== 'INFLOW' && value !== 'OUTFLOW') return;
    this.movementDraft.update((draft) => ({
      ...draft,
      direction: value,
      category: value === 'INFLOW' ? 'Ventes' : 'Autres dépenses',
    }));
  }

  protected updateMovementPool(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value !== 'BUREAU' && value !== 'BANK') return;
    this.movementDraft.update((draft) => ({ ...draft, moneyPool: value }));
  }

  protected async saveMovement(event: Event): Promise<void> {
    event.preventDefault();
    if (this.movementSubmitting()) return;

    const draft = this.movementDraft();
    const amount = Number(draft.amount);
    const isPersonalSpending = this.personalSpending();
    if (!draft.occurredOn || !Number.isFinite(amount) || amount <= 0) {
      this.movementError.set('Choisissez un fonds, une date et un montant supérieur à zéro.');
      return;
    }

    this.movementSubmitting.set(true);
    this.movementError.set('');
    this.movementFeedback.set('');
    try {
      const request = {
        amount,
        occurredOn: draft.occurredOn,
        description: draft.description.trim() || draft.category.trim() || null,
      };
      if (isPersonalSpending) {
        await this.hrmsApi.createMoneyMovement({
          direction: 'OUTFLOW',
          category: 'Spending',
          amount,
          occurredOn: draft.occurredOn,
          description: draft.description.trim(),
        });
      } else if (draft.direction === 'INFLOW') {
        await this.hrmsApi.addPoolEntry(draft.moneyPool, request);
      } else {
        await this.hrmsApi.withdrawPool(draft.moneyPool, request);
      }
      this.movementDialog?.nativeElement.close();
      this.movementFeedback.set(
        isPersonalSpending
          ? 'Dépense ajoutée.'
          : draft.direction === 'INFLOW'
          ? 'Entrée enregistrée.'
          : 'Retrait enregistré.',
      );
      const refreshes: Promise<void>[] = [this.loadMonth()];
      if (draft.occurredOn.startsWith(`${this.annualYear()}-`)) {
        refreshes.push(this.loadAnnualStats());
      }
      await Promise.all(refreshes);
    } catch (error: unknown) {
      this.movementError.set(this.getMovementErrorMessage(error));
    } finally {
      this.movementSubmitting.set(false);
    }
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

  protected formatRate(rate: number | null): string {
    return rate === null
      ? '—'
      : `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(rate)} %`;
  }

  protected annualBarHeight(value: number, maximum: number): number {
    return maximum > 0 && value > 0 ? Math.max((value / maximum) * 100, 2) : 0;
  }

  protected annualMonthDescription(month: AnnualMonthStats): string {
    return `${month.label} : entrées ${this.formatAmount(month.inflow)}, sorties ${this.formatAmount(month.outflow)}, net ${this.formatAmount(month.net)}`;
  }

  protected formatDate(date: string): string {
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(
      new Date(`${date}T12:00:00`),
    );
  }

  protected formatFinanceWeek(weekStart: string): string {
    const weekEndDate = new Date(`${weekStart}T12:00:00`);
    weekEndDate.setDate(weekEndDate.getDate() + 6);
    const start = weekStart < this.selectedMonthStart() ? this.selectedMonthStart() : weekStart;
    const weekEnd = this.toIsoDate(weekEndDate);
    const end = weekEnd > this.selectedMonthEnd() ? this.selectedMonthEnd() : weekEnd;
    return `Du ${this.formatDate(start)} au ${this.formatDate(end)}`;
  }

  private buildAnnualStats(
    year: number,
    advances: Advance[],
    payments: Payment[],
    movements: MoneyMovement[],
    trackableMovements: MoneyMovement[],
  ): AnnualFinanceStats {
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;
    const annualAdvances = advances.filter(
      (advance) => advance.date >= start && advance.date <= end,
    );
    const annualPayments = payments.filter(
      (payment) => payment.paidOn >= start && payment.paidOn <= end,
    );
    const personalSpendingIds = new Set(trackableMovements.map((movement) => movement.id));
    const manualMovements = movements.filter(
      (movement) =>
        movement.occurredOn >= start &&
        movement.occurredOn <= end &&
        movement.category !== 'WORKER_ADVANCE' &&
        movement.category !== 'WORKER_PAYROLL' &&
        !(movement.direction === 'OUTFLOW' && personalSpendingIds.has(movement.id)),
    );
    const monthlyTotals = new Map<string, { inflow: number; outflow: number }>();
    for (let monthNumber = 1; monthNumber <= 12; monthNumber += 1) {
      monthlyTotals.set(`${year}-${String(monthNumber).padStart(2, '0')}`, {
        inflow: 0,
        outflow: 0,
      });
    }

    const addToMonth = (date: string, direction: CashDirection, amount: number): void => {
      const month = monthlyTotals.get(date.slice(0, 7));
      if (!month) throw new Error(`Missing annual statistics bucket for ${date}.`);
      month[direction === 'INFLOW' ? 'inflow' : 'outflow'] += amount;
    };

    let advancesPaid = 0;
    for (const advance of annualAdvances) {
      advancesPaid += advance.amount;
      addToMonth(advance.date, 'OUTFLOW', advance.amount);
    }

    let payrollPaid = 0;
    for (const payment of annualPayments) {
      payrollPaid += payment.cashPaid;
      addToMonth(payment.paidOn, 'OUTFLOW', payment.cashPaid);
    }

    let totalInflow = 0;
    let otherExpenses = 0;
    for (const movement of manualMovements) {
      addToMonth(movement.occurredOn, movement.direction, movement.amount);
      if (movement.direction === 'INFLOW') totalInflow += movement.amount;
      else otherExpenses += movement.amount;
    }

    const months: AnnualMonthStats[] = Array.from({ length: 12 }, (_, index) => {
      const key = `${year}-${String(index + 1).padStart(2, '0')}`;
      const totals = monthlyTotals.get(key);
      if (!totals) throw new Error(`Missing annual statistics bucket for ${key}.`);
      const monthDate = new Date(year, index, 1, 12);
      return {
        key,
        label: new Intl.DateTimeFormat('fr-FR', { month: 'short' })
          .format(monthDate)
          .replace(/\.$/, ''),
        inflow: totals.inflow,
        outflow: totals.outflow,
        net: totals.inflow - totals.outflow,
      };
    });
    const totalOutflow = advancesPaid + payrollPaid + otherExpenses;
    const chartMaximum = Math.max(
      0,
      ...months.map((month) => Math.max(month.inflow, month.outflow)),
    );
    const monthsElapsed = year === this.maxYear ? new Date().getMonth() + 1 : 12;

    return {
      year,
      totalInflow,
      totalOutflow,
      netCashMovement: totalInflow - totalOutflow,
      payrollPaid,
      advancesPaid,
      otherExpenses,
      transactionCount: annualAdvances.length + annualPayments.length + manualMovements.length,
      averageMonthlyInflow: totalInflow / monthsElapsed,
      averageMonthlyOutflow: totalOutflow / monthsElapsed,
      chartMaximum,
      bestIncomeMonth:
        totalInflow > 0
          ? months.reduce((best, month) => (month.inflow > best.inflow ? month : best))
          : null,
      highestExpenseMonth:
        totalOutflow > 0
          ? months.reduce((highest, month) => (month.outflow > highest.outflow ? month : highest))
          : null,
      months,
    };
  }

  private buildMonthStats(
    month: string,
    workerWeeks: Worker[][],
    advances: Advance[],
    payments: Payment[],
    movements: MoneyMovement[],
    trackableMovements: MoneyMovement[],
  ): HrmsMonthStats {
    const { start, end } = this.getMonthBounds(month);
    const monthlyAdvanceRecords = advances.filter(
      (advance) => advance.date >= start && advance.date <= end,
    );
    const monthlyAdvances = monthlyAdvanceRecords;
    const monthlyPayments = payments.filter(
      (payment) => payment.paidOn >= start && payment.paidOn <= end,
    );
    const monthlyMovements = movements.filter(
      (movement) => movement.occurredOn >= start && movement.occurredOn <= end,
    );
    const financeMovements = monthlyMovements.filter(
      (movement) =>
        movement.category !== 'WORKER_ADVANCE' && movement.category !== 'WORKER_PAYROLL',
    );
    const personalSpendingIds = new Set(trackableMovements.map((movement) => movement.id));
    const companyMovements = financeMovements.filter(
      (movement) => movement.direction !== 'OUTFLOW' || !personalSpendingIds.has(movement.id),
    );
    const manualMovements = companyMovements;

    const workersById = new Map<number, Worker>();
    for (const weekWorkers of workerWeeks) {
      for (const worker of weekWorkers) {
        const existing = workersById.get(worker.id);
        workersById.set(worker.id, {
          ...worker,
          attendance: { ...existing?.attendance, ...worker.attendance },
        });
      }
    }

    const workerStats = new Map<number, WorkerMonthStats>();
    for (const worker of workersById.values()) {
      workerStats.set(worker.id, {
        workerId: worker.id,
        name: worker.name,
        role: worker.role,
        active: worker.active,
        fullDays: 0,
        halfDays: 0,
        absentDays: 0,
        attendanceRecords: 0,
        attendedDayEquivalents: 0,
        attendanceRate: null,
        advanceCount: 0,
        advancesPaid: 0,
        advanceAmountsByDay: [0, 0, 0, 0, 0, 0],
        paymentCount: 0,
        payrollCashPaid: 0,
      });
    }

    const weekBuilders = new Map<string, WeekMonthBuilder>(
      this.getWeekStarts(month).map((weekStart) => [
        weekStart,
        {
          weekStart,
          fullDays: 0,
          halfDays: 0,
          absentDays: 0,
          advancesPaid: 0,
          payrollCashPaid: 0,
          otherCashOutflow: 0,
          cashInflow: 0,
        },
      ]),
    );

    for (const worker of workersById.values()) {
      const workerStatsForMonth = workerStats.get(worker.id);
      if (!workerStatsForMonth) {
        throw new Error(`Missing monthly statistics for worker ${worker.id}.`);
      }

      for (const [date, status] of Object.entries(worker.attendance)) {
        if (date < start || date > end) continue;
        const week = weekBuilders.get(this.getWeekStart(date));
        if (!week) continue;

        workerStatsForMonth.attendanceRecords += 1;
        switch (status) {
          case 'FULL_DAY':
            workerStatsForMonth.fullDays += 1;
            week.fullDays += 1;
            break;
          case 'HALF_DAY':
            workerStatsForMonth.halfDays += 1;
            week.halfDays += 1;
            break;
          case 'ABSENT':
            workerStatsForMonth.absentDays += 1;
            week.absentDays += 1;
            break;
        }
      }
      workerStatsForMonth.attendedDayEquivalents =
        workerStatsForMonth.fullDays + workerStatsForMonth.halfDays / 2;
      workerStatsForMonth.attendanceRate = workerStatsForMonth.attendanceRecords
        ? (workerStatsForMonth.attendedDayEquivalents /
            workerStatsForMonth.attendanceRecords) *
          100
        : null;
    }

    let advanceCount = 0;
    let advancesPaid = 0;
    const advanceTotalsByDay = [0, 0, 0, 0, 0, 0];
    for (const advance of monthlyAdvances) {
      advanceCount += 1;
      advancesPaid += advance.amount;
      const worker = workerStats.get(advance.workerId);
      if (worker) {
        worker.advanceCount += 1;
        worker.advancesPaid += advance.amount;
      }
      const dayIndex = (new Date(`${advance.date}T12:00:00`).getDay() + 6) % 7;
      if (dayIndex < 6) {
        advanceTotalsByDay[dayIndex] += advance.amount;
        if (worker) worker.advanceAmountsByDay[dayIndex] += advance.amount;
      }
      const week = weekBuilders.get(this.getWeekStart(advance.date));
      if (week) week.advancesPaid += advance.amount;
    }

    let paymentCount = 0;
    let payrollCashPaid = 0;
    let payrollCarryOver = 0;
    let advanceDeducted = 0;
    for (const payment of monthlyPayments) {
      paymentCount += 1;
      payrollCashPaid += payment.cashPaid;
      payrollCarryOver += payment.carryOver;
      advanceDeducted += payment.advanceDeduction;
      const worker = workerStats.get(payment.workerId);
      if (worker) {
        worker.paymentCount += 1;
        worker.payrollCashPaid += payment.cashPaid;
      }
      const week = weekBuilders.get(this.getWeekStart(payment.paidOn));
      if (week) week.payrollCashPaid += payment.cashPaid;
    }

    let totalCashInflow = 0;
    let otherCashOutflow = 0;
    for (const movement of manualMovements) {
      const week = weekBuilders.get(this.getWeekStart(movement.occurredOn));
      if (movement.direction === 'INFLOW') {
        totalCashInflow += movement.amount;
        if (week) week.cashInflow += movement.amount;
      } else {
        otherCashOutflow += movement.amount;
        if (week) week.otherCashOutflow += movement.amount;
      }
    }

    const outstandingAdvanceBalance = advances.reduce(
      (total, advance) => total + advance.remainingBalance,
      0,
      );
    const weekValues = [...weekBuilders.values()];
    const maxWeeklyOutflow = Math.max(
      0,
      ...weekValues.map(
        (week) => week.advancesPaid + week.payrollCashPaid + week.otherCashOutflow,
      ),
    );
    const weeks: WeekMonthStats[] = weekValues.map((week) => {
      const attendanceRecords = week.fullDays + week.halfDays + week.absentDays;
      const attendanceRate = attendanceRecords
        ? ((week.fullDays + week.halfDays / 2) / attendanceRecords) * 100
        : null;
      const totalCashOutflow =
        week.advancesPaid + week.payrollCashPaid + week.otherCashOutflow;
      return {
        ...week,
        attendanceRate,
        totalCashOutflow,
        outflowWidth: maxWeeklyOutflow ? (totalCashOutflow / maxWeeklyOutflow) * 100 : 0,
      };
    });

    const workers = [...workerStats.values()].sort((left, right) =>
      left.name.localeCompare(right.name, 'fr'),
    );
    const fullDays = workers.reduce((total, worker) => total + worker.fullDays, 0);
    const halfDays = workers.reduce((total, worker) => total + worker.halfDays, 0);
    const absentDays = workers.reduce((total, worker) => total + worker.absentDays, 0);
    const attendanceRecords = fullDays + halfDays + absentDays;
    const totalCashOutflow = advancesPaid + payrollCashPaid + otherCashOutflow;
    const transactions: CompanyTransaction[] = [
      ...monthlyAdvanceRecords.map((advance) => ({
        id: `advance-${advance.id}`,
        auditType: 'ADVANCE' as const,
        auditId: advance.id,
        direction: 'OUTFLOW' as const,
        moneyPool: 'BUREAU' as const,
        category: 'Avance salarié',
        description: advance.note?.trim() || advance.workerName,
        occurredOn: advance.date,
        amount: advance.amount,
      })),
      ...monthlyPayments.map((payment) => ({
        id: `payment-${payment.id}`,
        auditType: 'PAYROLL' as const,
        auditId: payment.id,
        direction: 'OUTFLOW' as const,
        moneyPool: 'BUREAU' as const,
        category: 'Salaire',
        description: payment.workerName,
        occurredOn: payment.paidOn,
        amount: payment.cashPaid,
      })),
      ...companyMovements.map((movement) => ({
        id: `movement-${movement.id}`,
        auditType: 'MONEY_MOVEMENT' as const,
        auditId: movement.id,
        direction: movement.direction,
        moneyPool: movement.moneyPool ?? 'BUREAU',
        category: movement.category,
        description: movement.description?.trim() || movement.category,
        occurredOn: movement.occurredOn,
        amount: movement.amount,
      })),
    ].sort(
      (left, right) =>
        right.occurredOn.localeCompare(left.occurredOn) || right.id.localeCompare(left.id),
    );
    const netCashMovement = totalCashInflow - totalCashOutflow;
    const tracking = this.buildTrackingStats(
      trackableMovements,
      movements,
      start,
      end,
    );

    return {
      activeWorkerCount: workers.filter((worker) => worker.active).length,
      attendanceRecords,
      fullDays,
      halfDays,
      absentDays,
      attendanceRate: attendanceRecords
        ? ((fullDays + halfDays / 2) / attendanceRecords) * 100
        : null,
      advanceCount,
      advancesPaid,
      averageAdvancePerWeek: weekBuilders.size ? advancesPaid / weekBuilders.size : 0,
      advanceDayAverages: advanceTotalsByDay.map((total) =>
        weekBuilders.size ? total / weekBuilders.size : 0,
      ),
      outstandingAdvanceBalance,
      paymentCount,
      payrollCashPaid,
      payrollCarryOver,
      advanceDeducted,
      otherCashOutflow,
      totalCashInflow,
      totalCashOutflow,
      netCashMovement,
      workers,
      weeks,
      transactions,
      tracking,
    };
  }

  private buildTrackingStats(
    trackableMovements: MoneyMovement[],
    monthlyMovements: MoneyMovement[],
    periodStart: string,
    periodEnd: string,
  ): TrackingMonthStats {
    const personalSpendingIds = new Set(trackableMovements.map((movement) => movement.id));
    const members = ['Sami', 'Zied'].map((name) => {
      const memberWithdrawals = monthlyMovements.filter(
        (movement) =>
          movement.direction === 'OUTFLOW' &&
          movement.occurredOn >= periodStart &&
          movement.occurredOn <= periodEnd &&
          !personalSpendingIds.has(movement.id) &&
          this.sameAccount(movement.createdBy, name),
      );
      const bureauIncome = monthlyMovements
        .filter((movement) =>
          movement.direction === 'INFLOW' &&
          movement.moneyPool === 'BUREAU' &&
          (movement.category === 'BUREAU_MONEY_IN' ||
            movement.category === 'PLATEAU_CARRIER_ADVANCE' ||
            movement.category === 'PLATEAU_CARRIER_PAYMENT') &&
          this.sameAccount(movement.createdBy, name),
        )
        .reduce((total, movement) => total + movement.amount, 0);
      const bankIncome = monthlyMovements
        .filter((movement) =>
          movement.direction === 'INFLOW' &&
          movement.moneyPool === 'BANK' &&
          (movement.category === 'BANK_CHEQUE' ||
            movement.category === 'PLATEAU_CARRIER_PAYMENT') &&
          this.sameAccount(movement.createdBy, name),
        )
        .reduce((total, movement) => total + movement.amount, 0);
      return {
        name,
        bureauWithdrawals: memberWithdrawals
          .filter((movement) => movement.category === 'BUREAU_WITHDRAWAL')
          .reduce((total, movement) => total + movement.amount, 0),
        bankWithdrawals: memberWithdrawals
          .filter((movement) => movement.category === 'BANK_WITHDRAWAL')
          .reduce((total, movement) => total + movement.amount, 0),
        bureauIncome,
        bankIncome,
      };
    });
    return { members };
  }

  private sameAccount(first: string, second: string): boolean {
    const normalizedFirst = first.trim().toLocaleLowerCase();
    const normalizedSecond = second.trim().toLocaleLowerCase();
    if (normalizedFirst === normalizedSecond) return true;

    const firstParts = normalizedFirst.split(/\s+/);
    const secondParts = normalizedSecond.split(/\s+/);
    return (
      (firstParts.length === 1 && secondParts[0] === normalizedFirst) ||
      (secondParts.length === 1 && firstParts[0] === normalizedSecond)
    );
  }

  private getWeekStarts(month: string): string[] {
    const [year, monthNumber] = month.split('-').map(Number);
    const firstOfMonth = new Date(year, monthNumber - 1, 1, 12);
    const lastOfMonth = new Date(year, monthNumber, 0, 12);
    const monday = new Date(firstOfMonth);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

    const weeks: string[] = [];
    while (monday <= lastOfMonth) {
      weeks.push(this.toIsoDate(monday));
      monday.setDate(monday.getDate() + 7);
    }
    return weeks;
  }

  private getMonthBounds(month: string): { start: string; end: string } {
    const [year, monthNumber] = month.split('-').map(Number);
    return {
      start: `${month}-01`,
      end: this.toIsoDate(new Date(year, monthNumber, 0, 12)),
    };
  }

  private getWeekStart(date: string): string {
    const weekStart = new Date(`${date}T12:00:00`);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    return this.toIsoDate(weekStart);
  }

  private getMonthKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  private toIsoDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
  }

  private formatMonth(month: string): string {
    return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(
      new Date(`${month}-01T12:00:00`),
    );
  }

  private createMovementDraft(direction: CashDirection): MoneyMovementDraft {
    const occurredOn =
      this.selectedMonth() === this.maxMonth
        ? this.toIsoDate(new Date())
        : `${this.selectedMonth()}-01`;
    return {
      direction,
      moneyPool: 'BUREAU',
      category: direction === 'INFLOW' ? 'Ventes' : 'Autres dépenses',
      amount: '',
      occurredOn,
      description: '',
    };
  }

  private getMovementErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.';
      }
      if (error.status === 400) {
        return 'Vérifiez la catégorie, le montant et la date, puis réessayez.';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Votre session a expiré. Reconnectez-vous pour enregistrer ce mouvement.';
      }
      return `Le mouvement n’a pas pu être enregistré (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché l’enregistrement du mouvement.';
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Impossible de joindre le serveur. Vérifiez que le backend est démarré.';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Votre session ne permet plus de consulter ces données. Reconnectez-vous.';
      }
      return `Le serveur n’a pas pu charger les données mensuelles (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché le chargement des données mensuelles.';
  }

  private getPlateauErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Impossible de joindre le serveur. Vérifiez que le backend est démarré.';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Votre session ne permet plus de consulter les données Plateau Spécial. Reconnectez-vous.';
      }
      return `Les analyses Plateau Spécial n’ont pas pu être chargées (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché le chargement des analyses Plateau Spécial.';
  }
}
