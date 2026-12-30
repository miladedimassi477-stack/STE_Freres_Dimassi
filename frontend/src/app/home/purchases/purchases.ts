import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import {
  PurchaseInvoice,
  PurchasePayment,
  PurchasePaymentRequest,
  PurchasesApi,
} from './purchases-api.service';
import { filterPurchases, fromMillimes, parseMillimes, toMillimes } from './purchases-ordering';

interface InvoiceDraft {
  supplierName: string;
  factureDate: string;
  totalAmount: string;
  description: string;
}

interface PaymentDraft {
  amount: string;
  paidOn: string;
  note: string;
}

type PurchaseDialog = 'create' | 'edit' | 'payment' | 'payment-edit' | null;

@Component({
  selector: 'app-purchases',
  styleUrl: './purchases.css',
  templateUrl: './purchases.html',
})
export class Purchases implements OnInit, OnDestroy {
  private readonly api = inject(PurchasesApi);
  private dialogCloseTimer: number | null = null;
  @ViewChild('detailDialog') private detailDialog?: ElementRef<HTMLDialogElement>;

  protected readonly maxDate = this.today();
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly feedback = signal('');
  protected readonly submitting = signal(false);
  protected readonly preparingImage = signal(false);
  protected readonly invoices = signal<PurchaseInvoice[]>([]);
  protected readonly query = signal('');
  protected readonly statusFilter = signal<'ALL' | PurchaseInvoice['status']>('ALL');
  protected readonly selectedInvoice = signal<PurchaseInvoice | null>(null);
  protected readonly selectedPayment = signal<PurchasePayment | null>(null);
  protected readonly dialog = signal<PurchaseDialog>(null);
  protected readonly closingDialog = signal(false);
  protected readonly invoiceDraft = signal<InvoiceDraft>(this.newInvoiceDraft());
  protected readonly paymentDraft = signal<PaymentDraft>(this.newPaymentDraft());
  protected readonly selectedImage = signal<File | null>(null);
  protected readonly imagePreview = signal('');
  protected readonly zoomed = signal(false);
  protected readonly filteredInvoices = computed(() =>
    filterPurchases(this.invoices(), this.query(), this.statusFilter()),
  );
  protected readonly globalRemaining = computed(() =>
    fromMillimes(this.invoices().reduce((sum, invoice) => sum + toMillimes(invoice.remainingAmount), 0)),
  );

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    this.cancelDialogClose();
    this.clearPreview();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      this.invoices.set(await this.api.getFactures());
      const selectedId = this.selectedInvoice()?.id;
      if (selectedId != null) {
        this.selectedInvoice.set(this.invoices().find((invoice) => invoice.id === selectedId) ?? null);
      }
    } catch (error: unknown) {
      this.loadError.set(error instanceof HttpErrorResponse
        ? `Les factures n’ont pas pu être chargées (HTTP ${error.status}).`
        : 'Une erreur inattendue a empêché le chargement des factures.');
    } finally {
      this.loading.set(false);
    }
  }

  protected openCreateDialog(): void {
    this.cancelDialogClose();
    this.clearPreview();
    this.selectedInvoice.set(null);
    this.invoiceDraft.set(this.newInvoiceDraft());
    this.actionError.set('');
    this.dialog.set('create');
  }

  protected openEditDialog(invoice: PurchaseInvoice): void {
    this.cancelDialogClose();
    this.clearPreview();
    this.selectedInvoice.set(invoice);
    this.invoiceDraft.set({
      supplierName: invoice.supplierName ?? '',
      factureDate: invoice.factureDate ?? '',
      totalAmount: String(invoice.totalAmount),
      description: invoice.description ?? '',
    });
    this.actionError.set('');
    this.dialog.set('edit');
  }

  protected openDetail(invoice: PurchaseInvoice): void {
    this.selectedInvoice.set(invoice);
    this.zoomed.set(false);
    this.detailDialog?.nativeElement.showModal();
  }

  protected closeDetail(): void {
    this.detailDialog?.nativeElement.close();
    this.zoomed.set(false);
  }

  protected closeDialog(): void {
    if (this.submitting() || !this.dialog()) return;
    this.beginDialogClose();
  }

  protected closeDetailOnBackdrop(event: MouseEvent): void {
    if (event.target === event.currentTarget) this.closeDetail();
  }

  protected updateQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected updateStatus(event: Event): void {
    this.statusFilter.set((event.target as HTMLSelectElement).value as 'ALL' | PurchaseInvoice['status']);
  }

  protected updateInvoiceDraft(field: keyof InvoiceDraft, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.invoiceDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected async chooseImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.actionError.set('');
    if (!file.type.startsWith('image/')) {
      this.actionError.set('Choisissez un fichier image valide.');
      input.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.actionError.set('La photo ne doit pas dépasser 10 Mo.');
      input.value = '';
      return;
    }

    this.preparingImage.set(true);
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      if (bitmap.width * bitmap.height > 40_000_000) {
        bitmap.close();
        throw new Error('La résolution de la photo est trop élevée.');
      }
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('La photo n’a pas pu être préparée.');
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (result) => result ? resolve(result) : reject(new Error('La photo n’a pas pu être préparée.')),
          'image/jpeg',
          0.92,
        ),
      );
      const normalized = new File([blob], 'facture.jpg', { type: 'image/jpeg' });
      this.setPreview(URL.createObjectURL(normalized));
      this.selectedImage.set(normalized);
    } catch (error: unknown) {
      this.actionError.set(error instanceof Error
        ? error.message
        : 'La photo n’a pas pu être lue. Choisissez une image JPG ou PNG.');
    } finally {
      this.preparingImage.set(false);
      input.value = '';
    }
  }

  protected async saveInvoice(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting()) return;
    const draft = this.invoiceDraft();
    const amountMillimes = parseMillimes(draft.totalAmount);
    const editing = this.dialog() === 'edit' ? this.selectedInvoice() : null;
    if (amountMillimes == null || amountMillimes <= 0) {
      this.actionError.set('Saisissez un montant positif avec au plus trois décimales.');
      return;
    }
    if (!editing && !this.selectedImage()) {
      this.actionError.set('Ajoutez une photo de la facture.');
      return;
    }
    if (draft.factureDate && draft.factureDate > this.maxDate) {
      this.actionError.set('La date de facture ne peut pas être future.');
      return;
    }
    if (editing && amountMillimes < toMillimes(editing.paidAmount)) {
      this.actionError.set('Le total ne peut pas être inférieur au montant déjà payé.');
      return;
    }
    this.submitting.set(true);
    this.actionError.set('');
    try {
      const data = {
        supplierName: draft.supplierName.trim(),
        factureDate: draft.factureDate,
        totalAmount: fromMillimes(amountMillimes),
        description: draft.description.trim(),
      };
      if (editing) {
        await this.api.updateFacture(editing.id, { ...data, image: this.selectedImage() });
      } else {
        const image = this.selectedImage();
        if (!image) return;
        await this.api.createFacture({ ...data, image });
      }
      this.beginDialogClose();
      this.feedback.set(editing ? 'La facture a été modifiée.' : 'La facture a été enregistrée.');
      await this.load();
    } catch (error: unknown) {
      this.actionError.set(this.getActionError(error, 'La facture n’a pas pu être enregistrée.'));
    } finally {
      this.submitting.set(false);
    }
  }

  protected async deleteInvoice(invoice: PurchaseInvoice): Promise<void> {
    if (!window.confirm(`Supprimer définitivement la facture de ${invoice.supplierName || 'ce fournisseur'} et son historique de paiements ?`)) {
      return;
    }
    this.actionError.set('');
    try {
      await this.api.deleteFacture(invoice.id);
      this.closeDetail();
      this.selectedInvoice.set(null);
      this.feedback.set('La facture a été supprimée.');
      await this.load();
    } catch (error: unknown) {
      this.actionError.set(this.getActionError(error, 'La facture n’a pas pu être supprimée.'));
    }
  }

  protected openPaymentDialog(invoice: PurchaseInvoice): void {
    this.cancelDialogClose();
    this.selectedInvoice.set(invoice);
    this.selectedPayment.set(null);
    this.paymentDraft.set(this.newPaymentDraft(invoice.remainingAmount));
    this.actionError.set('');
    this.dialog.set('payment');
  }

  protected openEditPayment(payment: PurchasePayment): void {
    this.cancelDialogClose();
    this.selectedPayment.set(payment);
    this.paymentDraft.set({
      amount: String(payment.amount),
      paidOn: payment.paidOn,
      note: payment.note ?? '',
    });
    this.actionError.set('');
    this.dialog.set('payment-edit');
  }

  protected updatePaymentDraft(field: keyof PaymentDraft, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    this.paymentDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected async savePayment(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting()) return;
    const invoice = this.selectedInvoice();
    const payment = this.selectedPayment();
    const draft = this.paymentDraft();
    const amountMillimes = parseMillimes(draft.amount);
    if (!invoice || !draft.paidOn || draft.paidOn > this.maxDate
      || amountMillimes == null || amountMillimes <= 0) {
      this.actionError.set('Saisissez une date valide et un montant positif avec au plus trois décimales.');
      return;
    }
    const otherPayments = toMillimes(invoice.paidAmount) - (payment ? toMillimes(payment.amount) : 0);
    if (amountMillimes > toMillimes(invoice.totalAmount) - otherPayments) {
      this.actionError.set('Le paiement dépasse le montant restant.');
      return;
    }

    const request: PurchasePaymentRequest = {
      amount: fromMillimes(amountMillimes),
      paidOn: draft.paidOn,
      note: draft.note.trim() || null,
    };
    this.submitting.set(true);
    this.actionError.set('');
    try {
      const updated = payment
        ? await this.api.updatePayment(payment.id, request)
        : await this.api.addPayment(invoice.id, request);
      this.replaceInvoice(updated);
      this.beginDialogClose();
      this.feedback.set(payment ? 'Le paiement a été corrigé.' : 'Le paiement a été enregistré.');
    } catch (error: unknown) {
      this.actionError.set(this.getActionError(error, 'Le paiement n’a pas pu être enregistré.'));
    } finally {
      this.submitting.set(false);
    }
  }

  protected async deletePayment(payment: PurchasePayment): Promise<void> {
    if (!window.confirm('Supprimer ce paiement de l’historique ?')) return;
    this.actionError.set('');
    try {
      const updated = await this.api.deletePayment(payment.id);
      this.replaceInvoice(updated);
      this.feedback.set('Le paiement a été supprimé.');
    } catch (error: unknown) {
      this.actionError.set(this.getActionError(error, 'Le paiement n’a pas pu être supprimé.'));
    }
  }

  protected printImage(): void {
    document.body.classList.add('print-purchase-image');
    window.focus();
    window.setTimeout(() => window.print(), 0);
  }

  @HostListener('window:afterprint')
  protected finishPrinting(): void {
    document.body.classList.remove('print-purchase-image');
  }

  protected formatAmount(amount: number): string {
    return new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: 2,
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

  protected statusLabel(status: PurchaseInvoice['status']): string {
    return status === 'PAID' ? 'Payée' : status === 'PARTIAL' ? 'Partiellement payée' : 'Non payée';
  }

  protected toggleZoom(): void {
    this.zoomed.update((zoomed) => !zoomed);
  }

  protected invoiceImageUrl(invoice: PurchaseInvoice): string {
    return invoice.imageUrl;
  }

  private replaceInvoice(invoice: PurchaseInvoice): void {
    this.invoices.update((items) => items.map((item) => item.id === invoice.id ? invoice : item));
    this.selectedInvoice.set(invoice);
  }

  private setPreview(url: string): void {
    this.clearPreview();
    this.imagePreview.set(url);
  }

  private clearPreview(): void {
    const preview = this.imagePreview();
    if (preview) URL.revokeObjectURL(preview);
    this.imagePreview.set('');
    this.selectedImage.set(null);
  }

  private beginDialogClose(): void {
    this.cancelDialogClose();
    this.closingDialog.set(true);
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.dialogCloseTimer = window.setTimeout(() => {
      this.dialog.set(null);
      this.closingDialog.set(false);
      this.actionError.set('');
      this.clearPreview();
      this.dialogCloseTimer = null;
    }, reducedMotion ? 0 : 180);
  }

  private cancelDialogClose(): void {
    if (this.dialogCloseTimer != null) {
      window.clearTimeout(this.dialogCloseTimer);
      this.dialogCloseTimer = null;
    }
    this.closingDialog.set(false);
  }

  private newInvoiceDraft(): InvoiceDraft {
    return { supplierName: '', factureDate: this.maxDate, totalAmount: '', description: '' };
  }

  private newPaymentDraft(amount = 0): PaymentDraft {
    return { amount: amount > 0 ? String(amount) : '', paidOn: this.maxDate, note: '' };
  }

  private getActionError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'Impossible de joindre le serveur. Vérifiez la connexion.';
      if (error.status === 400) return 'Vérifiez les informations saisies et le montant restant.';
      if (error.status === 401 || error.status === 403) return 'Votre session a expiré. Reconnectez-vous.';
      if (error.status === 404) return 'Cette facture ou ce paiement est introuvable. Actualisez la page.';
      if (error.status === 413) return 'La photo dépasse la taille maximale autorisée de 10 Mo.';
      return `${fallback} (HTTP ${error.status}).`;
    }
    return fallback;
  }

  private today(): string {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
