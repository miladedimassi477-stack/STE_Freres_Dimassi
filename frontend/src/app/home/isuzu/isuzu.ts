import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  IsuzuApi,
  IsuzuDocumentDetailsUpdate,
  IsuzuDashboard,
  IsuzuInvoice,
  IsuzuVehicle,
} from './isuzu-api.service';
import { COMPANY_BILLING_DEFAULTS } from '../company-billing-defaults';
import { CLIENT_BILLING_DEFAULTS } from '../client-billing-defaults';
import { amountToFrenchWords as toFrenchAmountInWords } from '../amount-to-words';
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
  documentNumber: string;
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
type DocumentKind = 'DELIVERY' | 'INVOICE' | 'QUOTE';

interface InvoiceDraft {
  sellerName: string;
  sellerAddress: string;
  sellerPhone: string;
  sellerEmail: string;
  sellerTaxId: string;
  sellerRib: string;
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
  clientPhone: string;
  clientFax: string;
  clientEmail: string;
  fodecRate: string;
  fiscalStamp: string;
  items: InvoiceItemDraft[];
  notes: string;
}

interface MonthlyConfirmedOut {
  month: string;
  label: string;
  fullLabel: string;
  count: number;
  width: number;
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
  @Input()
  set analyticsMonth(month: string) {
    if (month === this.selectedMonth()) return;
    this.selectedMonth.set(month);
    void this.loadDashboard();
  }
  @Output() readonly analyticsMonthChange = new EventEmitter<string>();
  protected readonly selectedMonth = signal(this.monthKey(new Date()));
  protected readonly maxMonth = this.monthKey(new Date());
  protected readonly maxDate = this.today();
  protected readonly dashboard = signal<IsuzuDashboard | null>(null);
  protected readonly vehicleSearch = signal('');
  protected readonly vehicleStatusFilter = signal<'ALL' | IsuzuVehicle['status']>('ALL');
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
  protected readonly documentKind = signal<DocumentKind>('DELIVERY');
  protected readonly invoiceDraft = signal<InvoiceDraft>(this.createEmptyInvoiceDraft());
  protected readonly documentNumberVehicleId = signal<number | null>(null);
  protected readonly documentDetailsSaving = signal(false);
  protected readonly documentDetailsError = signal('');
  protected readonly documentDetailsFeedback = signal('');
  protected readonly documentDetailsChanged = computed(() => {
    const savedVehicles = new Map(this.vehicles().map((vehicle) => [vehicle.id, vehicle]));
    return this.invoiceDraft().items.some((item) => {
      const saved = savedVehicles.get(item.vehicleId);
      return saved !== undefined
        && (item.documentNumber !== saved.documentNumber || item.unit !== saved.unit);
    });
  });
  protected readonly invoicePaid = computed(() => {
    const items = this.invoiceDraft().items;
    return items.length > 0 && items.every((item) => Boolean(item.paidOn));
  });
  protected readonly invoiceLoading = signal(false);
  protected readonly invoiceError = signal('');
  protected readonly invoiceTotals = computed(() => {
    const draft = this.invoiceDraft();
    const number = (value: string): number => {
      const parsed = Number(value);
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    };
    const round = (value: number): number =>
      Math.round((value + Number.EPSILON) * 1000) / 1000;
    const taxGroups = new Map<number, { rate: number; base: number; tax: number }>();
    let gross = 0;
    let discount = 0;
    let netBeforeTax = 0;
    let fodec = 0;
    let tax = 0;
    const fodecRate = number(draft.fodecRate);
    const lines = draft.items.map((item) => {
      const quantity = number(item.quantity);
      const unitPriceTtc = number(item.unitPrice);
      const vatRate = number(item.vatRate);
      const discountRate = number(item.discountRate);
      const taxMultiplier = (1 + fodecRate / 100) * (1 + vatRate / 100);
      const unitPrice = round(unitPriceTtc / taxMultiplier);
      const lineGross = round(quantity * unitPrice);
      const lineDiscount = round(lineGross * (discountRate / 100));
      const lineNet = round(Math.max(0, lineGross - lineDiscount));
      const lineFodec = round(lineNet * (fodecRate / 100));
      const lineTaxBase = round(lineNet + lineFodec);
      const lineTax = round(lineTaxBase * (vatRate / 100));
      const lineTtc = round(quantity * unitPriceTtc * (1 - discountRate / 100));
      gross = round(gross + lineGross);
      discount = round(discount + lineDiscount);
      netBeforeTax = round(netBeforeTax + lineNet);
      fodec = round(fodec + lineFodec);
      tax = round(tax + lineTax);

      const group = taxGroups.get(vatRate) ?? { rate: vatRate, base: 0, tax: 0 };
      group.base = round(group.base + lineTaxBase);
      group.tax = round(group.tax + lineTax);
      taxGroups.set(vatRate, group);

      return {
        gross: lineGross,
        discount: lineDiscount,
        fodec: lineFodec,
        netBeforeTax: lineNet,
        tax: lineTax,
        ttc: lineTtc,
        unitPrice,
        unitPriceWithTax: round(unitPriceTtc * (1 - discountRate / 100)),
      };
    });
    const fiscalStamp = number(draft.fiscalStamp);
    const totalHtva = round(netBeforeTax + fodec);
    const totalTtc = round(lines.reduce((total, line) => total + line.ttc, 0));

    return {
      lines,
      gross,
      discount,
      netBeforeTax,
      fodec,
      fodecRate,
      totalHtva,
      tax,
      taxBreakdown: [...taxGroups.values()].sort((left, right) => left.rate - right.rate),
      fiscalStamp,
      totalTtc,
      totalDue: round(totalTtc + fiscalStamp),
    };
  });
  protected readonly amountToFrenchWords = toFrenchAmountInWords;
  protected readonly monthLabel = computed(() => this.formatMonth(this.selectedMonth()));
  protected readonly vehicles = computed(() => this.dashboard()?.vehicles ?? []);
  protected readonly monthlyConfirmedOut = computed<MonthlyConfirmedOut[]>(() => {
    const [year, monthNumber] = this.selectedMonth().split('-').map(Number);
    const selectedDate = new Date(year, monthNumber - 1, 1, 12);
    const vehicles = this.vehicles();
    const months = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(
        selectedDate.getFullYear(),
        this.analyticsOnly ? index : selectedDate.getMonth() - (11 - index),
        1,
        12,
      );
      const month = this.monthKey(date);
      return {
        month,
        label: new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit' })
          .format(date)
          .replace(/\.$/, ''),
        fullLabel: this.formatMonth(month),
        count: vehicles.filter((vehicle) => vehicle.deliveredOn?.startsWith(month)).length,
      };
    });
    const largestMonthlyCount = Math.max(0, ...months.map((month) => month.count));

    return months.map((month) => ({
      ...month,
      width: largestMonthlyCount ? (month.count / largestMonthlyCount) * 100 : 0,
    }));
  });
  protected readonly hasMonthlyConfirmedOut = computed(() =>
    this.monthlyConfirmedOut().some((month) => month.count > 0),
  );
  protected readonly filteredVehicles = computed(() => {
    const query = this.vehicleSearch().trim().toLocaleLowerCase();
    const selectedStatus = this.vehicleStatusFilter();
    const statusOrder: Record<IsuzuVehicle['status'], number> = {
      IN_YARD: 0,
      DELIVERED: 1,
      PAID: 2,
    };

    return this.vehicles()
      .filter(
        (vehicle) =>
          (selectedStatus === 'ALL' || vehicle.status === selectedStatus) &&
          (vehicle.reference.toLocaleLowerCase().includes(query)
            || vehicle.documentNumber.toLocaleLowerCase().includes(query)),
      )
      .sort((first, second) => statusOrder[first.status] - statusOrder[second.status]);
  });
  protected readonly checks = computed(() => this.dashboard()?.checks ?? []);
  protected readonly unpaidVehicles = computed(() =>
    this.vehicles().filter((vehicle) => vehicle.status === 'DELIVERED'),
  );
  protected readonly paidVehicles = computed(() =>
    this.vehicles().filter((vehicle) => vehicle.status === 'PAID'),
  );
  protected readonly selectedInvoiceVehicles = computed(() => {
    const selectedIds = new Set(this.selectedInvoiceVehicleIds());
    return this.vehicles().filter(
      (vehicle) =>
        (vehicle.status === 'DELIVERED' || vehicle.status === 'PAID') &&
        selectedIds.has(vehicle.id),
    );
  });
  protected readonly selectedInvoiceTotal = computed(() =>
    this.selectedInvoiceVehicles().reduce((total, vehicle) => total + vehicle.amountDue, 0),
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
        const eligibleIds = new Set(
          dashboard.vehicles
            .filter((vehicle) => vehicle.status === 'DELIVERED' || vehicle.status === 'PAID')
            .map((vehicle) => vehicle.id),
        );
        this.selectedInvoiceVehicleIds.update((ids) => ids.filter((id) => eligibleIds.has(id)));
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
        { header: 'N° châssis', value: (vehicle) => vehicle.reference },
        { header: 'N° document', value: (vehicle) => vehicle.documentNumber },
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
        { header: 'N° document', value: (check) => check.vehicles.map((vehicle) => vehicle.documentNumber).join('; ') },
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
    if (this.analyticsOnly) this.analyticsMonthChange.emit(month);
    void this.loadDashboard();
  }

  protected updateVehicleSearch(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) this.vehicleSearch.set(target.value);
  }

  protected updateVehicleStatusFilter(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;

    const status = target.value;
    if (status === 'ALL' || status === 'IN_YARD' || status === 'DELIVERED' || status === 'PAID') {
      this.vehicleStatusFilter.set(status);
    }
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

  protected async deleteVehicle(vehicle: IsuzuVehicle): Promise<void> {
    if (
      !window.confirm(
        `Supprimer le produit ${vehicle.reference} ? Cette action est irréversible.`,
      )
    ) {
      return;
    }
    try {
      await this.api.deleteVehicle(vehicle.id);
      this.feedback.set(`Le produit ${vehicle.reference} a été supprimé.`);
      await this.loadDashboard();
    } catch (error: unknown) {
      this.error.set(this.getErrorMessage(error));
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

  protected async showInvoice(
    vehicle: IsuzuVehicle,
    kind: DocumentKind = 'DELIVERY',
  ): Promise<void> {
    await this.prepareInvoice([vehicle.id], kind);
  }

  protected async showSelectedVehiclesInvoice(
    kind: DocumentKind = 'DELIVERY',
  ): Promise<void> {
    const vehicleIds = this.selectedInvoiceVehicles().map((vehicle) => vehicle.id);
    if (vehicleIds.length < 2) {
      this.invoiceError.set('Sélectionnez au moins deux véhicules livrés pour créer un document groupé.');
      return;
    }
    await this.prepareInvoice(vehicleIds, kind);
  }

  private async prepareInvoice(vehicleIds: number[], kind: DocumentKind): Promise<void> {
    this.invoiceLoading.set(true);
    this.invoiceError.set('');
    this.invoice.set(false);
    try {
      const vehiclesById = new Map(this.vehicles().map((vehicle) => [vehicle.id, vehicle]));
      const bills = vehicleIds.map((vehicleId) => {
        const vehicle = vehiclesById.get(vehicleId);
        if (!vehicle || vehicle.status === 'IN_YARD') {
          throw new Error('Un véhicule sélectionné n’est plus disponible pour le bon de livraison.');
        }

        const check = this.checks().find((item) => item.id === vehicle.checkId);
        return {
          vehicleId,
          bill: {
            companyName: 'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE',
            billNumber: vehicle.documentNumber,
            vehicleReference: vehicle.reference,
            documentCode: vehicle.documentCode,
            documentNumber: vehicle.documentNumber,
            unit: vehicle.unit || 'pec',
            description: vehicle.description,
            tonnage: vehicle.tonnage,
            vehicleType: vehicle.vehicleType,
            amount: vehicle.amountDue,
            paidOn: vehicle.paidOn ?? check?.receivedOn ?? null,
            checkNumber: vehicle.checkNumber ?? check?.checkNumber ?? null,
            bankName: check?.bankName ?? null,
            deliveryDriver: vehicle.deliveryDriver,
            deliveredOn: vehicle.deliveredOn,
          },
        };
      });
      this.documentKind.set(kind);
      this.invoiceDraft.set(this.createInvoiceDraft(bills, kind, bills[0].bill.documentNumber));
      this.documentNumberVehicleId.set(vehicleIds.length === 1 ? vehicleIds[0] : null);
      this.documentDetailsSaving.set(false);
      this.documentDetailsError.set('');
      this.documentDetailsFeedback.set('');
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
    if (this.documentDetailsSaving()) return;
    const dialog = this.invoiceDialog?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    } else {
      this.invoice.set(false);
    }
    this.clearDocumentNumberEdit();
    this.invoiceError.set('');
  }

  protected closeInvoiceOnBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeInvoice();
  }

  protected handleInvoiceDialogClose(): void {
    this.invoice.set(false);
    this.clearDocumentNumberEdit();
  }

  protected preventInvoiceCloseWhileSaving(event: Event): void {
    if (this.documentDetailsSaving()) event.preventDefault();
  }

  protected updateInvoiceField(field: Exclude<keyof InvoiceDraft, 'items'>, event: Event): void {
    if (field === 'invoiceNumber' && this.documentNumberVehicleId() === null) return;
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
    this.invoiceDraft.update((draft) => ({
      ...draft,
      [field]: target.value,
      ...(field === 'invoiceNumber'
        ? {
            items: draft.items.map((item) =>
              item.vehicleId === this.documentNumberVehicleId()
                ? { ...item, documentNumber: target.value }
                : item,
            ),
          }
        : {}),
    }));
    if (field === 'invoiceNumber') {
      this.documentDetailsError.set('');
      this.documentDetailsFeedback.set('');
    }
  }

  protected async saveDocumentDetails(): Promise<void> {
    if (this.documentDetailsSaving()) return;
    const savedVehicles = new Map(this.vehicles().map((vehicle) => [vehicle.id, vehicle]));
    const changes: IsuzuDocumentDetailsUpdate[] = this.invoiceDraft().items
      .filter((item) => {
        const saved = savedVehicles.get(item.vehicleId);
        return saved !== undefined
          && (item.documentNumber !== saved.documentNumber || item.unit !== saved.unit);
      })
      .map((item) => ({
        vehicleId: item.vehicleId,
        documentNumber: item.documentNumber.trim(),
        unit: item.unit.trim(),
      }));
    if (changes.length === 0) return;
    if (changes.some((item) =>
      !item.documentNumber || item.documentNumber.length > 32 || !item.unit || item.unit.length > 32,
    )) {
      this.documentDetailsError.set('Le numéro de document et l’unité doivent contenir de 1 à 32 caractères.');
      return;
    }

    this.documentDetailsSaving.set(true);
    this.documentDetailsError.set('');
    this.documentDetailsFeedback.set('');
    try {
      const updatedVehicles = await this.api.updateDocumentDetails(changes);
      const updatedById = new Map(updatedVehicles.map((vehicle) => [vehicle.id, vehicle]));
      this.dashboard.update((dashboard) => dashboard && ({
        ...dashboard,
        vehicles: dashboard.vehicles.map((vehicle) =>
          updatedById.get(vehicle.id) ?? vehicle,
        ),
        checks: dashboard.checks.map((check) => ({
          ...check,
          vehicles: check.vehicles.map((vehicle) => {
            const updated = updatedById.get(vehicle.id);
            return updated ? { ...vehicle, documentNumber: updated.documentNumber } : vehicle;
          }),
        })),
      }));
      this.invoiceDraft.update((draft) => ({
        ...draft,
        invoiceNumber: updatedById.get(draft.items[0]?.vehicleId ?? -1)?.documentNumber
          ?? draft.invoiceNumber,
        items: draft.items.map((item) => {
          const updated = updatedById.get(item.vehicleId);
          return updated
            ? { ...item, documentNumber: updated.documentNumber, unit: updated.unit }
            : item;
        }),
      }));
      this.documentDetailsFeedback.set('Les modifications des documents ont été enregistrées.');
    } catch (error: unknown) {
      this.documentDetailsError.set(this.getErrorMessage(error));
    } finally {
      this.documentDetailsSaving.set(false);
    }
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
    if (field === 'unit') {
      this.documentDetailsError.set('');
      this.documentDetailsFeedback.set('');
    }
  }

  protected printInvoice(): void {
    document.body.classList.add('isuzu-print-mode');
    window.focus();
    window.setTimeout(() => window.print(), 0);
  }

  protected documentTitle(): string {
    switch (this.documentKind()) {
      case 'INVOICE':
        return 'FACTURE';
      case 'QUOTE':
        return 'DEVIS';
      default:
        return 'BON DE LIVRAISON';
    }
  }

  protected documentNumberLabel(): string {
    return `${this.documentTitle()} N°`;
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

  protected deliveredCount(data: IsuzuDashboard): number {
    const monthEnd = this.monthBounds(this.selectedMonth()).to;
    return data.vehicles.filter(
      (vehicle) => vehicle.deliveredOn !== null && vehicle.deliveredOn <= monthEnd,
    ).length;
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
    return checkVehicles.map((vehicle) => vehicle.documentNumber).join(', ');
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
      ...COMPANY_BILLING_DEFAULTS,
      invoiceNumber: '',
      invoiceDate: this.today(),
      preparedBy: '',
      ...CLIENT_BILLING_DEFAULTS,
      fodecRate: '1',
      fiscalStamp: '0',
      items: [],
      notes: '',
    };
  }

  private clearDocumentNumberEdit(): void {
    this.documentNumberVehicleId.set(null);
    this.documentDetailsError.set('');
    this.documentDetailsFeedback.set('');
  }

  private createInvoiceDraft(
    invoices: Array<{ vehicleId: number; bill: IsuzuInvoice }>,
    kind: DocumentKind,
    documentNumber: string,
  ): InvoiceDraft {
    const firstBill = invoices[0].bill;
    return {
      sellerName: firstBill.companyName,
      ...COMPANY_BILLING_DEFAULTS,
      invoiceNumber: documentNumber,
      invoiceDate: this.today(),
      preparedBy: '',
      ...CLIENT_BILLING_DEFAULTS,
      fodecRate: '1',
      fiscalStamp: '0',
      items: invoices.map(({ vehicleId, bill }) => ({
        vehicleId,
        documentNumber: bill.documentNumber,
        itemCode: bill.vehicleReference,
        itemDescription: [
          bill.vehicleType,
          bill.description,
          bill.tonnage == null ? '' : `${this.formatTonnage(bill.tonnage)} t`,
        ]
          .filter((value): value is string => Boolean(value?.trim()))
          .join(' — '),
        quantity: '1',
        unit: bill.unit || 'pec',
        unitPrice: String(bill.amount),
        vatRate: '19',
        discountRate: '0',
        deliveryDriver: bill.deliveryDriver ?? '',
        deliveredOn: bill.deliveredOn ?? '',
        paidOn: bill.paidOn ?? '',
        checkNumber: bill.checkNumber ?? '',
        bankName: bill.bankName ?? '',
      })),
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
