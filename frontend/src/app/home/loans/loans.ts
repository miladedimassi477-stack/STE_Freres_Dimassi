import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import {
  CreateLoanRequest,
  Loan,
  LoanPayment,
  LoanPaymentRequest,
  LoanSummary,
  LoansApi,
} from './loans-api.service';

type LoanDraft = {
  lenderName: string;
  principalAmount: string;
  borrowedOn: string;
  note: string;
};

type PaymentDraft = {
  amount: string;
  paidOn: string;
  note: string;
};

@Component({
  imports: [],
  selector: 'app-loans',
  styleUrl: './loans.css',
  templateUrl: './loans.html',
})
export class Loans implements OnInit, OnDestroy {
  private readonly api = inject(LoansApi);

  protected readonly maxDate = this.toIsoDate(new Date());
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly feedback = signal('');
  protected readonly submitting = signal(false);
  protected readonly modal = signal<
    'create' | 'edit' | 'additional' | 'payment' | 'payment-edit' | 'delete' | 'payment-delete' | 'photo' | null
  >(null);
  protected readonly loans = signal<Loan[]>([]);
  protected readonly summary = signal<LoanSummary>({
    totalBorrowed: 0,
    totalPaid: 0,
    outstandingAmount: 0,
    loanCount: 0,
    activeLoanCount: 0,
  });
  protected readonly animatedSummary = signal({
    totalBorrowed: 0,
    totalPaid: 0,
    outstandingAmount: 0,
  });
  private summaryFrame = 0;
  protected readonly selectedLoan = signal<Loan | null>(null);
  protected readonly selectedPayment = signal<LoanPayment | null>(null);
  protected readonly loanDraft = signal<LoanDraft>(this.newLoanDraft());
  protected readonly paymentDraft = signal<PaymentDraft>(this.newPaymentDraft());
  protected readonly paymentImage = signal<File | null>(null);
  protected readonly removePaymentImage = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    if (this.summaryFrame) window.cancelAnimationFrame(this.summaryFrame);
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const [loans, summary] = await Promise.all([this.api.getLoans(), this.api.getSummary()]);
      this.loans.set(loans);
      this.summary.set(summary);
      this.animateSummary(summary);
    } catch (error: unknown) {
      this.loadError.set(error instanceof HttpErrorResponse
        ? `Les prêts n’ont pas pu être chargés (HTTP ${error.status}).`
        : 'Une erreur inattendue a empêché le chargement des prêts.');
    } finally {
      this.loading.set(false);
    }
  }

  protected openCreateDialog(): void {
    this.openNewLoanDialog();
  }

  protected openAdditionalLoanDialog(loan: Loan): void {
    this.selectedLoan.set(loan);
    this.selectedPayment.set(null);
    this.loanDraft.set({
      ...this.newLoanDraft(),
      lenderName: loan.lenderName,
      borrowedOn: loan.borrowedOn,
      note: loan.note ?? '',
    });
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('additional');
  }

  protected matchingLoansForDraft(): Loan[] {
    const lenderName = this.loanDraft().lenderName.trim().toLocaleLowerCase();
    if (!lenderName) return [];
    return this.loans().filter(
      (loan) => loan.lenderName.trim().toLocaleLowerCase() === lenderName,
    );
  }

  private openNewLoanDialog(lenderName = ''): void {
    this.selectedLoan.set(null);
    this.selectedPayment.set(null);
    this.loanDraft.set({ ...this.newLoanDraft(), lenderName });
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('create');
  }

  protected openEditDialog(loan: Loan): void {
    this.selectedLoan.set(loan);
    this.loanDraft.set({
      lenderName: loan.lenderName,
      principalAmount: String(loan.principalAmount),
      borrowedOn: loan.borrowedOn,
      note: loan.note ?? '',
    });
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('edit');
  }

  protected openDeleteDialog(loan: Loan): void {
    this.selectedLoan.set(loan);
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('delete');
  }

  protected openPaymentDialog(loan: Loan): void {
    this.selectedLoan.set(loan);
    this.selectedPayment.set(null);
    this.paymentDraft.set(this.newPaymentDraft());
    this.paymentImage.set(null);
    this.removePaymentImage.set(false);
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('payment');
  }

  protected openEditPayment(loan: Loan, payment: LoanPayment): void {
    this.selectedLoan.set(loan);
    this.selectedPayment.set(payment);
    this.paymentDraft.set({
      amount: String(payment.amount),
      paidOn: payment.paidOn,
      note: payment.note ?? '',
    });
    this.paymentImage.set(null);
    this.removePaymentImage.set(false);
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('payment-edit');
  }

  protected openDeletePayment(loan: Loan, payment: LoanPayment): void {
    this.selectedLoan.set(loan);
    this.selectedPayment.set(payment);
    this.actionError.set('');
    this.modal.set('payment-delete');
  }

  protected openPaymentPhoto(payment: LoanPayment): void {
    this.selectedPayment.set(payment);
    this.modal.set('photo');
  }

  protected closeDialog(): void {
    if (this.submitting()) return;
    this.modal.set(null);
    this.selectedLoan.set(null);
    this.selectedPayment.set(null);
    this.paymentImage.set(null);
    this.removePaymentImage.set(false);
    this.actionError.set('');
  }

  protected updateLoanDraft(field: keyof LoanDraft, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.loanDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected updatePaymentDraft(field: keyof PaymentDraft, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.paymentDraft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected choosePaymentImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const image = input.files?.[0] ?? null;
    if (!image) return;
    if (!image.type.startsWith('image/')) {
      this.actionError.set('Choisissez une image valide.');
      this.paymentImage.set(null);
      input.value = '';
      return;
    }
    if (image.size > 10 * 1024 * 1024) {
      this.actionError.set('L’image ne doit pas dépasser 10 Mo.');
      this.paymentImage.set(null);
      input.value = '';
      return;
    }
    this.actionError.set('');
    this.paymentImage.set(image);
    this.removePaymentImage.set(false);
    input.value = '';
  }

  protected toggleRemovePaymentImage(event: Event): void {
    const remove = (event.target as HTMLInputElement).checked;
    this.removePaymentImage.set(remove);
    if (remove) this.paymentImage.set(null);
  }

  protected async saveLoan(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting()) return;
    const draft = this.loanDraft();
    const amount = Number(draft.principalAmount);
    const mode = this.modal();
    const editingLoan = mode === 'edit' ? this.selectedLoan() : null;
    const selectedAddition = mode === 'additional' ? this.selectedLoan() : null;
    const matchingLoans = mode === 'create' ? this.matchingLoansForDraft() : [];
    const existingLoan = selectedAddition ?? (matchingLoans.length === 1 ? matchingLoans[0] : null);
    const maximumBorrowedOn = this.maxDate;
    if ((mode === 'edit' || mode === 'additional') && !this.selectedLoan()) {
      this.actionError.set('Le dossier sélectionné est introuvable. Actualisez la page.');
      return;
    }
    if (mode === 'create' && matchingLoans.length > 1) {
      this.actionError.set(
        'Plusieurs dossiers existent pour ce prêteur. Ajoutez le montant depuis la carte concernée.',
      );
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      this.actionError.set(
        mode === 'additional' || (mode === 'create' && matchingLoans.length === 1)
          ? 'Indiquez un montant supplémentaire supérieur à zéro.'
          : 'Indiquez un montant supérieur à zéro.',
      );
      return;
    }
    const invalidLenderOrDate = editingLoan
      ? !draft.lenderName.trim() || !draft.borrowedOn || draft.borrowedOn > maximumBorrowedOn
      : !existingLoan &&
        (!draft.lenderName.trim() || !draft.borrowedOn || draft.borrowedOn > maximumBorrowedOn);
    if (invalidLenderOrDate) {
      this.actionError.set('Indiquez le prêteur, une date valide et un montant supérieur à zéro.');
      return;
    }
    if (editingLoan && amount < editingLoan.totalPaid) {
      this.actionError.set(
        `Le montant initial ne peut pas être inférieur aux remboursements déjà enregistrés (${this.formatAmount(editingLoan.totalPaid)} TND).`,
      );
      return;
    }

    const loanToExtend = editingLoan ?? existingLoan;
    const request: CreateLoanRequest = loanToExtend
      ? {
          lenderName: editingLoan ? draft.lenderName.trim() : loanToExtend.lenderName,
          principalAmount: editingLoan
            ? amount
            : (Math.round(loanToExtend.principalAmount * 1000) + Math.round(amount * 1000)) / 1000,
          borrowedOn: editingLoan ? draft.borrowedOn : loanToExtend.borrowedOn,
          note: editingLoan ? draft.note.trim() || null : loanToExtend.note,
        }
      : {
          lenderName: draft.lenderName.trim(),
          principalAmount: amount,
          borrowedOn: draft.borrowedOn,
          note: draft.note.trim() || null,
        };
    this.submitting.set(true);
    this.actionError.set('');
    try {
      if (loanToExtend) {
        await this.api.updateLoan(loanToExtend.id, request);
      } else {
        await this.api.createLoan(request);
      }
      this.modal.set(null);
      this.selectedLoan.set(null);
      this.selectedPayment.set(null);
      this.feedback.set(
        editingLoan
          ? 'Le prêt a été modifié.'
          : loanToExtend
            ? `Le montant a été ajouté au prêt de ${loanToExtend.lenderName}.`
            : 'Le prêt a été enregistré.',
      );
      await this.load();
    } catch (error: unknown) {
      this.actionError.set(this.getActionError(error, 'Le prêt n’a pas pu être enregistré.'));
    } finally {
      this.submitting.set(false);
    }
  }

  protected async deleteSelectedLoan(): Promise<void> {
    if (this.submitting()) return;
    const loan = this.selectedLoan();
    if (!loan) return;
    this.submitting.set(true);
    this.actionError.set('');
    try {
      await this.api.deleteLoan(loan.id);
      this.modal.set(null);
      this.selectedLoan.set(null);
      this.feedback.set('Le prêt et son historique de remboursements ont été supprimés.');
      await this.load();
    } catch (error: unknown) {
      this.actionError.set(this.getActionError(
        error,
        'Le prêt n’a pas pu être supprimé.',
        'Le prêt a changé. Actualisez la page.',
      ));
    } finally {
      this.submitting.set(false);
    }
  }

  protected async savePayment(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting()) return;
    const loan = this.selectedLoan();
    const payment = this.selectedPayment();
    const draft = this.paymentDraft();
    const amount = Number(draft.amount);
    if (
      !loan ||
      !draft.paidOn ||
      draft.paidOn < loan.borrowedOn ||
      draft.paidOn > this.maxDate ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      this.actionError.set('Saisissez une date valide et un montant supérieur à zéro.');
      return;
    }
    const paidByOtherPayments = loan.totalPaid - (payment?.amount ?? 0);
    if (amount > loan.principalAmount - paidByOtherPayments) {
      this.actionError.set(
        `Le paiement ne peut pas dépasser le solde restant de ${this.formatAmount(loan.principalAmount - paidByOtherPayments)} TND.`,
      );
      return;
    }

    const request: LoanPaymentRequest = {
      amount,
      paidOn: draft.paidOn,
      note: draft.note.trim() || null,
    };
    this.submitting.set(true);
    this.actionError.set('');
    const editingPayment = this.modal() === 'payment-edit' && payment !== null;
    try {
      if (editingPayment && payment) {
        await this.api.updatePayment(
          payment.id,
          request,
          this.paymentImage(),
          this.removePaymentImage(),
        );
      } else {
        await this.api.recordPayment(loan.id, request, this.paymentImage());
      }
      this.modal.set(null);
      this.selectedPayment.set(null);
      this.feedback.set(editingPayment
        ? `Remboursement modifié pour ${loan.lenderName}.`
        : `Remboursement enregistré pour ${loan.lenderName}.`);
      await this.load();
    } catch (error: unknown) {
      this.actionError.set(this.getActionError(error, 'Le remboursement n’a pas pu être enregistré.'));
    } finally {
      this.submitting.set(false);
    }
  }

  protected async deleteSelectedPayment(): Promise<void> {
    if (this.submitting()) return;
    const payment = this.selectedPayment();
    const loan = this.selectedLoan();
    if (!payment || !loan) return;
    this.submitting.set(true);
    this.actionError.set('');
    try {
      await this.api.deletePayment(payment.id);
      this.modal.set(null);
      this.selectedPayment.set(null);
      this.selectedLoan.set(null);
      this.feedback.set(`Remboursement supprimé pour ${loan.lenderName}.`);
      await this.load();
    } catch (error: unknown) {
      this.actionError.set(this.getActionError(error, 'Le remboursement n’a pas pu être supprimé.'));
    } finally {
      this.submitting.set(false);
    }
  }

  protected paymentDateMin(): string {
    return this.selectedLoan()?.borrowedOn ?? this.maxDate;
  }

  protected printPaymentPhoto(): void {
    document.body.classList.add('loan-payment-print-mode');
    window.setTimeout(() => window.print(), 0);
  }

  @HostListener('window:afterprint')
  protected finishPrintingPaymentPhoto(): void {
    document.body.classList.remove('loan-payment-print-mode');
  }

  protected formatAmount(amount: number): string {
    return new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    }).format(amount);
  }

  private animateSummary(target: LoanSummary): void {
    if (this.summaryFrame) {
      window.cancelAnimationFrame(this.summaryFrame);
      this.summaryFrame = 0;
    }

    const destination = {
      totalBorrowed: target.totalBorrowed,
      totalPaid: target.totalPaid,
      outstandingAmount: target.outstandingAmount,
    };
    if (
      typeof window.requestAnimationFrame !== 'function' ||
      typeof window.matchMedia !== 'function' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      this.animatedSummary.set(destination);
      return;
    }

    const initial = this.animatedSummary();
    const startedAt = performance.now();
    const duration = 650;
    const animate = (timestamp: number): void => {
      const progress = Math.min(1, (timestamp - startedAt) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      this.animatedSummary.set({
        totalBorrowed: initial.totalBorrowed + (destination.totalBorrowed - initial.totalBorrowed) * eased,
        totalPaid: initial.totalPaid + (destination.totalPaid - initial.totalPaid) * eased,
        outstandingAmount: initial.outstandingAmount +
          (destination.outstandingAmount - initial.outstandingAmount) * eased,
      });
      if (progress < 1) this.summaryFrame = window.requestAnimationFrame(animate);
      else this.summaryFrame = 0;
    };
    this.summaryFrame = window.requestAnimationFrame(animate);
  }

  protected formatDate(date: string): string {
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${date}T12:00:00`));
  }

  protected loanDateMax(): string {
    return this.maxDate;
  }

  private newLoanDraft(): LoanDraft {
    return { lenderName: '', principalAmount: '', borrowedOn: this.maxDate, note: '' };
  }

  private newPaymentDraft(): PaymentDraft {
    return { amount: '', paidOn: this.maxDate, note: '' };
  }

  private getActionError(
    error: unknown,
    fallback: string,
    conflictMessage = 'Ce prêt est déjà soldé ou son solde a changé. Actualisez la page.',
  ): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'Impossible de joindre le serveur. Vérifiez la connexion.';
      if (error.status === 400) return 'Vérifiez les informations saisies et le solde restant.';
      if (error.status === 401 || error.status === 403) return 'Votre session a expiré. Reconnectez-vous.';
      if (error.status === 404) return 'Ce prêt est introuvable. Actualisez la page.';
      if (error.status === 409) return conflictMessage;
      return `${fallback} (HTTP ${error.status}).`;
    }
    return fallback;
  }

  private toIsoDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
  }
}
