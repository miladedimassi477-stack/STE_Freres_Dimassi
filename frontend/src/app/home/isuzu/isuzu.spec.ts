import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Isuzu } from './isuzu';
import { IsuzuApi, IsuzuDashboard, IsuzuInvoice, IsuzuVehicle } from './isuzu-api.service';

describe('Isuzu', () => {
  let fixture: ComponentFixture<Isuzu>;
  let api: ReturnType<typeof createApi>;

  beforeEach(async () => {
    api = createApi();
    await TestBed.configureTestingModule({
      imports: [Isuzu],
      providers: [{ provide: IsuzuApi, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(Isuzu);
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector(
      'dialog.isuzu-invoice-dialog',
    ) as HTMLDialogElement;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };
  });

  it('loads ISUZU analytics, vehicle states, check history, and paid vehicle invoices', () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(api.getDashboard).toHaveBeenCalledOnce();
    expect(element.querySelector('#isuzu-vehicles-title')?.textContent).toContain('Véhicules suivis');
    expect(element.querySelector('#isuzu-check-title')?.textContent).toContain('Chèque multi-véhicules');
    expect(element.querySelector('.isuzu-kpi-grid')?.textContent).toContain('Reste total à encaisser');
    expect(element.querySelector('.isuzu-kpi-grid')?.textContent).toContain('Livrés · à encaisser');
    expect(element.querySelector('.isuzu-kpi-grid')?.textContent).toContain('Encaissé ce mois');
    expect(element.querySelector('.isuzu-kpi-grid')?.textContent).not.toContain('Véhicules payés');
    expect(element.textContent).toContain('2');
    expect(element.textContent).toContain('CH-001');
    expect(element.querySelector('.isuzu-vehicle-panel')).not.toBeNull();
    expect(element.querySelector('.isuzu-vehicle-panel')?.textContent).toContain('Série');
    expect(element.querySelector('.isuzu-vehicle-panel')?.textContent).toContain('Camion');
    expect(element.querySelector('.isuzu-vehicle-panel')?.textContent).toContain('12 t');
    expect(element.querySelector('.isuzu-check-panel')).not.toBeNull();
    expect(element.textContent).toContain('Ajouter un véhicule');
    expect(element.textContent).toContain('Ajouter un chèque');
    expect(element.querySelectorAll('.isuzu-button-print')).toHaveLength(2);
    expect(element.querySelector('.isuzu-preview-notice')).toBeNull();
    expect(element.querySelector('dialog.isuzu-invoice-dialog')?.hasAttribute('open')).toBe(false);
  });

  it('creates a vehicle with its series, tonnage, price, type, and entry date', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.isuzu-vehicle-panel .isuzu-button-primary') as HTMLButtonElement).click();
    fixture.detectChanges();

    const form = element.querySelector('.isuzu-vehicle-panel .isuzu-entry-form') as HTMLFormElement;
    const textInputs = form.querySelectorAll<HTMLInputElement>('input[type="text"]');
    textInputs[0].value = 'SER-2026-01';
    textInputs[0].dispatchEvent(new Event('input'));
    textInputs[1].value = 'Camion';
    textInputs[1].dispatchEvent(new Event('input'));
    const numberInputs = form.querySelectorAll<HTMLInputElement>('input[type="number"]');
    numberInputs[0].value = '12.5';
    numberInputs[0].dispatchEvent(new Event('input'));
    numberInputs[1].value = '75000';
    numberInputs[1].dispatchEvent(new Event('input'));
    const dateInput = form.querySelector('input[type="date"]') as HTMLInputElement;
    dateInput.value = '2026-12-08';
    dateInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.createVehicle).toHaveBeenCalledWith({
      reference: 'SER-2026-01',
      description: null,
      tonnage: 12.5,
      vehicleType: 'Camion',
      amountDue: 75000,
      createdOn: '2026-12-08',
    });
  });

  it('calculates delivered unpaid amount when the backend response omits the metric', () => {
    delete api.dashboard.analytics.deliveredUnpaidAmount;
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.isuzu-kpi-delivered strong')?.textContent).toContain('425,50');
    expect(element.querySelector('.isuzu-kpi-delivered strong')?.textContent).not.toContain('NaN');
  });

  it('auto-matches the selected vehicles and sends the received check to the API', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.isuzu-button-check') as HTMLButtonElement).click();
    fixture.detectChanges();

    const checkbox = element.querySelector('.isuzu-allocation-row input') as HTMLInputElement;
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const form = element.querySelector('.isuzu-check-panel .isuzu-entry-form') as HTMLFormElement;
    const textInputs = form.querySelectorAll<HTMLInputElement>('input[type="text"]');
    textInputs[0].value = 'CH-2026-009';
    textInputs[0].dispatchEvent(new Event('input'));
    textInputs[1].value = 'Banque STE';
    textInputs[1].dispatchEvent(new Event('input'));
    const dateInput = form.querySelector('input[type="date"]') as HTMLInputElement;
    dateInput.value = '2026-12-10';
    dateInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.receiveCheck).toHaveBeenCalledWith({
      checkNumber: 'CH-2026-009',
      bankName: 'Banque STE',
      receivedOn: '2026-12-10',
      amount: 425.5,
      vehicleIds: [2],
    });
    expect(element.querySelector('.isuzu-success')?.textContent).toContain('CH-2026-009');
  });

  it('loads an individual bill for a paid vehicle before printing', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.isuzu-button-print') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.getInvoice).toHaveBeenCalledWith(3);
    expect(element.querySelector('#isuzu-bill-title')?.textContent).toContain(
      'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE',
    );
    expect(element.querySelector('.isuzu-printable-bill')?.textContent).toContain('CH-001');
    expect(element.querySelector('.isuzu-printable-bill')?.textContent).toContain('6 t');
    const dialog = element.querySelector<HTMLDialogElement>('dialog.isuzu-invoice-dialog')!;
    expect(dialog.open).toBe(true);

    (dialog.querySelector('.isuzu-invoice-editor .isuzu-button-secondary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
  });

  it('updates the printable invoice draft and totals without changing the saved invoice', async () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.isuzu-button-print') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const clientName = element.querySelector<HTMLInputElement>('input[name="clientName"]')!;
    clientName.value = 'Client de test';
    clientName.dispatchEvent(new Event('input', { bubbles: true }));
    const vatRate = element.querySelector<HTMLInputElement>('input[name="vatRate"]')!;
    vatRate.value = '19';
    vatRate.dispatchEvent(new Event('input', { bubbles: true }));
    const fiscalStamp = element.querySelector<HTMLInputElement>('input[name="fiscalStamp"]')!;
    fiscalStamp.value = '1';
    fiscalStamp.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(element.querySelector('.invoice-client-card')?.textContent).toContain('Client de test');
    expect(element.querySelector('.invoice-grand-total')?.textContent).toContain('596,00');
    expect(api.invoice.amount).toBe(500);
  });

  it('creates one invoice with multiple paid vehicles and their separate payment details', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const vehicleChecks = element.querySelectorAll<HTMLInputElement>('.isuzu-invoice-select');
    expect(vehicleChecks).toHaveLength(2);

    vehicleChecks[0].checked = true;
    vehicleChecks[0].dispatchEvent(new Event('change', { bubbles: true }));
    vehicleChecks[1].checked = true;
    vehicleChecks[1].dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    const groupButton = element.querySelector<HTMLButtonElement>('.isuzu-button-invoice-group')!;
    expect(groupButton.disabled).toBe(false);
    groupButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.getInvoice).toHaveBeenNthCalledWith(1, 3);
    expect(api.getInvoice).toHaveBeenNthCalledWith(2, 4);
    expect(element.querySelectorAll('.invoice-items tbody tr')).toHaveLength(2);
    expect(element.querySelectorAll('.invoice-delivery-table tbody tr')).toHaveLength(2);
    const printableBill = element.querySelector<HTMLElement>('.isuzu-printable-bill')!;
    expect(printableBill.classList).toContain('isuzu-printable-bill-grouped');
    expect(printableBill.style.getPropertyValue('--invoice-items-print-height')).toBe('412px');
    expect(printableBill.style.getPropertyValue('--invoice-print-scale')).toBe('1');
    expect(printableBill.style.getPropertyValue('--invoice-print-width')).toBe('100.00%');
    expect(element.querySelector('.invoice-delivery-table')?.textContent).toContain('CH-001');
    expect(element.querySelector('.invoice-delivery-table')?.textContent).toContain('CH-002');
    const grandTotal = element.querySelector('.invoice-grand-total strong')?.textContent?.replace(/[ \u00a0\u202f]/g, '');
    expect(grandTotal).toContain('1300,00');
  });
});

function createApi() {
  const vehicles: IsuzuVehicle[] = [
    {
      id: 1,
      reference: 'ISZ-001',
      description: 'Plateforme en fabrication',
      tonnage: 12,
      vehicleType: 'Camion',
      amountDue: 750,
      status: 'IN_YARD',
      createdOn: '2026-12-01',
      deliveryDriver: null,
      deliveredOn: null,
      checkId: null,
      checkNumber: null,
      paidOn: null,
    },
    {
      id: 2,
      reference: 'ISZ-002',
      description: 'Plateforme',
      tonnage: 8,
      vehicleType: 'Remorque',
      amountDue: 425.5,
      status: 'DELIVERED',
      createdOn: '2026-12-02',
      deliveryDriver: 'Karim',
      deliveredOn: '2026-12-03',
      checkId: null,
      checkNumber: null,
      paidOn: null,
    },
    {
      id: 3,
      reference: 'ISZ-003',
      description: 'Plateforme',
      tonnage: 6,
      vehicleType: 'Camion',
      amountDue: 500,
      status: 'PAID',
      createdOn: '2026-12-04',
      deliveryDriver: 'Sami',
      deliveredOn: '2026-12-05',
      checkId: 7,
      checkNumber: 'CH-001',
      paidOn: '2026-12-06',
    },
    {
      id: 4,
      reference: 'ISZ-004',
      description: 'Plateforme lourde',
      tonnage: 9,
      vehicleType: 'Remorque',
      amountDue: 800,
      status: 'PAID',
      createdOn: '2026-12-05',
      deliveryDriver: 'Nader',
      deliveredOn: '2026-12-07',
      checkId: 8,
      checkNumber: 'CH-002',
      paidOn: '2026-12-08',
    },
  ];
  const check = {
    id: 7,
    checkNumber: 'CH-001',
    bankName: 'Banque STE',
    receivedOn: '2026-12-06',
    amount: 500,
    recordedBy: 'Sami',
    vehicles: [{ id: 3, reference: 'ISZ-003', amount: 500 }],
  };
  const dashboard: IsuzuDashboard = {
    analytics: {
      inYardCount: 1,
      deliveredUnpaidCount: 1,
      deliveredUnpaidAmount: 425.5,
      checksReceivedInPeriod: 1,
      amountCollectedInPeriod: 500,
      outstandingAmount: 1175.5,
    },
    vehicles,
    checks: [check],
  };
  const invoice: IsuzuInvoice = {
    companyName: 'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE',
    billNumber: 'ISUZU-ISZ-003',
    vehicleReference: 'ISZ-003',
    description: 'Plateforme',
    tonnage: 6,
    vehicleType: 'Camion',
    amount: 500,
    paidOn: '2026-12-06',
    checkNumber: 'CH-001',
    bankName: 'Banque STE',
    deliveryDriver: 'Sami',
    deliveredOn: '2026-12-05',
  };
  const secondInvoice: IsuzuInvoice = {
    ...invoice,
    billNumber: 'ISUZU-ISZ-004',
    vehicleReference: 'ISZ-004',
    description: 'Plateforme lourde',
    tonnage: 9,
    vehicleType: 'Remorque',
    amount: 800,
    paidOn: '2026-12-08',
    checkNumber: 'CH-002',
    bankName: 'Banque Test',
    deliveryDriver: 'Nader',
    deliveredOn: '2026-12-07',
  };

  return {
    getDashboard: vi.fn(async () => dashboard),
    dashboard,
    invoice,
    createVehicle: vi.fn(async () => vehicles[0]),
    recordDelivery: vi.fn(async () => vehicles[1]),
    receiveCheck: vi.fn(async (request: { checkNumber: string }) => ({
      ...check,
      checkNumber: request.checkNumber,
    })),
    getInvoice: vi.fn(async (vehicleId: number) => vehicleId === 3 ? invoice : secondInvoice),
  };
}
