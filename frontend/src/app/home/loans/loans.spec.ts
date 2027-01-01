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

  it('keeps a closing dialog mounted until its exit animation finishes', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.loans-add-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const backdrop = element.querySelector<HTMLElement>('.loans-backdrop')!;
    backdrop.querySelector<HTMLButtonElement>('.loans-dialog-header button')!.click();
    fixture.detectChanges();

    expect(backdrop.classList.contains('loans-backdrop-closing')).toBe(true);
    await new Promise<void>((resolve) => setTimeout(resolve, 200));
    fixture.detectChanges();
    expect(element.querySelector('.loans-dialog')).toBeNull();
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

  it('confirms deletion with the lender and amounts, then refreshes cards and totals', async () => {
    api.deleteLoan.mockImplementation(async () => {
      api.getLoans.mockResolvedValue([]);
      api.getSummary.mockResolvedValue({
        totalBorrowed: 0,
        totalPaid: 0,
        outstandingAmount: 0,
        loanCount: 0,
        activeLoanCount: 0,
      });
    });

    const element = fixture.nativeElement as HTMLElement;
    const deleteButton = element.querySelector<HTMLButtonElement>('.loan-delete-card-button')!;
    expect(deleteButton.textContent?.trim()).toBe('Supprimer');
    expect(deleteButton.closest('details')).toBeNull();
    deleteButton.click();
    fixture.detectChanges();

    expect(element.querySelector('#delete-loan-title')?.textContent).toContain('Amina');
    expect(element.querySelector('.loans-delete-summary')?.textContent).toContain('1 000,00');
    expect(element.querySelector('.loans-delete-summary')?.textContent).toContain('750,00');

    (element.querySelector('.loans-delete-confirm') as HTMLButtonElement).click();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.deleteLoan).toHaveBeenCalledWith(5);
    expect(api.getLoans).toHaveBeenCalledTimes(2);
    expect(api.getSummary).toHaveBeenCalledTimes(2);
    expect(element.querySelector('.loan-card')).toBeNull();
    expect(element.querySelector('.loans-alert-success')?.textContent).toContain('supprimés');
    expect(element.querySelector('.loans-summary-borrowed')?.textContent).toContain('0,00');
  });

  it('keeps the confirmation open and reports a server error when deletion fails', async () => {
    api.deleteLoan.mockRejectedValue(new Error('offline'));
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.loan-delete-card-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (element.querySelector('.loans-delete-confirm') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelector('#delete-loan-title')).not.toBeNull();
    expect(element.querySelector('.loans-form-error')?.textContent).toContain('n’a pas pu être supprimé');
    expect(api.getLoans).toHaveBeenCalledOnce();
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

  it('opens loan editing from its visible history entry and retains payment history', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const loanEntry = element.querySelector('.loan-history-entry:not(.loan-history-entry-payment)')!;
    (loanEntry.querySelector('button') as HTMLButtonElement).click();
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

  it('groups multiple loans for one lender and sorts every loan and payment newest first', async () => {
    const laterLoan: Loan = {
      ...createLoan(),
      id: 6,
      principalAmount: 300,
      totalPaid: 100,
      outstandingAmount: 200,
      borrowedOn: '2026-12-01',
      note: 'Prêt complémentaire',
      payments: [{
        id: 3,
        amount: 100,
        paidOn: '2026-12-20',
        note: 'Espèces',
        recordedBy: 'Sami',
        imageUrl: null,
      }],
    };
    fixture.destroy();
    api.getLoans.mockResolvedValue([laterLoan, createLoan()]);
    api.getSummary.mockResolvedValue({
      totalBorrowed: 1300,
      totalPaid: 350,
      outstandingAmount: 950,
      loanCount: 2,
      activeLoanCount: 2,
    });
    fixture = TestBed.createComponent(Loans);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelectorAll('.loan-card')).toHaveLength(1);
    expect(element.querySelector('.loan-balance-grid')?.textContent).toContain('1 300,00');
    expect(element.querySelector('.loan-balance-grid')?.textContent).toContain('350,00');
    expect(element.querySelector('.loan-balance-grid')?.textContent).toContain('950,00');
    const historyRows = Array.from(element.querySelectorAll('.loan-history-entry'));
    expect(historyRows).toHaveLength(4);
    expect(historyRows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Espèces'),
      expect.stringContaining('Prêt complémentaire'),
      expect.stringContaining('Virement'),
      expect.stringContaining('Prêt court terme'),
    ]);
  });

  it('adds a separate loan record to the same person card even after the prior loan is paid', async () => {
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
    api.createLoan.mockImplementation(async (request) => {
      api.getLoans.mockResolvedValue([paidLoan, {
        ...createLoan(),
        id: 6,
        principalAmount: request.principalAmount,
        totalPaid: 0,
        outstandingAmount: request.principalAmount,
        borrowedOn: request.borrowedOn,
        note: request.note,
        paidOff: false,
        payments: [],
      }]);
      return request;
    });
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

    const form = element.querySelector<HTMLFormElement>('.loans-dialog form')!;
    expect(element.querySelector('#loan-form-title')?.textContent).toContain('Ajouter un nouveau prêt');
    expect(form.querySelector('input[type="text"]')).toBeNull();
    expect(form.querySelector('input[type="date"]')).not.toBeNull();
    const amount = form.querySelector<HTMLInputElement>('input[type="number"]')!;
    amount.value = '250';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(api.createLoan).toHaveBeenCalledWith(
      expect.objectContaining({
        lenderName: paidLoan.lenderName,
        principalAmount: 250,
        borrowedOn: expect.any(String),
      }),
    );
    expect(api.updateLoan).not.toHaveBeenCalled();
    expect(element.querySelectorAll('.loan-card')).toHaveLength(1);
    expect(element.querySelector('.loan-card-paid')).toBeNull();
    expect(element.querySelectorAll('.loan-history-entry')).toHaveLength(3);
  });

  it('records another loan separately when the lender already has a card', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.loans-add-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const form = element.querySelector<HTMLFormElement>('.loans-dialog form')!;
    const lender = form.querySelector<HTMLInputElement>('input[type="text"]')!;
    lender.value = 'amina';
    lender.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(form.querySelector('input[type="date"]')).not.toBeNull();
    expect(element.querySelector('.loans-dialog-hint')?.textContent)
      .toContain('Chaque prêt est conservé comme une entrée séparée');
    const amount = form.querySelector<HTMLInputElement>('input[type="number"]')!;
    amount.value = '100';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(api.createLoan).toHaveBeenCalledWith(
      expect.objectContaining({ lenderName: 'amina', principalAmount: 100 }),
    );
    expect(api.updateLoan).not.toHaveBeenCalled();
    expect(element.querySelectorAll('.loan-card')).toHaveLength(1);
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
    const historyEntries = element.querySelectorAll('.loan-history-entry');
    expect(historyEntries).toHaveLength(2);
    for (const entry of historyEntries) {
      const labels = Array.from(entry.querySelectorAll('button')).map((button) => button.textContent?.trim());
      expect(labels).toContain('Modifier');
      expect(labels).toContain('Supprimer');
    }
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
