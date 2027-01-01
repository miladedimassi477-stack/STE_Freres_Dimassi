import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { HrmsApi, MoneyMovement } from '../hrms/hrms-api.service';
import { Bank } from './bank';

const currentYearDate = `${new Date().getFullYear()}-01-01`;

describe('Bank', () => {
  let fixture: ComponentFixture<Bank>;
  let api: ReturnType<typeof createApi>;

  beforeEach(async () => {
    api = createApi();
    await TestBed.configureTestingModule({
      imports: [Bank],
      providers: [{ provide: HrmsApi, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(Bank);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  });

  it('shows bank balance and the income and withdrawal actions', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('125,00');
    expect(element.textContent).toContain('Ajouter de l’argent');
    expect(element.textContent).toContain('Retirer de l’argent');
  });

  it('shows bank cheques and withdrawals but excludes Bureau payroll', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.bank-main-card')?.nextElementSibling)
      .toBe(element.querySelector('.bank-history'));
    expect(element.querySelector('.bank-history h2')?.textContent).toContain('grand livre bancaire');
    const history = element.querySelector('.bank-history')?.textContent ?? '';
    expect(history).toContain('Chèque reçu');
    expect(history).toContain('Retrait Banque');
    expect(history).not.toContain('Paie salarié');
    expect(history).toContain('Paiement Plateau');
    expect(history).not.toContain('Dépôt Bureau');
    expect(element.querySelectorAll('.bank-history li')).toHaveLength(3);
    expect(element.querySelectorAll('.bank-history li')[2].querySelector('.bank-log-actions')).toBeNull();
  });

  it('opens and submits an edit for an existing cheque deposit', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const editButton = element.querySelector('.bank-log-actions button') as HTMLButtonElement;
    expect(editButton).not.toBeNull();
    editButton.click();
    fixture.detectChanges();
    expect(element.querySelector('#bank-modal-title')?.textContent).toContain('Modifier le chèque');

    const amount = element.querySelector('.bank-modal input[type="number"]') as HTMLInputElement;
    amount.value = '175';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    (element.querySelector('.bank-modal-actions button:last-child') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(api.updateMoneyMovement).toHaveBeenCalledWith(1, {
      direction: 'INFLOW',
      category: 'BANK_CHEQUE',
      amount: 175,
      occurredOn: currentYearDate,
      description: 'Chèque reçu',
    });
  });

  it('requires a payment method for bank withdrawals', () => {
    const element = fixture.nativeElement as HTMLElement;
    const withdrawButton = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.bank-actions button'),
    ).find((button) => button.textContent?.includes('Retirer')) as HTMLButtonElement;
    withdrawButton.click();
    fixture.detectChanges();

    const method = element.querySelector('.bank-modal select') as HTMLSelectElement;
    expect(method).not.toBeNull();
    expect(['CHEQUE', 'VIREMENT', 'ESPECES']).toContain(method.value);
  });

  it('saves the reason entered for a bank withdrawal', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const withdrawButton = Array.from(
      element.querySelectorAll<HTMLButtonElement>('.bank-actions button'),
    ).find((button) => button.textContent?.includes('Retirer')) as HTMLButtonElement;
    withdrawButton.click();
    fixture.detectChanges();

    const amount = element.querySelector<HTMLInputElement>('.bank-modal input[type="number"]')!;
    amount.value = '20';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    const withdrawalDate = element.querySelector<HTMLInputElement>('.bank-modal input[type="date"]')!.value;
    const description = element.querySelector<HTMLInputElement>('.bank-modal input[type="text"]')!;
    expect(description.closest('label')?.textContent).toContain('Dépense / motif');
    description.value = 'Achat de pièces';
    description.dispatchEvent(new Event('input', { bubbles: true }));
    const method = element.querySelector<HTMLSelectElement>('.bank-modal select')!;
    method.value = 'VIREMENT';
    method.dispatchEvent(new Event('change', { bubbles: true }));
    element.querySelector<HTMLButtonElement>('.bank-modal-actions button:last-child')!.click();
    await fixture.whenStable();

    expect(api.withdrawPool).toHaveBeenCalledWith('BANK', {
      amount: 20,
      occurredOn: withdrawalDate,
      description: 'Achat de pièces',
      paymentMethod: 'VIREMENT',
    });
  });

  it('edits bank withdrawal amount, date, description and payment method', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const withdrawal = element.querySelectorAll('.bank-history li')[1];
    (withdrawal.querySelector('.bank-log-actions button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(element.querySelector('#bank-modal-title')?.textContent).toContain('Modifier le retrait');
    const amount = element.querySelector('.bank-modal input[type="number"]') as HTMLInputElement;
    amount.value = '18';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    const method = element.querySelector('.bank-modal select') as HTMLSelectElement;
    method.value = 'CHEQUE';
    method.dispatchEvent(new Event('change', { bubbles: true }));
    (element.querySelector('.bank-modal-actions button:last-child') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(api.updateMoneyMovement).toHaveBeenCalledWith(2, {
      direction: 'OUTFLOW',
      category: 'BANK_WITHDRAWAL',
      amount: 18,
      occurredOn: currentYearDate,
      description: 'Retrait Banque',
      paymentMethod: 'CHEQUE',
    });
  });

  it('confirms before deleting a bank withdrawal', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const withdrawal = element.querySelectorAll('.bank-history li')[1];
    (withdrawal.querySelector('.bank-log-actions button.bank-delete-action') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(element.querySelector('#bank-modal-title')?.textContent).toContain('Supprimer le retrait');
    expect(element.querySelector('.bank-delete-confirmation')?.textContent).toContain('Retrait Banque');
    (element.querySelector('.bank-modal-actions button:last-child') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(api.deleteMoneyMovement).toHaveBeenCalledWith(2);
  });

  it('summarizes annual bank flows and withdrawal payment methods', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.bank-kpi-in')?.textContent).toContain('50,00');
    expect(element.querySelector('.bank-kpi-out')?.textContent).toContain('50,00');
    expect(element.querySelector('.bank-kpi-net')?.textContent).toContain('0,00');
    expect(element.querySelector('.bank-insight')?.textContent).toContain('Virement');
    expect(element.querySelector('.bank-method-list')?.textContent).toContain('Virement');
    expect(element.querySelector('.bank-method-list')?.textContent).not.toContain('Non précisé');
    expect(element.querySelectorAll('.bank-flow-chart .bank-month-column')).toHaveLength(12);
    expect(element.querySelector('.bank-donut')).not.toBeNull();
  });
});

function createApi() {
  return {
    getPoolSummary: vi.fn(async () => ({ bureauTotal: 300, bankTotal: 125, companyTotal: 425 })),
    getMoneyMovements: vi.fn(async () => [
      movement(1, 'INFLOW', 'BANK_CHEQUE', 'BANK', 'Chèque reçu'),
      movement(2, 'OUTFLOW', 'BANK_WITHDRAWAL', 'BANK', 'Retrait Banque'),
      movement(3, 'OUTFLOW', 'WORKER_PAYROLL', 'BANK', 'Paie salarié'),
      movement(4, 'INFLOW', 'BUREAU_MONEY_IN', 'BUREAU', 'Dépôt Bureau'),
      movement(5, 'INFLOW', 'PLATEAU_CARRIER_PAYMENT', 'BANK', 'Paiement Plateau'),
    ]),
    getMonthlyIncome: vi.fn(async () => [
      { month: '2026-11', bureauIncome: 100, bankIncome: 50, totalIncome: 150, previousMonthDifference: 0 },
      { month: '2026-12', bureauIncome: 120, bankIncome: 80, totalIncome: 200, previousMonthDifference: 50 },
    ]),
    addPoolEntry: vi.fn(async (_pool, request) => request),
    withdrawPool: vi.fn(async (_pool, request) => request),
    updateMoneyMovement: vi.fn(async (_id, request) => request),
    deleteMoneyMovement: vi.fn(async () => undefined),
  };
}

function movement(
  id: number,
  direction: 'INFLOW' | 'OUTFLOW',
  category: string,
  moneyPool: 'BUREAU' | 'BANK',
  description: string,
): MoneyMovement {
  return {
    id,
    direction,
    category,
    moneyPool,
    workerId: null,
    workerName: null,
    amount: 25,
    occurredOn: currentYearDate,
    description,
    createdBy: 'Sami',
    advanceId: null,
    reimbursedOn: null,
    reimbursedBy: null,
    paymentMethod: category === 'BANK_WITHDRAWAL' ? 'VIREMENT' : null,
  };
}
