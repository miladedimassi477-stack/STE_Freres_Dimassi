import { HttpErrorResponse } from '@angular/common/http';
import { Component, HostListener, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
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

type LoanHistoryEntry =
  | {
      id: string;
      sortId: number;
      type: 'loan';
      date: string;
      amount: number;
      note: string | null;
      loan: Loan;
    }
  | {
      id: string;
      sortId: number;
      type: 'payment';
      date: string;
      amount: number;
      note: string | null;
      loan: Loan;
      payment: LoanPayment;
    };

interface LoanGroup {
  key: string;
  lenderName: string;
  totalBorrowed: number;
  totalPaid: number;
  outstandingAmount: number;
  paidOff: boolean;
  loans: Loan[];
  history: LoanHistoryEntry[];
}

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
  protected readonly modalClosing = signal(false);
  protected readonly loans = signal<Loan[]>([]);
  protected readonly loanGroups = computed<LoanGroup[]>(() => {
    const groups = new Map<string, Loan[]>();
    for (const loan of this.loans()) {
      const key = loan.lenderName.trim().replace(/\s+/g, ' ').normalize('NFC').toLocaleLowerCase('fr');
      groups.set(key, [...(groups.get(key) ?? []), loan]);
    }

    return [...groups.entries()].map(([key, loans]) => {
      const history = loans.flatMap<LoanHistoryEntry>((loan) => [
        {
          id: `loan-${loan.id}`,
          sortId: loan.id,
          type: 'loan',
          date: loan.borrowedOn,
          amount: loan.principalAmount,
          note: loan.note,
          loan,
        },
        ...loan.payments.map((payment) => ({
          id: `payment-${payment.id}`,
          sortId: payment.id,
          type: 'payment' as const,
          date: payment.paidOn,
          amount: payment.amount,
          note: payment.note,
          loan,
          payment,
        })),
      ]).sort((left, right) =>
        right.date.localeCompare(left.date) ||
        (left.type === right.type ? right.sortId - left.sortId : left.type === 'payment' ? -1 : 1),
      );
      const totalBorrowed = loans.reduce(
        (total, loan) => total + Math.round(loan.principalAmount * 1000),
        0,
      ) / 1000;
      const totalPaid = loans.reduce(
        (total, loan) => total + Math.round(loan.totalPaid * 1000),
        0,
      ) / 1000;
      const outstandingAmount = loans.reduce(
        (total, loan) => total + Math.round(loan.outstandingAmount * 1000),
        0,
      ) / 1000;
      return {
        key,
        lenderName: loans[0].lenderName,
        totalBorrowed,
        totalPaid,
        outstandingAmount,
        paidOff: outstandingAmount === 0,
        loans,
        history,
      };
    });
  });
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
  private modalCloseTimer = 0;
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
    if (this.modalCloseTimer) window.clearTimeout(this.modalCloseTimer);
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
    this.prepareDialog();
    this.selectedLoan.set(loan);
    this.selectedPayment.set(null);
    this.loanDraft.set({
      ...this.newLoanDraft(),
      lenderName: loan.lenderName,
    });
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('additional');
  }

  private openNewLoanDialog(lenderName = ''): void {
    this.prepareDialog();
    this.selectedLoan.set(null);
    this.selectedPayment.set(null);
    this.loanDraft.set({ ...this.newLoanDraft(), lenderName });
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('create');
  }

  protected openEditDialog(loan: Loan): void {
    this.prepareDialog();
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
    this.prepareDialog();
    this.selectedLoan.set(loan);
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('delete');
  }

  protected openPaymentDialog(loan: Loan): void {
    this.prepareDialog();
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
    this.prepareDialog();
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
    this.prepareDialog();
    this.selectedLoan.set(loan);
    this.selectedPayment.set(payment);
    this.actionError.set('');
    this.modal.set('payment-delete');
  }

  protected openPaymentPhoto(payment: LoanPayment): void {
    this.prepareDialog();
    this.selectedPayment.set(payment);
    this.modal.set('photo');
  }

  protected closeDialog(): void {
    if (this.submitting() || this.modalClosing()) return;
    this.dismissDialog();
  }

  private dismissDialog(): void {
    this.modalClosing.set(true);
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.resetDialog();
      return;
    }
    this.modalCloseTimer = window.setTimeout(() => this.resetDialog(), 180);
  }

  private prepareDialog(): void {
    if (this.modalCloseTimer) {
      window.clearTimeout(this.modalCloseTimer);
      this.modalCloseTimer = 0;
    }
    this.modalClosing.set(false);
  }

  private resetDialog(): void {
    if (this.modalCloseTimer) {
      window.clearTimeout(this.modalCloseTimer);
      this.modalCloseTimer = 0;
    }
    this.modal.set(null);
    this.selectedLoan.set(null);
    this.selectedPayment.set(null);
    this.paymentImage.set(null);
    this.removePaymentImage.set(false);
    this.actionError.set('');
    this.modalClosing.set(false);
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
    if ((mode === 'edit' || mode === 'additional') && !this.selectedLoan()) {
      this.actionError.set('Le dossier sélectionné est introuvable. Actualisez la page.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      this.actionError.set('Indiquez un montant supérieur à zéro.');
      return;
    }
    const lenderName = editingLoan ? draft.lenderName.trim() : selectedAddition?.lenderName ?? draft.lenderName.trim();
    if (!lenderName || !draft.borrowedOn || draft.borrowedOn > this.maxDate) {
      this.actionError.set('Indiquez le prêteur, une date valide et un montant supérieur à zéro.');
      return;
    }
    if (editingLoan && amount < editingLoan.totalPaid) {
      this.actionError.set(
        `Le montant initial ne peut pas être inférieur aux remboursements déjà enregistrés (${this.formatAmount(editingLoan.totalPaid)} TND).`,
      );
      return;
    }

    const request: CreateLoanRequest = {
      lenderName,
      principalAmount: amount,
      borrowedOn: draft.borrowedOn,
      note: draft.note.trim() || null,
    };
    this.submitting.set(true);
    this.actionError.set('');
    try {
      if (editingLoan) {
        await this.api.updateLoan(editingLoan.id, request);
      } else {
        await this.api.createLoan(request);
      }
      this.dismissDialog();
      this.feedback.set(
        editingLoan
          ? 'Le prêt a été modifié.'
          : selectedAddition
            ? `Un nouveau prêt a été ajouté au dossier de ${selectedAddition.lenderName}.`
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
      this.dismissDialog();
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
      this.dismissDialog();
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
      this.dismissDialog();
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

  protected repaymentPercent(totalPaid: number, totalBorrowed: number): number {
    if (totalBorrowed <= 0) return 0;
    return Math.min(100, Math.max(0, Math.round(totalPaid / totalBorrowed * 100)));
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
