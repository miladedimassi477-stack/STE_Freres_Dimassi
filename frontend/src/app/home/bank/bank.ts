import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import {
  BankPaymentMethod,
  HrmsApi,
  MoneyMovement,
  MonthlyIncome,
  PoolSummary,
} from '../hrms/hrms-api.service';

@Component({
  imports: [],
  selector: 'app-bank',
  styleUrl: './bank.css',
  templateUrl: './bank.html',
})
export class Bank implements OnInit {
  protected readonly analysisYear = new Date().getFullYear();
  private readonly api = inject(HrmsApi);
  protected readonly maxDate = this.isoDate(new Date());
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly feedback = signal('');
  protected readonly modal = signal<'income' | 'withdraw' | 'edit' | 'delete' | null>(null);
  protected readonly submitting = signal(false);
  protected readonly modalError = signal('');
  protected readonly amount = signal('');
  protected readonly occurredOn = signal(this.maxDate);
  protected readonly chequeNote = signal('');
  protected readonly paymentMethod = signal<BankPaymentMethod>('ESPECES');
  protected readonly selectedMovement = signal<MoneyMovement | null>(null);
  protected readonly pool = signal<PoolSummary>({ bureauTotal: 0, bankTotal: 0, companyTotal: 0 });
  protected readonly bankMovements = signal<MoneyMovement[]>([]);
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
        this.api.getMonthlyIncome(this.analysisYear),
      ]);
      this.pool.set(pool);
      const bankMovements = movements.filter((item) => item.moneyPool === 'BANK');
      this.bankMovements.set(bankMovements);
      this.movements.set(
        bankMovements
          .filter((item) =>
            (((item.category === 'BANK_CHEQUE'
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
    this.selectedMovement.set(null);
    this.amount.set('');
    this.occurredOn.set(this.maxDate);
    this.chequeNote.set('');
    this.paymentMethod.set('ESPECES');
    this.modalError.set('');
  }

  protected openEditMovement(item: MoneyMovement): void {
    if (!this.isEditableMovement(item)) return;
    this.modal.set('edit');
    this.selectedMovement.set(item);
    this.amount.set(String(item.amount));
    this.occurredOn.set(item.occurredOn);
    this.chequeNote.set(item.description ?? '');
    this.paymentMethod.set(item.paymentMethod ?? 'ESPECES');
    this.modalError.set('');
  }

  protected openDeleteMovement(item: MoneyMovement): void {
    if (!this.isEditableMovement(item)) return;
    this.modal.set('delete');
    this.selectedMovement.set(item);
    this.modalError.set('');
  }

  protected canEditMovement(item: MoneyMovement): boolean {
    return this.isEditableMovement(item);
  }

  protected editingWithdrawal(): boolean {
    const item = this.selectedMovement();
    return this.modal() === 'edit' && item?.category === 'BANK_WITHDRAWAL';
  }

  protected closeModal(): void {
    if (!this.submitting()) {
      this.modal.set(null);
      this.selectedMovement.set(null);
    }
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

  protected updatePaymentMethod(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as BankPaymentMethod;
    if (['CHEQUE', 'VIREMENT', 'ESPECES'].includes(value)) {
      this.paymentMethod.set(value);
    }
  }

  protected async confirmModal(): Promise<void> {
    if (this.modal() === 'delete') {
      await this.deleteSelectedMovement();
      return;
    }
    const amount = Number(this.amount());
    if (!Number.isFinite(amount) || amount <= 0) {
      this.modalError.set('Entrez un montant supérieur à zéro.');
      return;
    }
    if (this.modal() === 'withdraw' && amount > this.pool().bankTotal) {
      this.modalError.set('Le retrait dépasse le solde de la Banque.');
      return;
    }
    if (this.modal() === 'withdraw' && !this.paymentMethod()) {
      this.modalError.set('Sélectionnez le type de paiement.');
      return;
    }
    if (!this.occurredOn() || this.occurredOn() > this.maxDate) {
      this.modalError.set('Choisissez une date valide.');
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
      } else if (this.modal() === 'withdraw') {
        await this.api.withdrawPool('BANK', {
          amount,
          occurredOn: this.occurredOn(),
          description: this.chequeNote().trim() || 'Retrait d’argent de la Banque',
          paymentMethod: this.paymentMethod(),
        });
      } else if (this.modal() === 'edit') {
        const selected = this.selectedMovement();
        if (!selected) throw new Error('Le mouvement sélectionné est introuvable.');
        await this.api.updateMoneyMovement(selected.id, {
          direction: selected.direction,
          category: selected.category,
          amount,
          occurredOn: this.occurredOn(),
          description: this.chequeNote().trim() || null,
          ...(selected.direction === 'OUTFLOW' ? { paymentMethod: this.paymentMethod() } : {}),
        });
      }
      const wasEdit = this.modal() === 'edit';
      this.modal.set(null);
      this.selectedMovement.set(null);
      this.feedback.set(wasEdit ? 'Mouvement modifié.' : 'Mouvement enregistré.');
      await this.load();
    } catch (error: unknown) {
      this.modalError.set(error instanceof HttpErrorResponse
        ? `L’opération a échoué (erreur ${error.status}).`
        : 'L’opération a échoué.');
    } finally {
      this.submitting.set(false);
    }
  }

  private async deleteSelectedMovement(): Promise<void> {
    const selected = this.selectedMovement();
    if (!selected) return;
    this.submitting.set(true);
    this.modalError.set('');
    try {
      await this.api.deleteMoneyMovement(selected.id);
      this.modal.set(null);
      this.selectedMovement.set(null);
      this.feedback.set(selected.direction === 'OUTFLOW' ? 'Retrait supprimé.' : 'Dépôt supprimé.');
      await this.load();
    } catch (error: unknown) {
      this.modalError.set(error instanceof HttpErrorResponse
        ? `La suppression a échoué (erreur ${error.status}).`
        : 'La suppression a échoué.');
    } finally {
      this.submitting.set(false);
    }
  }

  private isEditableMovement(item: MoneyMovement): boolean {
    return item.moneyPool === 'BANK'
      && ((item.category === 'BANK_CHEQUE' && item.direction === 'INFLOW')
        || (item.category === 'BANK_WITHDRAWAL' && item.direction === 'OUTFLOW'));
  }

  protected paymentMethodLabel(method: BankPaymentMethod | null | undefined): string {
    switch (method) {
      case 'CHEQUE':
        return 'Chèque';
      case 'VIREMENT':
        return 'Virement';
      case 'ESPECES':
        return 'Espèces';
      default:
        return 'Non précisé';
    }
  }

  protected annualIncome(): number {
    return this.annualMovements()
      .filter((item) => item.direction === 'INFLOW')
      .reduce((total, item) => total + item.amount, 0);
  }

  protected annualWithdrawals(): number {
    return this.annualMovements()
      .filter((item) => item.direction === 'OUTFLOW')
      .reduce((total, item) => total + item.amount, 0);
  }

  protected annualNetFlow(): number {
    return this.annualIncome() - this.annualWithdrawals();
  }

  protected annualMovementCount(): number {
    return this.annualMovements().length;
  }

  protected annualWithdrawalCount(): number {
    return this.annualMovements().filter((item) => item.direction === 'OUTFLOW').length;
  }

  protected withdrawalShare(amount: number): string {
    const total = this.recordedWithdrawalTotal();
    return `${total ? Math.round((amount / total) * 100) : 0}%`;
  }

  protected monthlyBankFlows(): { month: string; inflow: number; outflow: number; net: number }[] {
    const buckets = Array.from({ length: 12 }, (_, index) => ({
      month: `${this.analysisYear}-${String(index + 1).padStart(2, '0')}`,
      inflow: 0,
      outflow: 0,
      net: 0,
    }));
    for (const movement of this.annualMovements()) {
      const month = Number(movement.occurredOn.slice(5, 7)) - 1;
      if (month < 0 || month > 11) continue;
      if (movement.direction === 'INFLOW') buckets[month].inflow += movement.amount;
      else buckets[month].outflow += movement.amount;
    }
    return buckets.map((bucket) => ({ ...bucket, net: bucket.inflow - bucket.outflow }));
  }

  protected maxMonthlyBankFlow(): number {
    return Math.max(1, ...this.monthlyBankFlows().flatMap((item) => [item.inflow, item.outflow]));
  }

  protected monthlyBankBarHeight(value: number): number {
    return Math.max(value > 0 ? 4 : 0, (value / this.maxMonthlyBankFlow()) * 130);
  }

  protected withdrawalBreakdown(): { method: BankPaymentMethod | null; amount: number; count: number }[] {
    const methods: (BankPaymentMethod | null)[] = ['CHEQUE', 'VIREMENT', 'ESPECES', null];
    const withdrawals = this.annualMovements()
      .filter((item) => item.category === 'BANK_WITHDRAWAL' && item.direction === 'OUTFLOW');
    return methods.map((method) => {
      const matching = withdrawals.filter((item) => (item.paymentMethod ?? null) === method);
      return {
        method,
        amount: matching.reduce((total, item) => total + item.amount, 0),
        count: matching.length,
      };
    }).filter((item) => item.count > 0);
  }

  protected recordedWithdrawalTotal(): number {
    return this.withdrawalBreakdown().reduce((total, item) => total + item.amount, 0);
  }

  protected withdrawalDonut(): string {
    const breakdown = this.withdrawalBreakdown();
    const total = this.recordedWithdrawalTotal();
    if (!total) return 'conic-gradient(#e7ecea 0% 100%)';
    const colors: Record<BankPaymentMethod | 'UNKNOWN', string> = {
      CHEQUE: '#e2c274',
      VIREMENT: '#65b89a',
      ESPECES: '#68a8c8',
      UNKNOWN: '#b8c1c2',
    };
    let progress = 0;
    const segments = breakdown.map((item) => {
      const end = progress + (item.amount / total) * 100;
      const color = colors[item.method ?? 'UNKNOWN'];
      const segment = `${color} ${progress}% ${end}%`;
      progress = end;
      return segment;
    });
    return `conic-gradient(${segments.join(', ')})`;
  }

  protected topWithdrawalMethod(): string {
    const top = [...this.withdrawalBreakdown()].sort((a, b) => b.amount - a.amount)[0];
    return top ? this.paymentMethodLabel(top.method) : 'aucun retrait';
  }

  protected largestWithdrawal(): MoneyMovement | null {
    return this.annualMovements()
      .filter((item) => item.category === 'BANK_WITHDRAWAL' && item.direction === 'OUTFLOW')
      .reduce<MoneyMovement | null>(
        (largest, item) => !largest || item.amount > largest.amount ? item : largest,
        null,
      );
  }

  protected annualConclusion(): string {
    if (this.annualMovementCount() === 0) {
      return `Aucun mouvement bancaire enregistré en ${this.analysisYear} : les tendances apparaîtront dès les premières opérations.`;
    }
    const net = this.annualNetFlow();
    const balanceSentence = net > 0
      ? `Les entrées dépassent les sorties de ${this.formatAmount(net)} TND.`
      : net < 0
        ? `Les sorties dépassent les entrées de ${this.formatAmount(Math.abs(net))} TND.`
        : 'Les entrées et les sorties sont équilibrées.';
    const withdrawalSentence = this.recordedWithdrawalTotal() > 0
      ? `Le mode de retrait le plus utilisé en montant est ${this.topWithdrawalMethod()}.`
      : 'Aucun retrait bancaire n’a été enregistré.';
    return `${balanceSentence} ${withdrawalSentence}`;
  }

  protected maxMonthlyValue(): number {
    return Math.max(1, ...this.monthly().map((item) => item.totalIncome));
  }

  protected monthlyIncomeBarHeight(value: number): number {
    return Math.max(value > 0 ? 4 : 0, (value / this.maxMonthlyValue()) * 130);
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

  private annualMovements(): MoneyMovement[] {
    const yearPrefix = `${this.analysisYear}-`;
    return this.bankMovements().filter((item) => item.occurredOn.startsWith(yearPrefix));
  }
}
