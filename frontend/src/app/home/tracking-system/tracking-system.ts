import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../auth.service';
import {
  HrmsApi,
  MoneyMovement,
  MoneyMovementRequest,
  MoneyReimbursementEvent,
} from '../hrms/hrms-api.service';

interface BuyDraft {
  category: string;
  amount: string;
  occurredOn: string;
  description: string;
}

interface MemberSpending {
  name: string;
  spent: number;
  outstanding: number;
}

interface SpendingSettlement {
  debtor: string;
  creditor: string;
  amount: number;
}

type ExpenseFilter = 'member' | 'category' | 'from' | 'to';

const TRACKED_MEMBERS = ['Sami', 'Zied'];

@Component({
  imports: [],
  selector: 'app-tracking-system',
  styleUrl: './tracking-system.css',
  templateUrl: './tracking-system.html',
})
export class TrackingSystem implements OnInit {
  private readonly api = inject(HrmsApi);
  private readonly auth = inject(AuthService);
  private loadSequence = 0;

  protected readonly maxDate = this.toIsoDate(new Date());
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly movements = signal<MoneyMovement[]>([]);
  protected readonly reimbursements = signal<MoneyReimbursementEvent[]>([]);
  protected readonly formOpen = signal(false);
  protected readonly submitting = signal(false);
  protected readonly formError = signal('');
  protected readonly feedback = signal('');
  protected readonly deleteError = signal('');
  protected readonly deletingExpenseId = signal<number | null>(null);
  protected readonly draft = signal<BuyDraft>(this.createDraft());
  protected readonly selectedMember = signal('ALL');
  protected readonly selectedCategory = signal('ALL');
  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly filterError = signal('');
  protected readonly settlementConfirmationOpen = signal(false);
  protected readonly settlementAmount = signal('');
  protected readonly settling = signal(false);
  protected readonly settlementError = signal('');
  protected readonly categories = computed(() =>
    [...new Set(this.movements().map((movement) => movement.category.trim()).filter(Boolean))].sort(
      (first, second) => first.localeCompare(second, 'fr'),
    ),
  );
  protected readonly filteredExpenses = computed(() => {
    const from = this.dateFrom();
    const to = this.dateTo();
    if (from && to && from > to) return [];

    return this.movements().filter(
      (movement) =>
        (this.selectedMember() === 'ALL' ||
          this.sameAccount(movement.createdBy, this.selectedMember())) &&
        (this.selectedCategory() === 'ALL' || movement.category === this.selectedCategory()) &&
        (!from || movement.occurredOn >= from) &&
        (!to || movement.occurredOn <= to),
    );
  });
  protected readonly memberSummaries = computed<MemberSpending[]>(() =>
    TRACKED_MEMBERS.map((name) => {
      const expenses = this.movements().filter((movement) =>
        this.sameAccount(movement.createdBy, name),
      );
      const grossSpent = expenses.reduce((total, movement) => total + movement.amount, 0);
      const reimbursed = this.reimbursements()
        .filter((event) => this.sameAccount(event.memberName, name))
        .reduce((total, event) => total + event.amount, 0);
      return {
        name,
        spent: this.roundMoney(grossSpent),
        outstanding: Math.max(0, this.roundMoney(grossSpent - reimbursed)),
      };
    }),
  );
  protected readonly settlement = computed<SpendingSettlement | null>(() => {
    const [sami, zied] = this.memberSummaries();
    const difference = this.roundMoney(Math.abs(sami.outstanding - zied.outstanding));
    if (difference === 0) return null;
    return sami.outstanding > zied.outstanding
      ? { debtor: zied.name, creditor: sami.name, amount: difference }
      : { debtor: sami.name, creditor: zied.name, amount: difference };
  });

  protected readonly canSettle = computed(() => {
    const balance = this.settlement();
    return Boolean(balance && this.isCurrentUser(balance.creditor));
  });

  protected isHighestSpender(name: string): boolean {
    const balance = this.settlement();
    return Boolean(balance && this.sameAccount(balance.creditor, name));
  }

  ngOnInit(): void {
    void this.loadSpendingData();
  }

  protected async loadSpendingData(): Promise<void> {
    const sequence = ++this.loadSequence;
    this.loading.set(true);
    this.loadError.set('');

    try {
      const [movements, reimbursements] = await Promise.all([
        this.api.getTrackableMoneyMovements(),
        this.api.getMoneyReimbursements(),
      ]);
      if (sequence !== this.loadSequence) return;
      this.movements.set(
        movements
          .filter((movement) => movement.direction === 'OUTFLOW')
          .sort(
            (left, right) =>
              right.occurredOn.localeCompare(left.occurredOn) || right.id - left.id,
          ),
      );
      this.reimbursements.set(reimbursements);
    } catch (error: unknown) {
      if (sequence === this.loadSequence) {
        this.loadError.set(this.getLoadErrorMessage(error));
      }
    } finally {
      if (sequence === this.loadSequence) this.loading.set(false);
    }
  }

  protected openBuyForm(): void {
    this.draft.set(this.createDraft());
    this.formError.set('');
    this.feedback.set('');
    this.formOpen.set(true);
  }

  protected closeBuyForm(): void {
    this.formOpen.set(false);
    this.formError.set('');
  }

  protected updateDraft(field: keyof BuyDraft, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.draft.update((draft) => ({ ...draft, [field]: value }));
  }

  protected async saveBuy(event: Event): Promise<void> {
    event.preventDefault();
    if (this.submitting()) return;

    const draft = this.draft();
    const amount = Number(draft.amount);
    if (
      !draft.category.trim() ||
      !draft.occurredOn ||
      draft.occurredOn > this.maxDate ||
      !draft.description.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      this.formError.set(
        'Saisissez une catégorie, une description, une date valide et un montant supérieur à zéro.',
      );
      return;
    }

    const request: MoneyMovementRequest = {
      direction: 'OUTFLOW',
      category: draft.category.trim(),
      amount,
      occurredOn: draft.occurredOn,
      description: draft.description.trim(),
    };

    this.submitting.set(true);
    this.formError.set('');
    this.feedback.set('');
    try {
      await this.api.createMoneyMovement(request);
      this.formOpen.set(false);
      this.feedback.set('Dépense enregistrée pour le compte connecté.');
      await this.loadSpendingData();
    } catch (error: unknown) {
      this.formError.set(this.getSaveErrorMessage(error));
    } finally {
      this.submitting.set(false);
    }
  }

  protected canDeleteExpense(expense: MoneyMovement): boolean {
    return this.isCurrentUser(expense.createdBy);
  }

  protected async deleteExpense(expense: MoneyMovement): Promise<void> {
    if (!this.canDeleteExpense(expense) || this.deletingExpenseId() !== null) return;
    if (!window.confirm(`Supprimer la dépense « ${expense.description || expense.category} » ?`)) {
      return;
    }

    this.deletingExpenseId.set(expense.id);
    this.deleteError.set('');
    this.feedback.set('');
    try {
      await this.api.deleteMoneyMovement(expense.id);
      this.feedback.set('Dépense supprimée.');
      await this.loadSpendingData();
    } catch (error: unknown) {
      this.deleteError.set(this.getDeleteErrorMessage(error));
    } finally {
      this.deletingExpenseId.set(null);
    }
  }

  protected isCurrentUser(name: string): boolean {
    return this.sameAccount(this.auth.user()?.displayName ?? '', name);
  }

  protected openSettlementConfirmation(): void {
    if (!this.canSettle()) return;
    this.settlementError.set('');
    const balance = this.settlement();
    if (!balance) return;
    this.settlementAmount.set(String(balance.amount));
    this.settlementConfirmationOpen.set(true);
  }

  protected closeSettlementConfirmation(): void {
    if (this.settling()) return;
    this.settlementConfirmationOpen.set(false);
    this.settlementError.set('');
  }

  protected async confirmSettlement(): Promise<void> {
    const balance = this.settlement();
    const amount = Number(this.settlementAmount());
    if (
      !balance ||
      !this.canSettle() ||
      this.settling() ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > balance.amount
    ) {
      this.settlementError.set(
        `Saisissez un montant supérieur à zéro et inférieur ou égal à ${this.formatAmount(balance?.amount ?? 0)}.`,
      );
      return;
    }

    this.settling.set(true);
    this.settlementError.set('');
    try {
      await this.api.reimburseMyOutstandingExpenses(amount);
      this.settlementConfirmationOpen.set(false);
      this.feedback.set(
        `STE DIMASSI a payé ${this.formatAmount(amount)} à ${balance.creditor}.`,
      );
      await this.loadSpendingData();
    } catch (error: unknown) {
      this.settlementError.set(this.getSettlementErrorMessage(error));
    } finally {
      this.settling.set(false);
    }
  }

  protected updateFilter(field: ExpenseFilter, event: Event): void {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    if (field === 'member') this.selectedMember.set(value);
    if (field === 'category') this.selectedCategory.set(value);
    if (field === 'from') this.dateFrom.set(value);
    if (field === 'to') this.dateTo.set(value);

    const from = field === 'from' ? value : this.dateFrom();
    const to = field === 'to' ? value : this.dateTo();
    this.filterError.set(from && to && from > to ? 'La date de début doit précéder la date de fin.' : '');
  }

  protected resetFilters(): void {
    this.selectedMember.set('ALL');
    this.selectedCategory.set('ALL');
    this.dateFrom.set('');
    this.dateTo.set('');
    this.filterError.set('');
  }

  protected updateSettlementAmount(event: Event): void {
    this.settlementAmount.set((event.target as HTMLInputElement).value);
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

  private roundMoney(amount: number): number {
    return Math.round((amount + Number.EPSILON) * 1000) / 1000;
  }

  private createDraft(): BuyDraft {
    return {
      category: 'Garage',
      amount: '',
      occurredOn: this.maxDate,
      description: '',
    };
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

  private toIsoDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
  }

  private getLoadErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Votre session a expiré. Reconnectez-vous pour consulter les dépenses.';
      }
      return `Les dépenses n’ont pas pu être chargées (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché le chargement des dépenses.';
  }

  private getSaveErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.';
      }
      if (error.status === 400) {
        return 'Vérifiez la catégorie, le montant et la date, puis réessayez.';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Votre session a expiré. Reconnectez-vous pour enregistrer cette dépense.';
      }
      return `La dépense n’a pas pu être enregistrée (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché l’enregistrement de cette dépense.';
  }

  private getDeleteErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.';
      }

      if (error.status === 401 || error.status === 403) {
        return 'Vous ne pouvez supprimer que les dépenses de votre compte.';
      }
      if (error.status === 409) {
        return 'Cette dépense ne peut pas être supprimée.';
      }
      return `La dépense n’a pas pu être supprimée (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché la suppression de cette dépense.';
  }

  private getSettlementErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Votre session a expiré. Reconnectez-vous pour confirmer le règlement.';
      }
      if (error.status === 409) {
        return 'Le règlement ne peut pas être enregistré dans l’état actuel des dépenses.';
      }
      return `Le règlement n’a pas pu être enregistré (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché l’enregistrement du règlement.';
  }

}
