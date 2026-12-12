import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  HostListener,
  Input,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  IsuzuApi,
  IsuzuDashboard,
  IsuzuInvoice,
  IsuzuVehicle,
} from './isuzu-api.service';
import { downloadCsv, printReport } from '../report-export';

interface VehicleDraft {
  series: string;
  tonnage: string;
  price: string;
  vehicleType: string;
  createdOn: string;
}

interface DeliveryDraft {
  driverName: string;
  deliveredOn: string;
}

interface CheckDraft {
  checkNumber: string;
  bankName: string;
  receivedOn: string;
  amount: string;
}

interface InvoiceItemDraft {
  vehicleId: number;
  itemCode: string;
  itemDescription: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  vatRate: string;
  discountRate: string;
  deliveryDriver: string;
  deliveredOn: string;
  paidOn: string;
  checkNumber: string;
  bankName: string;
}

type EditableInvoiceItemField = Exclude<keyof InvoiceItemDraft, 'vehicleId'>;

interface InvoiceDraft {
  sellerName: string;
  sellerAddress: string;
  sellerPhone: string;
  sellerEmail: string;
  sellerTaxId: string;
  invoiceNumber: string;
  invoiceDate: string;
  preparedBy: string;
  clientCode: string;
  clientName: string;
  clientAddress: string;
  clientPostalCode: string;
  clientCity: string;
  clientCountry: string;
  clientTaxId: string;
  fiscalStamp: string;
  items: InvoiceItemDraft[];
  amountInWords: string;
  notes: string;
}

@Component({
  selector: 'app-isuzu',
  styleUrl: './isuzu.css',
  templateUrl: './isuzu.html',
})
export class Isuzu {
  private readonly api = inject(IsuzuApi);
  private loadSequence = 0;
  @ViewChild('invoiceDialog') private invoiceDialog?: ElementRef<HTMLDialogElement>;

  @Input() analyticsOnly = false;
  protected readonly selectedMonth = signal(this.monthKey(new Date()));
  protected readonly maxMonth = this.monthKey(new Date());
  protected readonly maxDate = this.today();
  protected readonly dashboard = signal<IsuzuDashboard | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly feedback = signal('');
  protected readonly vehicleFormOpen = signal(false);
  protected readonly vehicleSaving = signal(false);
  protected readonly vehicleError = signal('');
  protected readonly vehicleDraft = signal<VehicleDraft>(this.createVehicleDraft());
  protected readonly deliveryVehicleId = signal<number | null>(null);
  protected readonly deliveryDraft = signal<DeliveryDraft>(this.createDeliveryDraft());
  protected readonly deliverySaving = signal(false);
  protected readonly deliveryError = signal('');
  protected readonly checkFormOpen = signal(false);
  protected readonly checkSaving = signal(false);
  protected readonly checkError = signal('');
  protected readonly checkDraft = signal<CheckDraft>(this.createCheckDraft());
  protected readonly selectedVehicleIds = signal<number[]>([]);
  protected readonly selectedInvoiceVehicleIds = signal<number[]>([]);
  protected readonly invoice = signal(false);
  protected readonly invoiceDraft = signal<InvoiceDraft>(this.createEmptyInvoiceDraft());
  protected readonly invoiceLoading = signal(false);
  protected readonly invoiceError = signal('');
  protected readonly invoiceTotals = computed(() => {
    const draft = this.invoiceDraft();
    const number = (value: string): number => {
      const parsed = Number(value);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    };
    const taxGroups = new Map<number, { rate: number; base: number; tax: number }>();
    let gross = 0;
    let discount = 0;
    let netBeforeTax = 0;
    let tax = 0;
    const lines = draft.items.map((item) => {
      const quantity = number(item.quantity);
      const unitPrice = number(item.unitPrice);
      const vatRate = number(item.vatRate);
      const discountRate = number(item.discountRate);
      const lineGross = quantity * unitPrice;
      const lineDiscount = lineGross * (discountRate / 100);
      const lineNet = Math.max(0, lineGross - lineDiscount);
      const lineTax = lineNet * (vatRate / 100);
      gross += lineGross;
      discount += lineDiscount;
      netBeforeTax += lineNet;
      tax += lineTax;

      const group = taxGroups.get(vatRate) ?? { rate: vatRate, base: 0, tax: 0 };
      group.base += lineNet;
      group.tax += lineTax;
      taxGroups.set(vatRate, group);

      return {
        gross: lineGross,
        discount: lineDiscount,
        netBeforeTax: lineNet,
        tax: lineTax,
        unitPrice,
        unitPriceWithTax: unitPrice * (1 + vatRate / 100),
      };
    });
    const fiscalStamp = number(draft.fiscalStamp);

    return {
      lines,
      gross,
      discount,
      netBeforeTax,
      tax,
      taxBreakdown: [...taxGroups.values()].sort((left, right) => left.rate - right.rate),
      fiscalStamp,
      totalDue: netBeforeTax + tax + fiscalStamp,
    };
  });
  protected readonly monthLabel = computed(() => this.formatMonth(this.selectedMonth()));
  protected readonly vehicles = computed(() => this.dashboard()?.vehicles ?? []);
  protected readonly checks = computed(() => this.dashboard()?.checks ?? []);
  protected readonly unpaidVehicles = computed(() =>
    this.vehicles().filter((vehicle) => vehicle.status === 'DELIVERED'),
  );
  protected readonly paidVehicles = computed(() =>
    this.vehicles().filter((vehicle) => vehicle.status === 'PAID'),
  );
  protected readonly selectedPaidVehicles = computed(() => {
    const selectedIds = new Set(this.selectedInvoiceVehicleIds());
    return this.paidVehicles().filter((vehicle) => selectedIds.has(vehicle.id));
  });
  protected readonly selectedPaidTotal = computed(() =>
    this.selectedPaidVehicles().reduce((total, vehicle) => total + vehicle.amountDue, 0),
  );
  protected readonly selectedVehicles = computed(() => {
    const selectedIds = new Set(this.selectedVehicleIds());
    return this.unpaidVehicles().filter((vehicle) => selectedIds.has(vehicle.id));
  });
  protected readonly selectedTotal = computed(() =>
    this.selectedVehicles().reduce((total, vehicle) => total + vehicle.amountDue, 0),
  );
  protected readonly checkIsBalanced = computed(() => {
    const amount = Number(this.checkDraft().amount);
    return (
      Number.isFinite(amount) &&
      amount > 0 &&
      this.selectedTotal() > 0 &&
      amount.toFixed(3) === this.selectedTotal().toFixed(3)
    );
  });

  constructor() {
    void this.loadDashboard();
  }

  protected async loadDashboard(): Promise<void> {
    const sequence = ++this.loadSequence;
    const month = this.selectedMonth();
    this.loading.set(true);
    this.error.set('');

    try {
      const { from, to } = this.monthBounds(month);
      const dashboard = await this.api.getDashboard(from, to);
      if (sequence === this.loadSequence) {
        this.dashboard.set(dashboard);
        const paidIds = new Set(
          dashboard.vehicles.filter((vehicle) => vehicle.status === 'PAID').map((vehicle) => vehicle.id),
        );
        this.selectedInvoiceVehicleIds.update((ids) => ids.filter((id) => paidIds.has(id)));
      }
    } catch (error: unknown) {
      if (sequence === this.loadSequence) this.error.set(this.getErrorMessage(error));
    } finally {
      if (sequence === this.loadSequence) this.loading.set(false);
    }
  }

  protected exportVehiclesCsv(): void {
    downloadCsv(
      `isuzu-vehicules-${this.selectedMonth()}.csv`,
      this.vehicles(),
      [
        { header: 'Série', value: (vehicle) => vehicle.reference },
        { header: 'Description', value: (vehicle) => vehicle.description },
        { header: 'Type', value: (vehicle) => vehicle.vehicleType },
        { header: 'Tonnage', value: (vehicle) => vehicle.tonnage },
        { header: 'Montant dû', value: (vehicle) => vehicle.amountDue },
        { header: 'État', value: (vehicle) => vehicle.status },
        { header: 'Entrée', value: (vehicle) => vehicle.createdOn },
        { header: 'Livraison', value: (vehicle) => vehicle.deliveredOn },
        { header: 'Chauffeur', value: (vehicle) => vehicle.deliveryDriver },
        { header: 'Chèque', value: (vehicle) => vehicle.checkNumber },
      ],
    );
  }

  protected exportChecksCsv(): void {
    downloadCsv(
      `isuzu-cheques-${this.selectedMonth()}.csv`,
      this.checks(),
      [
        { header: 'Numéro', value: (check) => check.checkNumber },
        { header: 'Banque', value: (check) => check.bankName },
        { header: 'Date reçue', value: (check) => check.receivedOn },
        { header: 'Montant', value: (check) => check.amount },
        { header: 'Enregistré par', value: (check) => check.recordedBy },
        { header: 'Véhicules', value: (check) => check.vehicles.map((vehicle) => vehicle.reference).join('; ') },
      ],
    );
  }

  protected printIsuzuReport(): void {
    printReport('#isuzu-report-region');
  }

  protected changeMonth(event: Event): void {
    const month = (event.target as HTMLInputElement).value;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > this.maxMonth) {
      this.error.set('Choisissez un mois valide qui n’est pas dans le futur.');
      return;
    }
    this.selectedMonth.set(month);
    void this.loadDashboard();
  }

  protected openVehicleForm(): void {
    this.vehicleDraft.set(this.createVehicleDraft());
    this.vehicleError.set('');
    this.vehicleFormOpen.set(true);
  }

  protected closeVehicleForm(): void {
    this.vehicleFormOpen.set(false);
    this.vehicleError.set('');
  }

  protected updateVehicleText(field: keyof VehicleDraft, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.vehicleDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected async saveVehicle(event: Event): Promise<void> {
    event.preventDefault();
    if (this.vehicleSaving()) return;

    const draft = this.vehicleDraft();
    const tonnage = Number(draft.tonnage);
    const amountDue = Number(draft.price);
    if (
      !draft.series.trim() ||
      !draft.vehicleType.trim() ||
      !draft.createdOn ||
      !Number.isFinite(tonnage) ||
      tonnage <= 0 ||
      !Number.isFinite(amountDue) ||
      amountDue <= 0
    ) {
      this.vehicleError.set('Saisissez une série, un tonnage, un prix, un type et une date valides.');
      return;
    }

    this.vehicleSaving.set(true);
    this.vehicleError.set('');
    try {
      await this.api.createVehicle({
        reference: draft.series.trim(),
        description: null,
        tonnage,
        vehicleType: draft.vehicleType.trim(),
        amountDue,
        createdOn: draft.createdOn,
      });
      this.vehicleFormOpen.set(false);
      this.feedback.set('Véhicule ajouté au parc.');
      await this.loadDashboard();
    } catch (error: unknown) {
      this.vehicleError.set(this.getErrorMessage(error));
    } finally {
      this.vehicleSaving.set(false);
    }
  }

  protected startDelivery(vehicle: IsuzuVehicle): void {
    this.deliveryVehicleId.set(vehicle.id);
    this.deliveryDraft.set(this.createDeliveryDraft());
    this.deliveryError.set('');
  }

  protected updateDeliveryText(field: keyof DeliveryDraft, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.deliveryDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected closeDelivery(): void {
    this.deliveryVehicleId.set(null);
    this.deliveryError.set('');
  }

  protected async saveDelivery(event: Event, vehicle: IsuzuVehicle): Promise<void> {
    event.preventDefault();
    if (this.deliverySaving()) return;
    const draft = this.deliveryDraft();
    if (!draft.driverName.trim() || !draft.deliveredOn) {
      this.deliveryError.set('Saisissez le nom du chauffeur et la date de livraison.');
      return;
    }

    this.deliverySaving.set(true);
    this.deliveryError.set('');
    try {
      await this.api.recordDelivery(vehicle.id, {
        driverName: draft.driverName.trim(),
        deliveredOn: draft.deliveredOn,
      });
      this.deliveryVehicleId.set(null);
      this.feedback.set(`Livraison de ${vehicle.reference} enregistrée.`);
      await this.loadDashboard();
    } catch (error: unknown) {
      this.deliveryError.set(this.getErrorMessage(error));
    } finally {
      this.deliverySaving.set(false);
    }
  }

  protected openCheckForm(): void {
    if (this.unpaidVehicles().length === 0) return;
    this.checkDraft.set(this.createCheckDraft());
    this.selectedVehicleIds.set([]);
    this.checkError.set('');
    this.checkFormOpen.set(true);
  }

  protected closeCheckForm(): void {
    this.checkFormOpen.set(false);
    this.checkError.set('');
  }

  protected updateCheckText(field: keyof CheckDraft, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.checkDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected toggleVehicle(vehicleId: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const selectedIds = this.selectedVehicleIds();
    const nextIds = checked
      ? [...selectedIds, vehicleId]
      : selectedIds.filter((id) => id !== vehicleId);
    const nextTotal = this.unpaidVehicles()
      .filter((vehicle) => nextIds.includes(vehicle.id))
      .reduce((total, vehicle) => total + vehicle.amountDue, 0);
    this.selectedVehicleIds.set(nextIds);
    this.checkDraft.update((draft) => ({
      ...draft,
      amount: nextTotal > 0 ? nextTotal.toFixed(3) : '',
    }));
  }

  protected toggleInvoiceVehicle(vehicleId: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedInvoiceVehicleIds.update((ids) => {
      if (checked) return ids.includes(vehicleId) ? ids : [...ids, vehicleId];
      return ids.filter((id) => id !== vehicleId);
    });
  }

  protected async receiveCheck(event: Event): Promise<void> {
    event.preventDefault();
    if (this.checkSaving()) return;
    const draft = this.checkDraft();
    const amount = Number(draft.amount);
    const vehicleIds = this.selectedVehicleIds();
    if (
      !draft.checkNumber.trim() ||
      !draft.bankName.trim() ||
      !draft.receivedOn ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      vehicleIds.length === 0
    ) {
      this.checkError.set('Complétez les informations du chèque et sélectionnez au moins un véhicule.');
      return;
    }
    if (!this.checkIsBalanced()) {
      this.checkError.set('Le montant du chèque doit correspondre au total des véhicules sélectionnés.');
      return;
    }

    this.checkSaving.set(true);
    this.checkError.set('');
    try {
      const result = await this.api.receiveCheck({
        checkNumber: draft.checkNumber.trim(),
        bankName: draft.bankName.trim(),
        receivedOn: draft.receivedOn,
        amount,
        vehicleIds,
      });
      this.checkFormOpen.set(false);
      this.feedback.set(
        `Chèque ${result.checkNumber} enregistré pour ${result.vehicles.length} véhicule(s).`,
      );
      await this.loadDashboard();
    } catch (error: unknown) {
      this.checkError.set(this.getErrorMessage(error));
    } finally {
      this.checkSaving.set(false);
    }
  }

  protected async showInvoice(vehicle: IsuzuVehicle): Promise<void> {
    await this.prepareInvoice([vehicle.id]);
  }

  protected async showSelectedVehiclesInvoice(): Promise<void> {
    const vehicleIds = this.selectedPaidVehicles().map((vehicle) => vehicle.id);
    if (vehicleIds.length < 2) {
      this.invoiceError.set('Sélectionnez au moins deux véhicules payés pour créer une facture groupée.');
      return;
    }
    await this.prepareInvoice(vehicleIds);
  }

  private async prepareInvoice(vehicleIds: number[]): Promise<void> {
    this.invoiceLoading.set(true);
    this.invoiceError.set('');
    this.invoice.set(false);
    try {
      const bills = await Promise.all(
        vehicleIds.map(async (vehicleId) => ({
          vehicleId,
          bill: await this.api.getInvoice(vehicleId),
        })),
      );
      this.invoiceDraft.set(this.createInvoiceDraft(bills));
      this.invoice.set(true);
      const dialog = this.invoiceDialog?.nativeElement;
      if (!dialog) throw new Error('The invoice dialog is not available.');
      if (!dialog.open) dialog.showModal();
    } catch (error: unknown) {
      this.invoiceError.set(this.getErrorMessage(error));
    } finally {
      this.invoiceLoading.set(false);
    }
  }

  protected closeInvoice(): void {
    const dialog = this.invoiceDialog?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    } else {
      this.invoice.set(false);
    }
    this.invoiceError.set('');
  }

  protected closeInvoiceOnBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeInvoice();
  }

  protected handleInvoiceDialogClose(): void {
    this.invoice.set(false);
  }

  protected updateInvoiceField(field: Exclude<keyof InvoiceDraft, 'items'>, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    this.invoiceDraft.update((draft) => ({ ...draft, [field]: target.value }));
  }

  protected updateInvoiceItem(
    index: number,
    field: EditableInvoiceItemField,
    event: Event,
  ): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    this.invoiceDraft.update((draft) => ({
      ...draft,
      items: draft.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: target.value } : item,
      ),
    }));
  }

  protected invoiceItemsPrintHeight(): number {
    return Math.max(140, 430 - Math.max(0, this.invoiceDraft().items.length - 1) * 18);
  }

  protected invoicePrintScale(): number {
    return Math.min(1, 1070 / (620 + this.invoiceDraft().items.length * 30));
  }

  protected invoicePrintWidth(): string {
    return `${(100 / this.invoicePrintScale()).toFixed(2)}%`;
  }

  protected printInvoice(): void {
    document.body.classList.add('isuzu-print-mode');
    window.print();
  }

  @HostListener('window:afterprint')
  protected finishPrinting(): void {
    document.body.classList.remove('isuzu-print-mode');
  }

  protected formatAmount(amount: number): string {
    return new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    }).format(amount);
  }

  protected formatTonnage(tonnage: number | null | undefined): string {
    return tonnage == null
      ? '—'
      : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 }).format(tonnage);
  }

  protected deliveredUnpaidAmount(data: IsuzuDashboard): number {
    const reportedAmount = data.analytics.deliveredUnpaidAmount;
    if (typeof reportedAmount === 'number' && Number.isFinite(reportedAmount)) {
      return reportedAmount;
    }

    const monthEnd = this.monthBounds(this.selectedMonth()).to;
    return data.vehicles
      .filter((vehicle) => vehicle.deliveredOn !== null && vehicle.deliveredOn <= monthEnd)
      .filter((vehicle) => !vehicle.paidOn || vehicle.paidOn > monthEnd)
      .reduce((total, vehicle) => total + vehicle.amountDue, 0);
  }

  protected formatDate(date: string | null): string {
    if (!date) return '—';
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
      .format(new Date(`${date}T12:00:00`));
  }

  protected statusLabel(status: IsuzuVehicle['status']): string {
    switch (status) {
      case 'IN_YARD':
        return 'En fabrication';
      case 'DELIVERED':
        return 'Livré · non payé';
      case 'PAID':
        return 'Payé';
    }
  }

  protected checkVehicleLabels(checkVehicles: IsuzuDashboard['checks'][number]['vehicles']): string {
    return checkVehicles.map((vehicle) => vehicle.reference).join(', ');
  }

  protected formatDraftAmount(value: string): string {
    const amount = Number(value);
    return value && Number.isFinite(amount) ? this.formatAmount(amount) : '—';
  }

  private createVehicleDraft(): VehicleDraft {
    return {
      series: '',
      tonnage: '',
      price: '',
      vehicleType: '',
      createdOn: this.today(),
    };
  }

  private createDeliveryDraft(): DeliveryDraft {
    return { driverName: '', deliveredOn: this.today() };
  }

  private createCheckDraft(): CheckDraft {
    return { checkNumber: '', bankName: '', receivedOn: this.today(), amount: '' };
  }

  private createEmptyInvoiceDraft(): InvoiceDraft {
    return {
      sellerName: '',
      sellerAddress: '',
      sellerPhone: '',
      sellerEmail: '',
      sellerTaxId: '',
      invoiceNumber: '',
      invoiceDate: this.today(),
      preparedBy: '',
      clientCode: '',
      clientName: '',
      clientAddress: '',
      clientPostalCode: '',
      clientCity: '',
      clientCountry: '',
      clientTaxId: '',
      fiscalStamp: '0',
      items: [],
      amountInWords: '',
      notes: '',
    };
  }

  private createInvoiceDraft(
    invoices: Array<{ vehicleId: number; bill: IsuzuInvoice }>,
  ): InvoiceDraft {
    const firstBill = invoices[0].bill;
    return {
      sellerName: firstBill.companyName,
      sellerAddress: '',
      sellerPhone: '',
      sellerEmail: '',
      sellerTaxId: '',
      invoiceNumber:
        invoices.length === 1
          ? firstBill.billNumber
          : `ISUZU-GROUPE-${this.today().replace(/-/g, '')}`,
      invoiceDate: this.today(),
      preparedBy: '',
      clientCode: '',
      clientName: '',
      clientAddress: '',
      clientPostalCode: '',
      clientCity: '',
      clientCountry: '',
      clientTaxId: '',
      fiscalStamp: '0',
      items: invoices.map(({ vehicleId, bill }) => ({
        vehicleId,
        itemCode: bill.vehicleReference,
        itemDescription: [
          bill.vehicleType,
          bill.description,
          bill.tonnage == null ? '' : `${this.formatTonnage(bill.tonnage)} t`,
        ]
          .filter((value): value is string => Boolean(value?.trim()))
          .join(' — '),
        quantity: '1',
        unit: 'unité',
        unitPrice: String(bill.amount),
        vatRate: '0',
        discountRate: '0',
        deliveryDriver: bill.deliveryDriver ?? '',
        deliveredOn: bill.deliveredOn ?? '',
        paidOn: bill.paidOn,
        checkNumber: bill.checkNumber,
        bankName: bill.bankName,
      })),
      amountInWords: '',
      notes: '',
    };
  }

  private today(): string {
    return this.toIsoDate(new Date());
  }

  private monthKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  private monthBounds(month: string): { from: string; to: string } {
    const [year, monthNumber] = month.split('-').map(Number);
    return {
      from: `${month}-01`,
      to: this.toIsoDate(new Date(year, monthNumber, 0, 12)),
    };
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

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Impossible de joindre le serveur. Vérifiez que le backend est démarré.';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Votre session ne permet pas cette action. Reconnectez-vous puis réessayez.';
      }
      const detail = error.error?.detail ?? error.error?.message;
      if (typeof detail === 'string' && detail.trim()) return detail;
      if (error.status === 409) {
        return 'Cette action n’est plus possible avec l’état actuel des véhicules. Actualisez la page.';
      }
      if (error.status === 400) {
        return 'Vérifiez les informations saisies puis réessayez.';
      }
      return `L’opération a échoué (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché l’opération.';
  }
}
