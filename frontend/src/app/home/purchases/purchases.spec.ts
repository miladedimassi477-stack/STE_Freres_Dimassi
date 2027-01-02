import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, vi } from 'vitest';
import { PurchaseInvoice, PurchasesApi } from './purchases-api.service';
import { Purchases } from './purchases';

describe('Purchases', () => {
  let fixture: ComponentFixture<Purchases>;
  let api: ReturnType<typeof createApi>;

  beforeEach(async () => {
    api = createApi();
    await TestBed.configureTestingModule({
      imports: [Purchases],
      providers: [{ provide: PurchasesApi, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(Purchases);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(URL, 'createObjectURL');
    Reflect.deleteProperty(URL, 'revokeObjectURL');
  });

  it('marks a fully paid invoice card with the paid state', async () => {
    const paidInvoice: PurchaseInvoice = {
      ...invoice(),
      paidAmount: 100,
      remainingAmount: 0,
      status: 'PAID',
    };
    fixture.destroy();
    api.getFactures.mockResolvedValue([paidInvoice]);
    fixture = TestBed.createComponent(Purchases);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('.purchase-card') as HTMLElement;
    expect(card.classList.contains('purchase-card-paid')).toBe(true);
    expect(card.classList.contains('purchase-card-balance-due')).toBe(false);
    expect(card.classList.contains('purchase-card-partial')).toBe(false);
  });

  it('marks unpaid and partially paid invoice cards with the balance-due style', async () => {
    await mountInvoices([
      invoice(),
      { ...invoice(), id: 2, status: 'PARTIAL', paidAmount: 35, remainingAmount: 65 },
    ]);

    const cards = fixture.nativeElement.querySelectorAll('.purchase-card') as NodeListOf<HTMLElement>;
    expect(cards).toHaveLength(2);
    expect(cards[0].classList.contains('purchase-card-balance-due')).toBe(true);
    expect(cards[1].classList.contains('purchase-card-balance-due')).toBe(true);
    expect(Array.from(cards).some((card) => card.classList.contains('purchase-card-partial'))).toBe(true);
  });

  it('replaces invoice details with the edit form', async () => {
    await mountInvoices([invoice()]);
    const element = fixture.nativeElement as HTMLElement;
    const detailDialog = element.querySelector('dialog') as HTMLDialogElement;
    Object.defineProperty(detailDialog, 'showModal', {
      value: vi.fn(() => detailDialog.setAttribute('open', '')),
    });
    Object.defineProperty(detailDialog, 'close', {
      value: vi.fn(() => detailDialog.removeAttribute('open')),
    });

    (element.querySelector('.purchase-card-open') as HTMLButtonElement).click();
    fixture.detectChanges();
    (element.querySelector('.purchase-detail-actions button:not(.purchase-primary-action)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(detailDialog.open).toBe(false);
    expect(element.querySelector('.purchase-form-dialog h2')?.textContent).toContain('Modifier la facture');
  });

  it('replaces invoice details with the payment form', async () => {
    await mountInvoices([invoice()]);
    const element = fixture.nativeElement as HTMLElement;
    const detailDialog = element.querySelector('dialog') as HTMLDialogElement;
    Object.defineProperty(detailDialog, 'showModal', {
      value: vi.fn(() => detailDialog.setAttribute('open', '')),
    });
    Object.defineProperty(detailDialog, 'close', {
      value: vi.fn(() => detailDialog.removeAttribute('open')),
    });

    (element.querySelector('.purchase-card-open') as HTMLButtonElement).click();
    fixture.detectChanges();
    (element.querySelector('.purchase-detail-actions .purchase-primary-action') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(detailDialog.open).toBe(false);
    expect(element.querySelector('.purchase-form-dialog h2')?.textContent).toContain('Ajouter un paiement');
  });

  it('creates an invoice with a default image when no photo is selected', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      callback(new Blob(['default image'], { type: 'image/jpeg' }));
    });

    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.purchases-add-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const form = element.querySelector('.purchase-form-dialog form') as HTMLFormElement;
    const fileInput = form.querySelector('input[type="file"]') as HTMLInputElement;
    const amountInput = form.querySelector('input[type="number"]') as HTMLInputElement;
    amountInput.value = '100';
    amountInput.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(fileInput.required).toBe(false);
    expect(fileInput.hasAttribute('aria-required')).toBe(false);
    expect(fileInput.checkValidity()).toBe(true);
    expect(api.createFacture).toHaveBeenCalledOnce();
    expect(api.createFacture.mock.calls[0][0].image.name).toBe('facture-sans-photo.jpg');
    expect(api.createFacture.mock.calls[0][0].image.type).toBe('image/jpeg');
  });

  it('keeps a selected photo attached when creating an invoice', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({
      width: 2,
      height: 2,
      close: vi.fn(),
    })));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
      callback(new Blob(['photo'], { type: 'image/jpeg' }));
    });
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:invoice-preview'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.purchases-add-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const form = element.querySelector('.purchase-form-dialog form') as HTMLFormElement;
    const fileInput = form.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(fileInput, 'files', {
      configurable: true,
      value: [new File(['photo'], 'phone-photo.png', { type: 'image/png' })],
    });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    const amountInput = form.querySelector('input[type="number"]') as HTMLInputElement;
    amountInput.value = '100';
    amountInput.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(api.createFacture).toHaveBeenCalledOnce();
    expect(api.createFacture.mock.calls[0][0].image.name).toBe('facture.jpg');
    expect(api.createFacture.mock.calls[0][0].image.type).toBe('image/jpeg');
  });

  async function mountInvoices(invoices: PurchaseInvoice[]): Promise<void> {
    fixture.destroy();
    api.getFactures.mockResolvedValue(invoices);
    fixture = TestBed.createComponent(Purchases);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
});

function createApi() {
  return {
    getFactures: vi.fn(async (): Promise<PurchaseInvoice[]> => []),
    createFacture: vi.fn(async (_data: Parameters<PurchasesApi['createFacture']>[0]) => invoice()),
  };
}

function invoice(): PurchaseInvoice {
  return {
    id: 1,
    supplierName: null,
    factureDate: null,
    totalAmount: 100,
    paidAmount: 0,
    remainingAmount: 100,
    status: 'UNPAID',
    description: null,
    imageUrl: '/api/purchases/1/image',
    payments: [],
    recordedBy: 'Test',
  };
}
