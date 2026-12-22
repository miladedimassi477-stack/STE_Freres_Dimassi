import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  HostListener,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CarrierDevis,
  GeneralDevis,
  GeneralDevisRequest,
  PlateauCarrier,
  PlateauCarrierStatus,
  PlateauDashboard,
  PlateauPaymentMethod,
  PlateauPaymentPool,
  PlateauSpecialApi,
} from './plateau-special-api.service';
import { COMPANY_BILLING_DEFAULTS } from '../company-billing-defaults';
import { CLIENT_BILLING_DEFAULTS } from '../client-billing-defaults';
import { amountToFrenchWords as toFrenchAmountInWords } from '../amount-to-words';
import { nextMonthlyDocumentNumber } from '../document-number';

interface CarrierDraft {
  clientName: string;
  clientPhone: string;
  destination: string;
  lengthMeters: number | null;
  widthMeters: number | null;
  heightMeters: number | null;
  amountDue: number | null;
  advanceAmount: number | null;
  desiredDeliveryOn: string;
  description: string;
}

interface PaymentDraft {
  amount: number;
  paidOn: string;
  pool: PlateauPaymentPool;
  reference: string;
}

interface GeneralDevisDraft {
  devisNumber: string;
  devisDate: string;
  sellerAddress: string;
  sellerPhone: string;
  sellerEmail: string;
  sellerTaxId: string;
  sellerRib: string;
  clientCode: string;
  clientName: string;
  clientTaxId: string;
  clientAddress: string;
  clientPostalCode: string;
  clientCity: string;
  clientCountry: string;
  clientPhone: string;
  clientFax: string;
  clientEmail: string;
  itemReference: string;
  itemDescription: string;
  quantity: number;
  unitPrice: number;
  fodecRate: number;
  vatRate: number;
  notes: string;
}

interface DevisTotals {
  totalHt: number;
  totalFodec: number;
  totalHtva: number;
  totalVat: number;
  totalTtc: number;
}

interface CarrierDevisDraft extends GeneralDevisDraft {
  companyName: string;
  destination: string;
}

type CarrierFilter = 'ALL' | PlateauCarrierStatus;

@Component({
  selector: 'app-plateau-special',
  imports: [FormsModule],
  templateUrl: './plateau-special.html',
})
export class PlateauSpecial implements OnInit {
  private readonly api = inject(PlateauSpecialApi);

  @ViewChild('carrierDialog') private carrierDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('deliveryDialog') private deliveryDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('paymentDialog') private paymentDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('devisDialog') private devisDialog?: ElementRef<HTMLDialogElement>;
  @ViewChild('carrierDevisDialog') private carrierDevisDialog?: ElementRef<HTMLDialogElement>;

  protected readonly todayDate = this.getTodayDate();
  protected readonly dashboard = signal<PlateauDashboard | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly feedback = signal('');
  protected readonly carrierError = signal('');
  protected readonly deliveryError = signal('');
  protected readonly paymentError = signal('');
  protected readonly devisError = signal('');
  protected readonly carrierDevis = signal<CarrierDevis | null>(null);
  protected readonly savedGeneralDevis = signal<GeneralDevis | null>(null);
  protected readonly amountToFrenchWords = toFrenchAmountInWords;
  protected readonly companyName = 'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE';
  protected readonly companyBillingDefaults = COMPANY_BILLING_DEFAULTS;
  protected readonly searchText = signal('');
  protected readonly filter = signal<CarrierFilter>('ALL');
  protected readonly filteredCarriers = computed(() => {
    const query = this.searchText().trim().toLocaleLowerCase();
    return (this.dashboard()?.carriers ?? []).filter((carrier) => {
      const matchesStatus = this.filter() === 'ALL' || carrier.status === this.filter();
      const searchable =
        `${carrier.reference} ${carrier.clientName} ${carrier.clientPhone ?? ''} ${carrier.destination ?? ''}`.toLocaleLowerCase();
      const phoneQuery = query.replace(/\D/g, '');
      const phoneDigits = (carrier.clientPhone ?? '').replace(/\D/g, '');
      const matchesSearch =
        !query ||
        searchable.includes(query) ||
        (phoneQuery.length > 0 && phoneDigits.includes(phoneQuery));
      return matchesStatus && matchesSearch;
    });
  });

  protected carrierSaving = false;
  protected deliverySaving = false;
  protected paymentSaving = false;
  protected devisSaving = false;
  protected carrierDraft = this.createCarrierDraft();
  protected deliveryCarrier: PlateauCarrier | null = null;
  protected deliveryDate = this.todayDate;
  protected paymentCarrier: PlateauCarrier | null = null;
  protected paymentDraft = this.createPaymentDraft();
  protected carrierDevisDraft: CarrierDevisDraft | null = null;
  protected generalDevisDraft = this.createGeneralDevisDraft();

  ngOnInit(): void {
    void this.loadDashboard();
  }

  protected async loadDashboard(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      this.dashboard.set(await this.api.getDashboard());
    } catch (error: unknown) {
      this.error.set(this.getErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }

  protected openCarrierDialog(): void {
    this.carrierDraft = this.createCarrierDraft();
    this.carrierError.set('');
    const dialog = this.carrierDialog?.nativeElement;
    if (!dialog) throw new Error('The carrier form dialog is not available.');
    if (!dialog.open) dialog.showModal();
  }

  protected async saveCarrier(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    this.carrierError.set('');
    this.carrierSaving = true;
    try {
      const carrier = await this.api.createCarrier({
        reference: null,
        clientName: this.carrierDraft.clientName.trim(),
        clientPhone: this.normalize(this.carrierDraft.clientPhone),
        destination: this.normalize(this.carrierDraft.destination),
        lengthMeters: this.carrierDraft.lengthMeters,
        widthMeters: this.carrierDraft.widthMeters ?? 0,
        heightMeters: this.carrierDraft.heightMeters ?? 0,
        amountDue: this.carrierDraft.amountDue ?? 0,
        advanceAmount: this.carrierDraft.advanceAmount ?? 0,
        desiredDeliveryOn: this.carrierDraft.desiredDeliveryOn || null,
        description: this.carrierDraft.description.trim(),
      });
      this.closeCarrierDialog();
      this.feedback.set(`Le dossier ${carrier.reference} a été enregistré.`);
      await this.loadDashboard();
    } catch (error: unknown) {
      this.carrierError.set(this.getErrorMessage(error));
    } finally {
      this.carrierSaving = false;
    }
  }

  protected async deleteCarrier(carrier: PlateauCarrier): Promise<void> {
    if (
      !window.confirm(
        `Supprimer le dossier ${carrier.reference} ? Cette action est irréversible.`,
      )
    ) {
      return;
    }
    try {
      await this.api.deleteCarrier(carrier.id);
      this.feedback.set(`Le dossier ${carrier.reference} a été supprimé.`);
      await this.loadDashboard();
    } catch (error: unknown) {
      this.error.set(this.getErrorMessage(error));
    }
  }

  protected openDeliveryDialog(carrier: PlateauCarrier): void {
    this.deliveryCarrier = carrier;
    this.deliveryDate = this.todayDate;
    this.deliveryError.set('');
    const dialog = this.deliveryDialog?.nativeElement;
    if (!dialog) throw new Error('The delivery dialog is not available.');
    if (!dialog.open) dialog.showModal();
  }

  protected async saveDelivery(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!this.deliveryCarrier) return;
    this.deliveryError.set('');
    this.deliverySaving = true;
    try {
      const carrier = await this.api.recordDelivery(this.deliveryCarrier.id, this.deliveryDate);
      this.closeDeliveryDialog();
      this.feedback.set(`Le porteur ${carrier.reference} est marqué comme livré.`);
      await this.loadDashboard();
    } catch (error: unknown) {
      this.deliveryError.set(this.getErrorMessage(error));
    } finally {
      this.deliverySaving = false;
    }
  }

  protected closeDeliveryDialog(): void {
    const dialog = this.deliveryDialog?.nativeElement;
    if (dialog?.open) dialog.close();
  }

  protected openPaymentDialog(carrier: PlateauCarrier): void {
    this.paymentCarrier = carrier;
    this.paymentDraft = this.createPaymentDraft(carrier.balanceDue);
    this.paymentError.set('');
    const dialog = this.paymentDialog?.nativeElement;
    if (!dialog) throw new Error('The payment dialog is not available.');
    if (!dialog.open) dialog.showModal();
  }

  protected async savePayment(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!this.paymentCarrier) return;
    this.paymentError.set('');
    this.paymentSaving = true;
    try {
      const carrier = await this.api.recordPayment(this.paymentCarrier.id, {
        amount: this.paymentDraft.amount,
        paidOn: this.paymentDraft.paidOn,
        pool: this.paymentDraft.pool,
        reference: this.normalize(this.paymentDraft.reference),
      });
      this.closePaymentDialog();
      this.feedback.set(
        `Paiement enregistré pour ${carrier.reference}. Le devis acquitté est prêt.`,
      );
      await this.loadDashboard();
      await this.openCarrierDevis(carrier.id);
    } catch (error: unknown) {
      this.paymentError.set(this.getErrorMessage(error));
    } finally {
      this.paymentSaving = false;
    }
  }

  protected closePaymentDialog(): void {
    const dialog = this.paymentDialog?.nativeElement;
    if (dialog?.open) dialog.close();
  }

  protected async openCarrierDevis(carrierId: number): Promise<void> {
    this.error.set('');
    try {
      const devis = await this.api.getCarrierDevis(carrierId);
      this.carrierDevis.set(devis);
      this.carrierDevisDraft = this.createCarrierDevisDraft(devis);
      const dialog = this.carrierDevisDialog?.nativeElement;
      if (!dialog) throw new Error('The carrier devis dialog is not available.');
      if (!dialog.open) dialog.showModal();
    } catch (error: unknown) {
      this.error.set(this.getErrorMessage(error));
    }
  }

  protected closeCarrierDevis(): void {
    const dialog = this.carrierDevisDialog?.nativeElement;
    if (dialog?.open) dialog.close();
  }

  protected openDevisDialog(): void {
    this.generalDevisDraft = this.createGeneralDevisDraft();
    this.savedGeneralDevis.set(null);
    this.devisError.set('');
    const dialog = this.devisDialog?.nativeElement;
    if (!dialog) throw new Error('The devis form dialog is not available.');
    if (!dialog.open) dialog.showModal();
  }

  protected updateGeneralDevisDate(value: string): void {
    this.generalDevisDraft.devisNumber = nextMonthlyDocumentNumber('DEVIS', value);
  }

  protected closeCarrierDialog(): void {
    const dialog = this.carrierDialog?.nativeElement;
    if (dialog?.open) dialog.close();
  }

  protected closeDevisDialog(): void {
    const dialog = this.devisDialog?.nativeElement;
    if (dialog?.open) dialog.close();
  }

  protected closeOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target === dialog) dialog.close();
  }

  protected async saveAndPrintDevis(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    this.devisError.set('');
    if (this.savedGeneralDevis()) {
      this.printDevis();
      return;
    }

    this.devisSaving = true;
    try {
      const devis = await this.api.createGeneralDevis(this.toGeneralDevisRequest());
      this.generalDevisDraft.devisNumber = devis.devisNumber;
      this.savedGeneralDevis.set(devis);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      this.printDevis();
    } catch (error: unknown) {
      this.devisError.set(this.getErrorMessage(error));
    } finally {
      this.devisSaving = false;
    }
  }

  protected quoteTotals(): DevisTotals {
    const saved = this.savedGeneralDevis();
    if (saved) {
      return {
        totalHt: saved.totalHt,
        totalFodec: saved.totalFodec,
        totalHtva: saved.totalHtva,
        totalVat: saved.totalVat,
        totalTtc: saved.totalTtc,
      };
    }
    return this.calculateDevisTotals(this.generalDevisDraft);
  }

  protected carrierQuoteTotals(): DevisTotals {
    return this.carrierDevisDraft
      ? this.calculateDevisTotals(this.carrierDevisDraft)
      : { totalHt: 0, totalFodec: 0, totalHtva: 0, totalVat: 0, totalTtc: 0 };
  }

  protected carrierFilterCount(filter: CarrierFilter): number {
    const summary = this.dashboard()?.summary;
    if (!summary) return 0;
    switch (filter) {
      case 'ALL':
        return summary.totalCount;
      case 'IN_PROGRESS':
        return summary.inProgressCount;
      case 'DELIVERED':
        return summary.deliveredUnpaidCount;
      case 'PAID':
        return summary.paidCount;
    }
  }

  protected setFilter(filter: CarrierFilter): void {
    this.filter.set(filter);
  }

  protected updateSearch(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) this.searchText.set(target.value);
  }

  protected statusLabel(status: PlateauCarrierStatus): string {
    switch (status) {
      case 'IN_PROGRESS':
        return 'En fabrication';
      case 'DELIVERED':
        return 'Livré · à régler';
      case 'PAID':
        return 'Payé';
    }
  }

  protected statusMessage(carrier: PlateauCarrier): string {
    switch (carrier.status) {
      case 'IN_PROGRESS':
        return 'En fabrication';
      case 'DELIVERED':
        return 'Prêt pour paiement';
      case 'PAID':
        return `Réglé le ${this.formatDate(carrier.paidOn)}`;
    }
  }

  protected progressPercent(status: PlateauCarrierStatus): number {
    return status === 'IN_PROGRESS' ? 55 : 100;
  }

  protected paymentMethodLabel(method: PlateauPaymentMethod): string {
    switch (method) {
      case 'BUREAU':
        return 'Bureau';
      case 'BANK':
        return 'Bank';
      case 'CASH':
        return 'Espèces';
      case 'BANK_TRANSFER':
        return 'Virement';
      case 'CHECK':
        return 'Chèque';
      case 'OTHER':
        return 'Autre';
    }
  }

  protected formatAmount(amount: number): string {
    return new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }).format(amount);
  }

  protected formatDate(date: string | null): string {
    if (!date) return '—';
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${date}T12:00:00`));
  }

  protected printDevis(): void {
    document.body.classList.add('plateau-devis-print-mode');
    window.print();
  }

  protected printCarrierDevis(event: SubmitEvent): void {
    event.preventDefault();
    document.body.classList.add('plateau-devis-print-mode');
    window.print();
  }

  @HostListener('window:afterprint')
  protected finishPrinting(): void {
    document.body.classList.remove('plateau-devis-print-mode');
  }

  private toGeneralDevisRequest(): GeneralDevisRequest {
    const draft = this.generalDevisDraft;
    return {
      devisNumber: this.normalize(draft.devisNumber),
      devisDate: draft.devisDate,
      sellerAddress: draft.sellerAddress.trim(),
      sellerTaxId: this.normalize(draft.sellerTaxId),
      sellerRib: this.normalize(draft.sellerRib),
      clientName: draft.clientName.trim(),
      clientTaxId: this.normalize(draft.clientTaxId),
      clientAddress: this.normalize(draft.clientAddress),
      itemReference: this.normalize(draft.itemReference),
      itemDescription: draft.itemDescription.trim(),
      quantity: draft.quantity,
      unitPrice: draft.unitPrice,
      fodecRate: draft.fodecRate,
      vatRate: draft.vatRate,
      amountInWords: toFrenchAmountInWords(this.quoteTotals().totalTtc),
      notes: this.normalize(draft.notes),
    };
  }

  private createCarrierDraft(): CarrierDraft {
    return {
      clientName: '',
      clientPhone: '',
      destination: '',
      lengthMeters: null,
      widthMeters: null,
      heightMeters: null,
      amountDue: null,
      advanceAmount: 0,
      desiredDeliveryOn: '',
      description: '',
    };
  }

  private createCarrierDevisDraft(devis: CarrierDevis): CarrierDevisDraft {
    const fodecRate = 1;
    const vatRate = 19;
    return {
      companyName: devis.companyName,
      devisNumber: devis.invoiceNumber,
      devisDate: devis.paidOn,
      ...COMPANY_BILLING_DEFAULTS,
      ...CLIENT_BILLING_DEFAULTS,
      itemReference: devis.reference,
      itemDescription: devis.description,
      quantity: 1,
      unitPrice: devis.amount,
      fodecRate,
      vatRate,
      notes: '',
      destination: devis.destination ?? '',
    };
  }

  private calculateDevisTotals(
    draft: Pick<GeneralDevisDraft, 'quantity' | 'unitPrice' | 'fodecRate' | 'vatRate'>,
  ): DevisTotals {
    const taxMultiplier = (1 + draft.fodecRate / 100) * (1 + draft.vatRate / 100);
    const unitPriceHt = draft.unitPrice / taxMultiplier;
    const totalHt = this.roundAmount(draft.quantity * unitPriceHt);
    const totalFodec = this.roundAmount(totalHt * (draft.fodecRate / 100));
    const totalHtva = this.roundAmount(totalHt + totalFodec);
    const totalVat = this.roundAmount(totalHtva * (draft.vatRate / 100));
    const totalTtc = this.roundAmount(draft.quantity * draft.unitPrice);
    return {
      totalHt,
      totalFodec,
      totalHtva,
      totalVat,
      totalTtc,
    };
  }

  private createPaymentDraft(amount = 0): PaymentDraft {
    return { amount, paidOn: this.todayDate, pool: 'BUREAU', reference: '' };
  }

  private createGeneralDevisDraft(): GeneralDevisDraft {
    const devisDate = this.todayDate;
    return {
      devisNumber: nextMonthlyDocumentNumber('DEVIS', devisDate),
      devisDate,
      ...COMPANY_BILLING_DEFAULTS,
      ...CLIENT_BILLING_DEFAULTS,
      itemReference: '',
      itemDescription: '',
      quantity: 1,
      unitPrice: 0,
      fodecRate: 1,
      vatRate: 19,
      notes: '',
    };
  }

  private roundAmount(value: number): number {
    return Math.round((value + Number.EPSILON) * 1000) / 1000;
  }

  private normalize(value: string): string | null {
    const normalized = value.trim();
    return normalized.length > 0 ? normalized : null;
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { message?: unknown; detail?: unknown } | null;
      if (body && typeof body.message === 'string') return body.message;
      if (body && typeof body.detail === 'string') return body.detail;
      if (error.status === 0) return 'Impossible de joindre le serveur. Vérifiez la connexion.';
      return `La requête a échoué (HTTP ${error.status}).`;
    }
    return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.';
  }

  private getTodayDate(): string {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
