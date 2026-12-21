import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import {
  CreateLoanRequest,
  Loan,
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
export class Loans implements OnInit {
  private readonly api = inject(LoansApi);

  protected readonly maxDate = this.toIsoDate(new Date());
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly actionError = signal('');
  protected readonly feedback = signal('');
  protected readonly submitting = signal(false);
  protected readonly modal = signal<'create' | 'edit' | 'payment' | 'delete' | null>(null);
  protected readonly loans = signal<Loan[]>([]);
  protected readonly summary = signal<LoanSummary>({
    totalBorrowed: 0,
    totalPaid: 0,
    outstandingAmount: 0,
    loanCount: 0,
    activeLoanCount: 0,
  });
  protected readonly selectedLoan = signal<Loan | null>(null);
  protected readonly loanDraft = signal<LoanDraft>(this.newLoanDraft());
  protected readonly paymentDraft = signal<PaymentDraft>(this.newPaymentDraft());

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set('');
    try {
      const [loans, summary] = await Promise.all([this.api.getLoans(), this.api.getSummary()]);
      this.loans.set(loans);
      this.summary.set(summary);
    } catch (error: unknown) {
      this.loadError.set(error instanceof HttpErrorResponse
        ? `Les prêts n’ont pas pu être chargés (HTTP ${error.status}).`
        : 'Une erreur inattendue a empêché le chargement des prêts.');
    } finally {
      this.loading.set(false);
    }
  }

  protected openCreateDialog(): void {
    this.selectedLoan.set(null);
    this.loanDraft.set(this.newLoanDraft());
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('create');
  }

  protected openEditDialog(loan: Loan): void {
    if (loan.paidOff) return;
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
    if (!loan.paidOff) return;
    this.selectedLoan.set(loan);
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('delete');
  }

  protected openPaymentDialog(loan: Loan): void {
    this.selectedLoan.set(loan);
    this.paymentDraft.set(this.newPaymentDraft());
    this.actionError.set('');
    this.feedback.set('');
    this.modal.set('payment');
  }

  protected closeDialog(): void {
    if (this.submitting()) return;
    this.modal.set(null);
    this.selectedLoan.set(null);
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

  protected async saveLoan(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting()) return;
    const draft = this.loanDraft();
    const principalAmount = Number(draft.principalAmount);
    const editingLoan = this.modal() === 'edit' ? this.selectedLoan() : null;
    if (this.modal() === 'edit' && (!editingLoan || editingLoan.paidOff)) {
      this.actionError.set('Seuls les prêts en cours peuvent être modifiés.');
      return;
    }
    const maximumBorrowedOn = editingLoan ? this.latestBorrowedOn(editingLoan) : this.maxDate;
    if (
      !draft.lenderName.trim() ||
      !draft.borrowedOn ||
      draft.borrowedOn > maximumBorrowedOn ||
      !Number.isFinite(principalAmount) ||
      principalAmount <= 0
    ) {
      this.actionError.set('Indiquez le prêteur, une date valide et un montant supérieur à zéro.');
      return;
    }
    if (editingLoan && principalAmount < editingLoan.totalPaid) {
      this.actionError.set(
        `Le montant initial ne peut pas être inférieur aux remboursements déjà enregistrés (${this.formatAmount(editingLoan.totalPaid)} TND).`,
      );
      return;
    }

    const request: CreateLoanRequest = {
      lenderName: draft.lenderName.trim(),
      principalAmount,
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
      this.modal.set(null);
      this.selectedLoan.set(null);
      this.feedback.set(editingLoan ? 'Le prêt a été modifié.' : 'Le prêt a été enregistré.');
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
    if (!loan || !loan.paidOff) {
      this.actionError.set('Seuls les prêts entièrement remboursés peuvent être supprimés.');
      return;
    }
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
        'Seuls les prêts entièrement remboursés peuvent être supprimés. Actualisez la page.',
      ));
    } finally {
      this.submitting.set(false);
    }
  }

  protected async savePayment(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting()) return;
    const loan = this.selectedLoan();
    const draft = this.paymentDraft();
    const amount = Number(draft.amount);
    if (
      !loan ||
      !draft.paidOn ||
      draft.paidOn > this.maxDate ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      this.actionError.set('Saisissez une date valide et un montant supérieur à zéro.');
      return;
    }
    if (amount > loan.outstandingAmount) {
      this.actionError.set(
        `Le paiement ne peut pas dépasser le solde restant de ${this.formatAmount(loan.outstandingAmount)} TND.`,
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
    try {
      await this.api.recordPayment(loan.id, request);
      this.modal.set(null);
      this.feedback.set(`Remboursement enregistré pour ${loan.lenderName}.`);
      await this.load();
    } catch (error: unknown) {
      this.actionError.set(this.getActionError(error, 'Le remboursement n’a pas pu être enregistré.'));
    } finally {
      this.submitting.set(false);
    }
  }

  protected formatAmount(amount: number): string {
    return new Intl.NumberFormat('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 3,
    }).format(amount);
  }

  protected formatDate(date: string): string {
    return new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${date}T12:00:00`));
  }

  protected latestBorrowedOn(loan: Loan): string {
    return loan.payments.reduce(
      (earliest, payment) => payment.paidOn < earliest ? payment.paidOn : earliest,
      this.maxDate,
    );
  }

  protected loanDateMax(): string {
    const loan = this.selectedLoan();
    return this.modal() === 'edit' && loan ? this.latestBorrowedOn(loan) : this.maxDate;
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
