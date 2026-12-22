import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AuthService } from '../../auth.service';
import {
  HrmsApi,
  HistoricalSpendingSummary,
  MoneyMovement,
  MoneyMovementRequest,
  PersonalPocketSummary,
  PoolSummary,
  SpendingDifference,
  UserSpending,
} from '../hrms/hrms-api.service';

type ModalType = 'withdraw' | 'income' | 'spending' | 'ancient-spending' | 'ancient-settle' | 'reimburse' | 'edit' | 'delete' | null;
type BureauSection = 'balance' | 'spending';

@Component({
  imports: [],
  selector: 'app-tracking-system',
  styleUrl: './tracking-system.css',
  templateUrl: './tracking-system.html',
})
export class TrackingSystem implements OnInit {
  private readonly api = inject(HrmsApi);
  private readonly auth = inject(AuthService);
  protected readonly maxDate = this.isoDate(new Date());
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly feedback = signal('');
  protected readonly modal = signal<ModalType>(null);
  protected readonly submitting = signal(false);
  protected readonly modalError = signal('');
  protected readonly editTarget = signal<MoneyMovement | null>(null);
  protected readonly deleteTarget = signal<MoneyMovement | null>(null);
  protected readonly amount = signal('');
  protected readonly occurredOn = signal(this.maxDate);
  protected readonly description = signal('');
  protected readonly spendingUser = signal('Sami');
  protected readonly activeSection = signal<BureauSection>('balance');
  protected readonly movements = signal<MoneyMovement[]>([]);
  protected readonly spendingLogs = signal<MoneyMovement[]>([]);
  protected readonly pool = signal<PoolSummary>({ bureauTotal: 0, bankTotal: 0, companyTotal: 0 });
  protected readonly spending = signal<UserSpending[]>([]);
  protected readonly pocketSummary = signal<PersonalPocketSummary | null>(null);
  protected readonly historicalSpending = signal<HistoricalSpendingSummary>({
    samiOutstanding: 0,
    ziedOutstanding: 0,
    difference: 0,
    highestSpender: null,
    closed: false,
    settledAmount: 0,
  });
  protected readonly difference = signal<SpendingDifference>({
    difference: 0,
    highestSpender: null,
    bureauTotal: 0,
  });

  protected readonly sami = computed(() => this.spending().find((item) => item.name === 'Sami'));
  protected readonly zied = computed(() => this.spending().find((item) => item.name === 'Zied'));
  protected readonly samiLogs = computed(() =>
    this.spendingLogs().filter((item) => this.sameAccount(item.createdBy, 'Sami')),
  );
  protected readonly ziedLogs = computed(() =>
    this.spendingLogs().filter((item) => this.sameAccount(item.createdBy, 'Zied')),
  );
  protected readonly bureauIncomeTotal = computed(() =>
    this.movements()
      .filter((item) => item.direction === 'INFLOW')
      .reduce((total, item) => total + item.amount, 0),
  );
  protected readonly bureauOutflowTotal = computed(() =>
    this.movements()
      .filter((item) => item.direction === 'OUTFLOW')
      .reduce((total, item) => total + item.amount, 0),
  );
  protected readonly maximumReimbursement = computed(() => {
    const highestSpender = this.difference().highestSpender;
    const spendingTotal = this.spending().find((item) => item.name === highestSpender)?.spendingTotal ?? 0;
    return Math.max(0, Math.min(this.difference().difference, this.difference().bureauTotal, spendingTotal));
  });

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [pool, spending, difference, movements, logs, pockets, historicalSpending] = await Promise.all([
        this.api.getPoolSummary(),
        this.api.getUserSpendingTotals(),
        this.api.getSpendingDifference(),
        this.api.getMoneyMovements('2000-01-01', this.maxDate),
        this.api.getTrackableMoneyMovements(),
        this.api.getPersonalPocketSummary(),
        this.api.getHistoricalSpendingSummary(),
      ]);
      this.pool.set(pool);
      this.spending.set(spending);
      this.difference.set(difference);
      this.pocketSummary.set(pockets);
      this.historicalSpending.set(historicalSpending);
      this.movements.set(
        movements
          .filter((item) =>
            item.moneyPool === 'BUREAU'
            && (((item.category === 'BUREAU_MONEY_IN'
              || item.category === 'PLATEAU_CARRIER_ADVANCE'
              || item.category === 'PLATEAU_CARRIER_PAYMENT') && item.direction === 'INFLOW')
              || (item.category === 'BUREAU_WITHDRAWAL' && item.direction === 'OUTFLOW')
              || (item.category === 'WORKER_PAYROLL' && item.direction === 'OUTFLOW')
              || (item.category === 'USER_REIMBURSEMENT' && item.direction === 'OUTFLOW')),
          )
          .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),
      );
      this.spendingLogs.set(logs);
    } catch (error: unknown) {
      this.error.set(error instanceof HttpErrorResponse
        ? `Le Bureau n’a pas pu être chargé (erreur ${error.status}).`
        : 'Le Bureau n’a pas pu être chargé.');
    } finally {
      this.loading.set(false);
    }
  }

  protected openModal(type: Exclude<ModalType, null>, user?: string): void {
    this.modal.set(type);
    this.modalError.set('');
    this.editTarget.set(null);
    this.deleteTarget.set(null);
    this.amount.set('');
    this.occurredOn.set(type === 'ancient-spending' ? this.ancientExpenseMaxDate : this.maxDate);
    this.description.set('');
    if (user) this.spendingUser.set(user);
  }

  protected requestDelete(item: MoneyMovement): void {
    if (!this.canDeleteMovement(item)) return;
    this.editTarget.set(null);
    this.deleteTarget.set(item);
    this.modal.set('delete');
    this.modalError.set('');
  }

  protected requestEdit(item: MoneyMovement): void {
    if (!this.canEditMovement(item)) return;
    this.deleteTarget.set(null);
    this.editTarget.set(item);
    this.modal.set('edit');
    this.modalError.set('');
    this.amount.set(String(item.amount));
    this.occurredOn.set(item.occurredOn);
    this.description.set(item.description ?? '');
  }

  protected canManageMovement(item: MoneyMovement): boolean {
    const isBureauIncome = item.moneyPool === 'BUREAU'
      && item.direction === 'INFLOW'
      && item.category === 'BUREAU_MONEY_IN';
    const isBureauWithdrawal = item.moneyPool === 'BUREAU'
      && item.direction === 'OUTFLOW'
      && item.category === 'BUREAU_WITHDRAWAL';
    const isReimbursement = item.moneyPool === 'BUREAU'
      && item.direction === 'OUTFLOW'
      && item.category === 'USER_REIMBURSEMENT';
    const isPersonalSpending = this.spendingLogs().some((log) => log.id === item.id);
    return isBureauIncome || isBureauWithdrawal || isReimbursement || isPersonalSpending;
  }

  protected canEditMovement(item: MoneyMovement): boolean {
    const isPersonalSpending = this.spendingLogs().some((log) => log.id === item.id);
    return this.canManageMovement(item)
      && (!this.isAncientExpense(item) || (this.isAdmin() && !this.historicalSpending().closed))
      && (!isPersonalSpending || this.isAdmin() || this.isCurrentUser(item.createdBy));
  }

  protected canDeleteMovement(item: MoneyMovement): boolean {
    const isPersonalSpending = this.spendingLogs().some((log) => log.id === item.id);
    return this.canManageMovement(item)
      && (!this.isAncientExpense(item) || this.isAdmin())
      && (!isPersonalSpending || this.isAdmin() || this.isCurrentUser(item.createdBy));
  }

  protected isAdmin(): boolean {
    return this.auth.user()?.role === 'ADMIN';
  }

  private isAncientExpense(item: MoneyMovement): boolean {
    return item.category === 'ANCIENNE_DEPENSE';
  }

  protected movementLabel(item: MoneyMovement): string {
    if (item.category === 'USER_REIMBURSEMENT') return 'Remboursement';
    if (item.category === 'WORKER_PAYROLL') return 'Salaire';
    const description = item.description?.trim();
    if (description) return description;

    switch (item.category) {
      case 'ANCIENNE_DEPENSE':
        return 'Dépense passée';
      case 'Spending':
        return 'Dépense';
      case 'BUREAU_MONEY_IN':
        return 'Ajout d’argent';
      case 'BUREAU_WITHDRAWAL':
        return 'Retrait d’argent';
      default:
        return item.direction === 'INFLOW' ? 'Entrée d’argent' : 'Sortie d’argent';
    }
  }

  protected requiresPocketStartDate(): boolean {
    const type = this.modal();
    if (type === 'withdraw' || type === 'spending') return true;
    const target = this.editTarget();
    return type === 'edit'
      && target !== null
      && this.spendingLogs().some((log) => log.id === target.id)
      && target.category !== 'ANCIENNE_DEPENSE';
  }

  protected selectSection(section: BureauSection): void {
    this.activeSection.set(section);
  }

  protected get pocketTrackingStartDate(): string {
    return this.pocketSummary()?.trackingStartedOn ?? this.maxDate;
  }

  protected get ancientExpenseMaxDate(): string {
    const trackingStart = new Date(`${this.pocketTrackingStartDate}T00:00:00.000Z`);
    trackingStart.setUTCDate(trackingStart.getUTCDate() - 1);
    return trackingStart.toISOString().slice(0, 10);
  }

  protected closeModal(): void {
    if (!this.submitting()) {
      this.modal.set(null);
      this.editTarget.set(null);
      this.deleteTarget.set(null);
    }
  }

  protected updateAmount(event: Event): void {
    this.amount.set((event.target as HTMLInputElement).value);
  }

  protected updateDate(event: Event): void {
    this.occurredOn.set((event.target as HTMLInputElement).value);
  }

  protected updateDescription(event: Event): void {
    this.description.set((event.target as HTMLInputElement).value);
  }

  protected async confirmModal(): Promise<void> {
    if (this.submitting()) return;
    const amount = Number(this.amount());
    const type = this.modal();
    if (type === 'ancient-settle') {
      await this.settleAncientSpending();
      return;
    }
    if (type === 'delete') {
      await this.confirmDelete();
      return;
    }
    if (type === 'edit') {
      await this.confirmEdit();
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      this.modalError.set('Entrez un montant supérieur à zéro.');
      return;
    }
    if (type === 'withdraw' && amount > this.pool().bureauTotal) {
      this.modalError.set('Le retrait dépasse le solde du Bureau.');
      return;
    }
    if ((type === 'withdraw' || type === 'spending')
      && this.occurredOn() < this.pocketTrackingStartDate) {
      this.modalError.set('Choisissez une date à partir du début du suivi des soldes personnels.');
      return;
    }
    if (type === 'ancient-spending'
      && (!this.occurredOn() || this.occurredOn() >= this.pocketTrackingStartDate)) {
      this.modalError.set('La date doit précéder le début du suivi des soldes personnels.');
      return;
    }
    if (type === 'reimburse'
      && (amount > this.difference().bureauTotal
        || amount > (this.spending().find((item) => item.name === this.difference().highestSpender)?.spendingTotal ?? 0))) {
      this.modalError.set('Le montant dépasse la somme à rembourser ou le solde du Bureau.');
      return;
    }
    this.submitting.set(true);
    this.modalError.set('');
    try {
      if (type === 'withdraw') {
        await this.api.withdrawPool('BUREAU', {
          amount,
          occurredOn: this.occurredOn(),
          description: this.description().trim() || 'Retrait d’argent du Bureau',
        });
      } else if (type === 'income') {
        await this.api.addPoolEntry('BUREAU', {
          amount,
          occurredOn: this.occurredOn(),
          description: this.description().trim() || null,
        });
      } else if (type === 'ancient-spending') {
        await this.api.createAncientExpense({
          memberName: this.spendingUser(),
          amount,
          occurredOn: this.occurredOn(),
          description: this.description().trim(),
        });
      } else if (type === 'spending') {
        const request: MoneyMovementRequest = {
          direction: 'OUTFLOW',
          category: 'Spending',
          amount,
          occurredOn: this.occurredOn(),
          description: this.description().trim(),
        };
        await this.api.createMoneyMovement(request);
      } else if (type === 'reimburse') {
        await this.api.reimburseMyOutstandingExpenses(amount);
      }
      this.modal.set(null);
      this.feedback.set(
        type === 'ancient-spending'
          ? 'Dépense passée ajoutée.'
          : type === 'spending' ? 'Dépense ajoutée.' : 'Mouvement enregistré.',
      );
      await this.load();
    } catch (error: unknown) {
      this.modalError.set(error instanceof HttpErrorResponse
        ? `L’opération a échoué (erreur ${error.status}).`
        : 'L’opération a échoué.');
    } finally {
      this.submitting.set(false);
    }
  }

  private async settleAncientSpending(): Promise<void> {
    this.submitting.set(true);
    this.modalError.set('');
    try {
      const summary = await this.api.settleHistoricalSpendingDifference();
      this.historicalSpending.set(summary);
      this.modal.set(null);
      this.feedback.set('Différence des anciennes dépenses réglée.');
      await this.load();
    } catch (error: unknown) {
      this.modalError.set(error instanceof HttpErrorResponse
        ? `Le règlement a échoué (erreur ${error.status}).`
        : 'Le règlement a échoué.');
    } finally {
      this.submitting.set(false);
    }
  }

  private async confirmEdit(): Promise<void> {
    const target = this.editTarget();
    const amount = Number(this.amount());
    if (!target || !Number.isFinite(amount) || amount <= 0) {
      this.modalError.set('Entrez un montant valide.');
      return;
    }
    if (this.requiresPocketStartDate() && this.occurredOn() < this.pocketTrackingStartDate) {
      this.modalError.set('Choisissez une date à partir du début du suivi des soldes personnels.');
      return;
    }
    this.submitting.set(true);
    this.modalError.set('');
    try {
      const request: MoneyMovementRequest = {
        direction: target.direction,
        category: target.category,
        amount,
        occurredOn: this.occurredOn(),
        description: target.category === 'USER_REIMBURSEMENT'
          ? target.description ?? ''
          : this.description().trim(),
      };
      await this.api.updateMoneyMovement(target.id, request);
      this.modal.set(null);
      this.editTarget.set(null);
      this.feedback.set('Mouvement modifié.');
      await this.load();
    } catch (error: unknown) {
      this.modalError.set(error instanceof HttpErrorResponse
        ? `La modification a échoué (erreur ${error.status}).`
        : 'La modification a échoué.');
    } finally {
      this.submitting.set(false);
    }
  }

  private async confirmDelete(): Promise<void> {
    const target = this.deleteTarget();
    if (!target) {
      this.modalError.set('Aucun mouvement sélectionné.');
      return;
    }
    this.submitting.set(true);
    this.modalError.set('');
    try {
      await this.api.deleteMoneyMovement(target.id);
      this.modal.set(null);
      this.deleteTarget.set(null);
      this.feedback.set('Mouvement supprimé.');
      await this.load();
    } catch (error: unknown) {
      this.modalError.set(error instanceof HttpErrorResponse
        ? `La suppression a échoué (erreur ${error.status}).`
        : 'La suppression a échoué.');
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

  protected isHighest(name: string): boolean {
    const highestSpender = this.difference().highestSpender;
    return highestSpender !== null && this.sameAccount(name, highestSpender);
  }

  protected isCurrentUser(name: string): boolean {
    return this.sameAccount(this.auth.user()?.displayName ?? '', name);
  }

  private sameAccount(first: string, second: string): boolean {
    const a = first.trim().toLowerCase();
    const b = second.trim().toLowerCase();
    return a === b || a.startsWith(b) || b.startsWith(a);
  }

  private isoDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
