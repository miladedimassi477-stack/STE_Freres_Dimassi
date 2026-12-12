import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HrmsApi, MoneyMovement, MoneyMovementRequest } from '../hrms/hrms-api.service';

interface BuyDraft {
  category: string;
  amount: string;
  occurredOn: string;
  description: string;
}

interface SpendingBreakdown {
  name: string;
  amount: number;
  count: number;
  width: number;
}

@Component({
  imports: [],
  selector: 'app-tracking-system',
  styleUrl: './tracking-system.css',
  templateUrl: './tracking-system.html',
})
export class TrackingSystem implements OnInit {
  private readonly api = inject(HrmsApi);
  private loadSequence = 0;

  protected readonly selectedMonth = signal(this.monthKey(new Date()));
  protected readonly maxMonth = this.monthKey(new Date());
  protected readonly maxDate = this.toIsoDate(new Date());
  protected readonly selectedMonthStart = computed(() => `${this.selectedMonth()}-01`);
  protected readonly selectedMonthEnd = computed(() => this.monthBounds(this.selectedMonth()).end);
  protected readonly selectedMonthDateLimit = computed(() =>
    this.selectedMonth() === this.maxMonth ? this.maxDate : this.selectedMonthEnd(),
  );
  protected readonly monthLabel = computed(() => this.formatMonth(this.selectedMonth()));
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly movements = signal<MoneyMovement[]>([]);
  protected readonly formOpen = signal(false);
  protected readonly submitting = signal(false);
  protected readonly formError = signal('');
  protected readonly feedback = signal('');
  protected readonly draft = signal<BuyDraft>(this.createDraft());
  protected readonly expenses = computed(() => this.movements());
  protected readonly totalSpent = computed(() =>
    this.expenses().reduce((total, movement) => total + movement.amount, 0),
  );
  protected readonly averagePerBuy = computed(() =>
    this.expenses().length ? this.totalSpent() / this.expenses().length : 0,
  );
  protected readonly contributorCount = computed(
    () =>
      new Set(this.expenses().map((movement) => movement.createdBy || 'Utilisateur inconnu')).size,
  );
  protected readonly memberBreakdown = computed(() =>
    this.buildBreakdown((movement) => movement.createdBy || 'Utilisateur inconnu'),
  );
  protected readonly categoryBreakdown = computed(() =>
    this.buildBreakdown((movement) => movement.category),
  );

  ngOnInit(): void {
    void this.loadMonth();
  }

  protected async loadMonth(): Promise<void> {
    const sequence = ++this.loadSequence;
    const { start, end } = this.monthBounds(this.selectedMonth());
    this.loading.set(true);
    this.loadError.set('');

    try {
      const movements = await this.api.getMoneyMovements(start, end);
      if (sequence !== this.loadSequence) return;
      this.movements.set(
        movements
          .filter(
            (movement) =>
              movement.direction === 'OUTFLOW' &&
              movement.category !== 'WORKER_ADVANCE' &&
              movement.category !== 'WORKER_PAYROLL',
          )
          .sort(
            (left, right) =>
              right.occurredOn.localeCompare(left.occurredOn) || right.id - left.id,
          ),
      );
    } catch (error: unknown) {
      if (sequence === this.loadSequence) {
        this.loadError.set(this.getLoadErrorMessage(error));
      }
    } finally {
      if (sequence === this.loadSequence) this.loading.set(false);
    }
  }

  protected changeMonth(event: Event): void {
    const month = (event.target as HTMLInputElement).value;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > this.maxMonth) {
      this.loadError.set('Choisissez un mois valide qui n’est pas dans le futur.');
      return;
    }

    this.selectedMonth.set(month);
    this.formOpen.set(false);
    this.formError.set('');
    void this.loadMonth();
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

  protected updateDraft(
    field: keyof BuyDraft,
    event: Event,
  ): void {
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
      draft.occurredOn < this.selectedMonthStart() ||
      draft.occurredOn > this.selectedMonthDateLimit() ||
      !draft.description.trim() ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      this.formError.set(
        'Saisissez un article, un montant supérieur à zéro et une date du mois sélectionné.',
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
      this.feedback.set('Achat enregistré.');
      await this.loadMonth();
    } catch (error: unknown) {
      this.formError.set(this.getSaveErrorMessage(error));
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
    }).format(new Date(`${date}T12:00:00`));
  }

  private buildBreakdown(keyFor: (movement: MoneyMovement) => string): SpendingBreakdown[] {
    const totals = new Map<string, { amount: number; count: number }>();
    for (const movement of this.expenses()) {
      const name = keyFor(movement);
      const total = totals.get(name) ?? { amount: 0, count: 0 };
      total.amount += movement.amount;
      total.count += 1;
      totals.set(name, total);
    }

    const maxAmount = Math.max(0, ...[...totals.values()].map((total) => total.amount));
    return [...totals.entries()]
      .map(([name, total]) => ({
        name,
        ...total,
        width: maxAmount ? (total.amount / maxAmount) * 100 : 0,
      }))
      .sort((left, right) => right.amount - left.amount);
  }

  private createDraft(): BuyDraft {
    const today = this.toIsoDate(new Date());
    const occurredOn =
      this.selectedMonth() === this.maxMonth ? today : this.selectedMonthStart();
    return {
      category: 'Autres achats',
      amount: '',
      occurredOn,
      description: '',
    };
  }

  private monthBounds(month: string): { start: string; end: string } {
    const [year, monthNumber] = month.split('-').map(Number);
    return {
      start: `${month}-01`,
      end: this.toIsoDate(new Date(year, monthNumber, 0, 12)),
    };
  }

  private monthKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  private toIsoDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate(),
    ).padStart(2, '0')}`;
  }

  private formatMonth(month: string): string {
    return new Intl.DateTimeFormat('fr-FR', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(`${month}-01T12:00:00`));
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
        return 'Votre session a expiré. Reconnectez-vous pour enregistrer cet achat.';
      }
      return `L’achat n’a pas pu être enregistré (HTTP ${error.status}).`;
    }
    return 'Une erreur inattendue a empêché l’enregistrement de cet achat.';
  }
}
