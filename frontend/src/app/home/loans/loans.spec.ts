import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Loan, LoansApi } from './loans-api.service';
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

  it('records a repayment without requiring an image attachment', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.loan-payment-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const form = element.querySelector<HTMLFormElement>('.loans-payment-dialog form')!;
    const amount = form.querySelector<HTMLInputElement>('input[type="number"]')!;
    amount.value = '50';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(api.recordPayment).toHaveBeenCalledWith(
      5,
      { amount: 50, paidOn: expect.any(String), note: null },
      null,
    );
  });

  it('keeps an optional selected payment image on the repayment request', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.loan-payment-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const form = element.querySelector<HTMLFormElement>('.loans-payment-dialog form')!;
    const fileInput = form.querySelector<HTMLInputElement>('input[type="file"]')!;
    const image = new File(['receipt'], 'receipt.png', { type: 'image/png' });
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [image] });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    const amount = form.querySelector<HTMLInputElement>('input[type="number"]')!;
    amount.value = '50';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(api.recordPayment).toHaveBeenCalledWith(
      5,
      { amount: 50, paidOn: expect.any(String), note: null },
      image,
    );
  });

  it('allows correcting and deleting an individual repayment', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const actions = element.querySelector('.loan-payment-actions')!;
    (actions.querySelectorAll('button')[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    const form = element.querySelector<HTMLFormElement>('.loans-payment-dialog form')!;
    const amount = form.querySelector<HTMLInputElement>('input[type="number"]')!;
    amount.value = '275';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(api.updatePayment).toHaveBeenCalledWith(
      2,
      { amount: 275, paidOn: '2026-11-15', note: 'Virement' },
      null,
      false,
    );

    fixture.detectChanges();
    const paymentActions = element.querySelector('.loan-payment-actions')!;
    (paymentActions.querySelectorAll('button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    (element.querySelector('.loans-delete-confirm') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(api.deletePayment).toHaveBeenCalledWith(2);
  });

  it('opens loan editing from the manage menu and saves edits while retaining payment history', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.loan-manage-actions summary') as HTMLElement).click();
    fixture.detectChanges();
    (element.querySelector('.loan-manage-actions button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(element.querySelector('#loan-form-title')?.textContent).toContain('Modifier le montant du prêt');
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

  it('allows adding another loan to the same lender even after the existing loan is paid', async () => {
    const paidLoan: Loan = {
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
        imageUrl: null,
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
    const addLoanButton = element.querySelector(
      '.loan-card-paid .loan-add-another-button',
    ) as HTMLButtonElement;
    addLoanButton.click();
    fixture.detectChanges();

    expect((element.querySelector('.loans-dialog input[type="text"]') as HTMLInputElement).value)
      .toBe('Amina');
    expect(element.querySelector('.loan-card-paid')).toBeTruthy();
  });

  it('offers modification and deletion for every payment and permits its optional photo preview', async () => {
    api.getLoans.mockResolvedValue([{
      ...createLoan(),
      payments: [{
        ...createLoan().payments[0],
        imageUrl: '/api/loans/payments/2/image',
      }],
    }]);
    fixture.destroy();
    fixture = TestBed.createComponent(Loans);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const photoButton = Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Voir / imprimer la photo')) as HTMLButtonElement;
    photoButton.click();
    fixture.detectChanges();
    expect(element.querySelector('.loan-payment-photo-print')?.getAttribute('src'))
      .toBe('/api/loans/payments/2/image');

    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    (element.querySelector('.loans-photo-dialog button') as HTMLButtonElement).click();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    expect(print).toHaveBeenCalledOnce();
    expect(document.body.classList.contains('loan-payment-print-mode')).toBe(true);
    window.dispatchEvent(new Event('afterprint'));
    expect(document.body.classList.contains('loan-payment-print-mode')).toBe(false);
    print.mockRestore();

    (element.querySelector('.loans-photo-dialog button[aria-label="Fermer"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (element.querySelector('.loan-manage-actions summary') as HTMLElement).click();
    fixture.detectChanges();
    expect(element.querySelector('.loan-manage-actions button')?.textContent).toContain('Modifier');
  });
});

function createLoan(): Loan {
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
      imageUrl: null,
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
    recordPayment: vi.fn(async (_loanId, request, _image) => request),
    updatePayment: vi.fn(async (_paymentId, request, _image, _removeImage) => request),
    deletePayment: vi.fn(async (_paymentId) => createLoan()),
  };
}
