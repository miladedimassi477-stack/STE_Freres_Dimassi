import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { HrmsApi, MoneyMovement } from '../hrms/hrms-api.service';
import { Bank } from './bank';

describe('Bank', () => {
  let fixture: ComponentFixture<Bank>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Bank],
      providers: [{
        provide: HrmsApi,
        useValue: {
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
        },
      }],
    }).compileComponents();
    fixture = TestBed.createComponent(Bank);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  });

  it('shows bank balance and the cheque and withdrawal actions', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('125,00');
    expect(element.textContent).toContain('Ajouter un chèque');
    expect(element.textContent).toContain('Retirer de l’argent');
  });

  it('shows bank cheques and withdrawals but excludes Bureau payroll', () => {
    const element = fixture.nativeElement as HTMLElement;
    const history = element.querySelector('.bank-history')?.textContent ?? '';
    expect(history).toContain('Chèque reçu');
    expect(history).toContain('Retrait Banque');
    expect(history).not.toContain('Paie salarié');
    expect(history).toContain('Paiement Plateau');
    expect(history).not.toContain('Dépôt Bureau');
    expect(element.querySelectorAll('.bank-history li')).toHaveLength(3);
  });
});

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
    occurredOn: '2026-12-01',
    description,
    createdBy: 'Sami',
    advanceId: null,
    reimbursedOn: null,
    reimbursedBy: null,
  };
}
