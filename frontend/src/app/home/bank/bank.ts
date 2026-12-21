import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { HrmsApi, MoneyMovement, MonthlyIncome, PoolSummary } from '../hrms/hrms-api.service';

@Component({
  imports: [],
  selector: 'app-bank',
  styleUrl: './bank.css',
  templateUrl: './bank.html',
})
export class Bank implements OnInit {
  private readonly api = inject(HrmsApi);
  protected readonly maxDate = this.isoDate(new Date());
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly feedback = signal('');
  protected readonly modal = signal<'income' | 'withdraw' | null>(null);
  protected readonly submitting = signal(false);
  protected readonly modalError = signal('');
  protected readonly amount = signal('');
  protected readonly occurredOn = signal(this.maxDate);
  protected readonly chequeNote = signal('');
  protected readonly pool = signal<PoolSummary>({ bureauTotal: 0, bankTotal: 0, companyTotal: 0 });
  protected readonly movements = signal<MoneyMovement[]>([]);
  protected readonly monthly = signal<MonthlyIncome[]>([]);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const [pool, movements, monthly] = await Promise.all([
        this.api.getPoolSummary(),
        this.api.getMoneyMovements('2000-01-01', this.maxDate),
        this.api.getMonthlyIncome(new Date().getFullYear()),
      ]);
      this.pool.set(pool);
      this.movements.set(
        movements
          .filter((item) =>
            item.moneyPool === 'BANK'
            && (((item.category === 'BANK_CHEQUE'
              || item.category === 'PLATEAU_CARRIER_PAYMENT') && item.direction === 'INFLOW')
              || (item.category === 'BANK_WITHDRAWAL' && item.direction === 'OUTFLOW')),
          )
          .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn)),
      );
      this.monthly.set(monthly);
    } catch (error: unknown) {
      this.error.set(error instanceof HttpErrorResponse
        ? `La Banque n’a pas pu être chargée (erreur ${error.status}).`
        : 'La Banque n’a pas pu être chargée.');
    } finally {
      this.loading.set(false);
    }
  }

  protected openModal(type: 'income' | 'withdraw'): void {
    this.modal.set(type);
    this.amount.set('');
    this.occurredOn.set(this.maxDate);
    this.chequeNote.set('');
    this.modalError.set('');
  }

  protected closeModal(): void {
    if (!this.submitting()) this.modal.set(null);
  }

  protected updateAmount(event: Event): void {
    this.amount.set((event.target as HTMLInputElement).value);
  }

  protected updateDate(event: Event): void {
    this.occurredOn.set((event.target as HTMLInputElement).value);
  }

  protected updateChequeNote(event: Event): void {
    this.chequeNote.set((event.target as HTMLInputElement).value);
  }

  protected async confirmModal(): Promise<void> {
    const amount = Number(this.amount());
    if (!Number.isFinite(amount) || amount <= 0) {
      this.modalError.set('Entrez un montant supérieur à zéro.');
      return;
    }
    if (this.modal() === 'withdraw' && amount > this.pool().bankTotal) {
      this.modalError.set('Le retrait dépasse le solde de la Banque.');
      return;
    }
    this.submitting.set(true);
    this.modalError.set('');
    try {
      if (this.modal() === 'income') {
        await this.api.addPoolEntry('BANK', {
          amount,
          occurredOn: this.occurredOn(),
          description: this.chequeNote().trim() || null,
        });
      } else {
        await this.api.withdrawPool('BANK', {
          amount,
          occurredOn: this.occurredOn(),
          description: 'Retrait d’argent de la Banque',
        });
      }
      this.modal.set(null);
      this.feedback.set('Mouvement enregistré.');
      await this.load();
    } catch (error: unknown) {
      this.modalError.set(error instanceof HttpErrorResponse
        ? `L’opération a échoué (erreur ${error.status}).`
        : 'L’opération a échoué.');
    } finally {
      this.submitting.set(false);
    }
  }

  protected maxMonthlyValue(): number {
    return Math.max(1, ...this.monthly().map((item) => item.totalIncome));
  }

  protected barHeight(value: number): number {
    return Math.max(4, (value / this.maxMonthlyValue()) * 180);
  }

  protected monthLabel(month: string): string {
    const date = new Date(`${month}-01T12:00:00`);
    return new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(date);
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

  private isoDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
