import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../auth.service';
import {
  HrmsApi,
  MoneyMovement,
  MoneyMovementRequest,
  MoneyReimbursementEvent,
  MoneyReimbursementResult,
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
  reimbursed: number;
  outstanding: number;
  reimbursementHistory: MoneyReimbursementEvent[];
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
  protected readonly formOpen = signal(false);
  protected readonly submitting = signal(false);
  protected readonly formError = signal('');
  protected readonly feedback = signal('');
  protected readonly deleteError = signal('');
  protected readonly deletingExpenseId = signal<number | null>(null);
  protected readonly reimbursementError = signal('');
  protected readonly reimbursingMember = signal<string | null>(null);
  protected readonly reimbursementAmount = signal<string | null>(null);
  protected readonly draft = signal<BuyDraft>(this.createDraft());
  protected readonly reimbursements = signal<MoneyReimbursementEvent[]>([]);
  protected readonly selectedMember = signal('ALL');
  protected readonly selectedCategory = signal('ALL');
  protected readonly dateFrom = signal('');
  protected readonly dateTo = signal('');
  protected readonly filterError = signal('');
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
      const history = this.reimbursements().filter((event) =>
        this.sameAccount(event.memberName, name),
      );
      const spent = this.roundMoney(
        expenses.reduce((total, movement) => total + movement.amount, 0),
      );
      const reimbursed = this.roundMoney(
        history.reduce((total, event) => total + event.amount, 0),
      );
      const outstanding = this.roundMoney(Math.max(0, spent - reimbursed));
      return {
        name,
        spent,
        reimbursed,
        outstanding,
        reimbursementHistory: history,
      };
    }),
  );
  protected readonly totalOutstanding = computed(() =>
    this.roundMoney(this.memberSummaries().reduce((total, member) => total + member.outstanding, 0)),
  );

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
    return this.isCurrentUser(expense.createdBy) && expense.reimbursedOn === null;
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

  protected updateReimbursementAmount(event: Event): void {
    this.reimbursementAmount.set((event.target as HTMLInputElement).value);
  }

  protected isValidReimbursementAmount(member: MemberSpending): boolean {
    if (!this.isCurrentUser(member.name) || member.outstanding <= 0) return false;
    const raw = this.reimbursementAmount() ?? String(member.outstanding);
    const decimalPlaces = raw.split('.')[1]?.length ?? 0;
    const amount = Number(raw);
    return (
      raw.trim() !== '' &&
      decimalPlaces <= 3 &&
      Number.isFinite(amount) &&
      amount > 0 &&
      amount <= member.outstanding
    );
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

  protected async confirmReimbursement(member: MemberSpending): Promise<void> {
    if (
      !this.isValidReimbursementAmount(member) ||
      this.reimbursingMember() !== null
    ) {
      return;
    }

    const amount = Number(this.reimbursementAmount() ?? String(member.outstanding));
    this.reimbursingMember.set(member.name);
    this.reimbursementError.set('');
    this.feedback.set('');
    try {
      const result: MoneyReimbursementResult =
        await this.api.reimburseMyOutstandingExpenses(amount);
      if (!this.sameAccount(result.memberName, member.name)) {
        this.reimbursementError.set(
          'Le compte connecté ne correspond pas au membre à rembourser.',
        );
        await this.loadSpendingData();
        return;
      }

      this.reimbursements.update((events) => [result, ...events]);
      this.reimbursementAmount.set(
        result.remainingAmount > 0 ? String(result.remainingAmount) : null,
      );
      this.feedback.set(
        `${member.name} a confirmé avoir reçu ${this.formatAmount(result.amount)}. ` +
          `Reste à rembourser : ${this.formatAmount(result.remainingAmount)}.`,
      );
    } catch (error: unknown) {
      this.reimbursementError.set(this.getReimbursementErrorMessage(error));
    } finally {
      this.reimbursingMember.set(null);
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

  private roundMoney(amount: number): number {
    return Math.round((amount + Number.EPSILON) * 1000) / 1000;
  }

  private createDraft(): BuyDraft {
    return {
      category: 'Autres achats',
      amount: '',
      occurredOn: this.maxDate,
      description: '',
    };
  }

  private sameAccount(first: string, second: string): boolean {
    return first.trim().toLocaleLowerCase() === second.trim().toLocaleLowerCase();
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
        return 'Cette dépense ne peut plus être supprimée après un remboursement.';
      }
      return `La dépense n’a pas pu être supprimée (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché la suppression de cette dépense.';
  }

  private getReimbursementErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) {
        return 'Impossible de joindre le serveur. Vérifiez votre connexion et réessayez.';
      }
      if (error.status === 401 || error.status === 403) {
        return 'Reconnectez-vous au compte de la personne concernée pour confirmer le remboursement.';
      }
      if (error.status === 400) {
        return 'Le montant doit être positif et ne peut pas dépasser le solde restant.';
      }
      if (error.status === 409) {
        return 'Aucun montant n’est actuellement en attente pour ce compte. Actualisez les données.';
      }
      return `Le remboursement n’a pas pu être confirmé (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché la confirmation du remboursement.';
  }
}
