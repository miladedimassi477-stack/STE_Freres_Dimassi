import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { LoansApi } from './loans-api.service';
import { Loans } from './loans';

describe('Loans', () => {
  let fixture: ComponentFixture<Loans>;
  let api: ReturnType<typeof createApi>;

  beforeEach(async () => {
    api = createApi();
    await TestBed.configureTestingModule({
      imports: [Loans],
      providers: [{ provide: LoansApi, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(Loans);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  });

  it('shows loan totals, remaining balance, and payment history', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Total emprunté');
    expect(element.textContent).toContain('1 000,00');
    expect(element.textContent).toContain('Amina');
    expect(element.textContent).toContain('Reste à payer');
    expect(element.textContent).toContain('750,00');
    expect(element.textContent).toContain('250,00');
    expect(element.textContent).toContain('Virement');
  });

  it('rejects a payment greater than the outstanding amount before sending it', () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.loan-payment-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const amount = element.querySelector<HTMLInputElement>('.loans-payment-dialog input[type="number"]')!;
    amount.value = '800';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    const form = element.querySelector<HTMLFormElement>('.loans-payment-dialog form')!;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(element.querySelector('.loans-form-error')?.textContent).toContain('750,00');
    expect(api.recordPayment).not.toHaveBeenCalled();
  });

  it('prepopulates an unpaid loan and saves edits without dropping its payment history', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.loan-edit-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(element.querySelector('#loan-form-title')?.textContent).toContain('Modifier le prêt');
    expect(element.querySelector<HTMLTextAreaElement>('.loans-dialog textarea')?.value).toBe('Prêt court terme');

    const lender = element.querySelector<HTMLInputElement>('.loans-dialog input[type="text"]')!;
    lender.value = 'Amina Ben Ali';
    lender.dispatchEvent(new Event('input', { bubbles: true }));
    element.querySelector<HTMLFormElement>('.loans-dialog form')!.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.updateLoan).toHaveBeenCalledWith(5, expect.objectContaining({ lenderName: 'Amina Ben Ali' }));
    expect(element.querySelector('.loans-form-error')).toBeNull();
  });

  it('offers deletion only for fully repaid loans and explains that repayment history is removed', async () => {
    const paidLoan = {
      ...createLoan(),
      totalPaid: 1000,
      outstandingAmount: 0,
      paidOff: true,
      payments: [{
        id: 2,
        amount: 1000,
        paidOn: '2026-11-15',
        note: 'Virement',
        recordedBy: 'Sami',
      }],
    };
    fixture.destroy();
    api.getLoans.mockResolvedValue([paidLoan]);
    fixture = TestBed.createComponent(Loans);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.loan-edit-button')).toBeNull();
    (element.querySelector('.loan-delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(element.querySelector('.loans-delete-warning')?.textContent).toContain('tous ses remboursements');

    (element.querySelector('.loans-delete-confirm') as HTMLButtonElement).click();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.deleteLoan).toHaveBeenCalledWith(5);
  });
});

function createLoan() {
  return {
    id: 5,
    lenderName: 'Amina',
    principalAmount: 1000,
    totalPaid: 250,
    outstandingAmount: 750,
    borrowedOn: '2026-10-12',
    note: 'Prêt court terme',
    recordedBy: 'Sami',
    paidOff: false,
    payments: [{
      id: 2,
      amount: 250,
      paidOn: '2026-11-15',
      note: 'Virement',
      recordedBy: 'Sami',
    }],
  };
}

function createApi() {
  const loans = [createLoan()];
  return {
    getLoans: vi.fn(async () => loans),
    getSummary: vi.fn(async () => ({
      totalBorrowed: 1000,
      totalPaid: 250,
      outstandingAmount: 750,
      loanCount: 1,
      activeLoanCount: 1,
    })),
    createLoan: vi.fn(async (request) => request),
    updateLoan: vi.fn(async (_loanId, request) => request),
    deleteLoan: vi.fn(async (_loanId) => undefined),
    recordPayment: vi.fn(async (_loanId, request) => request),
  };
}
