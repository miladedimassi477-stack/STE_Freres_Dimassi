import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  CarrierDevis,
  GeneralDevis,
  PlateauCarrier,
  PlateauDashboard,
  PlateauSpecialApi,
} from './plateau-special-api.service';
import { PlateauSpecial } from './plateau-special';

describe('PlateauSpecial', () => {
  let fixture: ComponentFixture<PlateauSpecial>;
  let api: ReturnType<typeof createApiMock>;
  let carrierDialog: HTMLDialogElement;
  let deliveryDialog: HTMLDialogElement;
  let paymentDialog: HTMLDialogElement;
  let devisDialog: HTMLDialogElement;
  let carrierDevisDialog: HTMLDialogElement;

  beforeEach(async () => {
    window.localStorage.clear();
    api = createApiMock();
    await TestBed.configureTestingModule({
      imports: [PlateauSpecial],
      providers: [{ provide: PlateauSpecialApi, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(PlateauSpecial);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    carrierDialog = dialogWithMockedControls('carrier-dialog');
    deliveryDialog = dialogWithMockedControls('delivery-dialog');
    paymentDialog = dialogWithMockedControls('payment-dialog');
    devisDialog = dialogWithMockedControls('devis-dialog');
    carrierDevisDialog = dialogWithMockedControls('carrier-devis-dialog');
  });

  it('loads persisted dossier data and filters the list by status', async () => {
    const element = fixture.nativeElement as HTMLElement;
    api.getDashboard.mockResolvedValue(
      dashboardWith([
        carrier({ id: 1, reference: 'PS-2026-014', status: 'IN_PROGRESS' }),
        carrier({ id: 2, reference: 'PS-2026-015', status: 'DELIVERED' }),
      ]),
    );

    element.querySelector<HTMLButtonElement>('.plateau-table-footer button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.getDashboard).toHaveBeenCalledTimes(2);
    expect(element.textContent).toContain('PS-2026-014');
    expect(element.textContent).toContain('PS-2026-015');

    element.querySelectorAll<HTMLButtonElement>('.plateau-filter-chip')[2].click();
    fixture.detectChanges();
    expect(element.textContent).toContain('PS-2026-015');
    expect(element.textContent).not.toContain('PS-2026-014');
  });

  it('searches Plateau dossiers by owner name or phone digits', async () => {
    const owners = [
      carrier({
        id: 2,
        reference: 'PS-2026-002',
        clientName: 'Maha Ben Salem',
        clientPhone: '+216 25 123 456',
      }),
      carrier({
        id: 3,
        reference: 'PS-2026-003',
        clientName: 'Ali Trabelsi',
        clientPhone: '98 765 432',
      }),
    ];
    api.getDashboard.mockResolvedValue(dashboardWith(owners));
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('.plateau-table-footer button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const search = element.querySelector<HTMLInputElement>('.plateau-search input')!;
    search.value = 'maha';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(element.querySelectorAll('.plateau-table tbody tr')).toHaveLength(1);
    expect(element.querySelector('.plateau-table tbody')?.textContent).toContain('PS-2026-002');

    search.value = '25123456';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(element.querySelectorAll('.plateau-table tbody tr')).toHaveLength(1);
    expect(element.querySelector('.plateau-table tbody')?.textContent).toContain('PS-2026-002');

    search.value = '987654';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(element.querySelectorAll('.plateau-table tbody tr')).toHaveLength(1);
    expect(element.querySelector('.plateau-table tbody')?.textContent).toContain('PS-2026-003');
  });

  it('creates a carrier dossier using the filled form and refreshes the dashboard', async () => {
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('[aria-controls="carrier-dialog"]')!.click();
    setField(carrierDialog, 'carrierClient', 'Entreprise Ben Salem');
    setField(carrierDialog, 'carrierWidth', '2.5');
    setField(carrierDialog, 'carrierHeight', '3.8');
    setField(carrierDialog, 'carrierPrice', '18500');
    setField(carrierDialog, 'carrierAdvance', '3500');
    setField(carrierDialog, 'carrierDescription', 'Plateau extensible');
    fixture.detectChanges();

    carrierDialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.createCarrier).toHaveBeenCalledWith(
      expect.objectContaining({
        reference: null,
        clientName: 'Entreprise Ben Salem',
        widthMeters: 2.5,
        heightMeters: 3.8,
        amountDue: 18500,
        advanceAmount: 3500,
        description: 'Plateau extensible',
      }),
    );
    expect(api.getDashboard).toHaveBeenCalledTimes(2);
    expect(carrierDialog.close).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('a été enregistré');
    expect(fixture.nativeElement.textContent).toContain('PS-2026-001');
  });

  it('deletes an in-fabrication dossier after confirmation', async () => {
    const target = carrier({ id: 9, reference: 'PS-2026-009', status: 'IN_PROGRESS' });
    api.getDashboard
      .mockResolvedValueOnce(dashboardWith([target]))
      .mockResolvedValueOnce(dashboardWith([]));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('.plateau-table-footer button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.plateau-row-delete')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.deleteCarrier).toHaveBeenCalledWith(target.id);
    expect(element.querySelector('.plateau-table tbody')?.textContent).not.toContain(
      target.reference,
    );
  });

  it('records a full payment then loads the paid carrier devis', async () => {
    const deliveredCarrier = carrier({
      id: 7,
      status: 'DELIVERED',
      amountDue: 12800,
      balanceDue: 12800,
    });
    const paidCarrier = carrier({
      ...deliveredCarrier,
      status: 'PAID',
      paidOn: '2026-12-10',
      paymentMethod: 'BANK',
      balanceDue: 0,
      invoiceNumber: 'DEV-PS-2026-007',
    });
    api.getDashboard.mockResolvedValue(dashboardWith([deliveredCarrier]));
    api.recordPayment.mockResolvedValue(paidCarrier);
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('.plateau-table-footer button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.plateau-row-pay')!.click();
    expect(paymentDialog.showModal).toHaveBeenCalledOnce();
    fixture.detectChanges();
    const poolSelect = paymentDialog.querySelector<HTMLSelectElement>('[name="paymentPool"]')!;
    poolSelect.value = 'BANK';
    poolSelect.dispatchEvent(new Event('change', { bubbles: true }));
    paymentDialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.recordPayment).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        amount: 12800,
        pool: 'BANK',
      }),
    );
    expect(api.getCarrierDevis).toHaveBeenCalledWith(7);
    expect(carrierDevisDialog.showModal).toHaveBeenCalledOnce();
    expect(carrierDevisDialog.textContent).toContain('DEVIS ACQUITTÉ');
    expect(carrierDevisDialog.textContent).toContain('DEVIS N°');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierSellerAddress"]')?.value,
    ).toBe('Rue Khaireddine Bacha, Moknine 5050');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierSellerTaxId"]')?.value,
    ).toBe('1684241Z/AM/000');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierSellerRib"]')?.value,
    ).toBe('07042009010110152322');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierSellerPhone"]')?.value,
    ).toBe('24465039/73476153');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierSellerEmail"]')?.value,
    ).toBe('sidloucif2050@gmail.com');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierClientName"]')?.value,
    ).toBe('I.M.M');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierClientTaxId"]')?.value,
    ).toBe('0014159/X/A/M/000');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierClientPhone"]')?.value,
    ).toBe('71940514');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierClientPostalCode"]')?.value,
    ).toBe('2035');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierClientFax"]')?.value,
    ).toBe('71941393');
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierClientEmail"]')?.value,
    ).toBe('contact-afrique-auto@gent.tn');
    expect(carrierDevisDialog.querySelector('[name="carrierSellerAddress"]')).not.toBeNull();
    expect(carrierDevisDialog.querySelector('[name="carrierClientTaxId"]')).not.toBeNull();
    expect(carrierDevisDialog.querySelector('[name="carrierFodecRate"]')).not.toBeNull();
    expect(carrierDevisDialog.querySelector('[name="carrierVatRate"]')).not.toBeNull();
    expect(carrierDevisDialog.querySelector('[name="carrierNotes"]')).not.toBeNull();
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierItemUnitPrice"]')?.value,
    ).toBe('18500');

    setField(carrierDevisDialog, 'carrierItemUnitPrice', '1000');
    setField(carrierDevisDialog, 'carrierClientTaxId', '12345678');
    setField(carrierDevisDialog, 'carrierNotes', 'Garantie un an');
    fixture.detectChanges();
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierItemTotalBeforeTax"]')
        ?.value,
    ).toBe(
      new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(
        1000 / (1.01 * 1.19),
      ),
    );
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierTotalVat"]')?.value,
    ).toBe(
      new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(
        159.664,
      ),
    );
    expect(
      carrierDevisDialog.querySelector<HTMLInputElement>('[name="carrierTotalIncludingTax"]')?.value,
    ).toBe(
      new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(
        1000,
      ),
    );
    expect(
      carrierDevisDialog.querySelector<HTMLTextAreaElement>('[name="carrierAmountInWords"]')?.value,
    ).toBe('Mille dinars tunisiens');
    carrierDevisDialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    expect(print).toHaveBeenCalledOnce();
    expect(document.body.classList.contains('plateau-devis-print-mode')).toBe(true);
    window.dispatchEvent(new Event('afterprint'));
    expect(document.body.classList.contains('plateau-devis-print-mode')).toBe(false);
    print.mockRestore();
  });

  it('persists a general devis with server totals before printing', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    element.querySelector<HTMLButtonElement>('[aria-controls="devis-dialog"]')!.click();
    setField(devisDialog, 'devisClientName', 'Client Test');
    setField(devisDialog, 'itemDescription', 'Fabrication métallique');
    setField(devisDialog, 'itemUnitPrice', '1000');
    fixture.detectChanges();
    expect(
      devisDialog.querySelector<HTMLInputElement>('[name="itemTotalBeforeTax"]')?.value,
    ).toBe(
      new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(
        1000 / (1.01 * 1.19),
      ),
    );

    devisDialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.createGeneralDevis).toHaveBeenCalledWith(
      expect.objectContaining({
        clientName: 'Client Test',
        itemDescription: 'Fabrication métallique',
        unitPrice: 1000,
        devisDate: expect.any(String),
        amountInWords: 'Mille dinars tunisiens',
      }),
    );
    expect(devisDialog.querySelector<HTMLTextAreaElement>('[name="amountInWords"]')?.value).toBe(
      'Mille deux cent un dinars tunisiens et neuf cents millimes',
    );
    expect(print).toHaveBeenCalledOnce();
    expect(document.body.classList.contains('plateau-devis-print-mode')).toBe(true);

    window.dispatchEvent(new Event('afterprint'));
    expect(document.body.classList.contains('plateau-devis-print-mode')).toBe(false);
    print.mockRestore();
  });

  it('opens the carrier form with dimensions and requirements fields', () => {
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLButtonElement>('[aria-controls="carrier-dialog"]')!.click();

    expect(carrierDialog.showModal).toHaveBeenCalledOnce();
    expect(carrierDialog.querySelector('[name="carrierLength"]')).not.toBeNull();
    expect(carrierDialog.querySelector('[name="carrierWidth"]')).not.toBeNull();
    expect(carrierDialog.querySelector('[name="carrierHeight"]')).not.toBeNull();
    expect(carrierDialog.querySelector('[name="carrierDescription"]')).not.toBeNull();
    expect(
      carrierDialog.querySelector<HTMLInputElement>('[name="carrierReference"]')?.readOnly,
    ).toBe(true);
    expect(carrierDialog.querySelector('[name="carrierType"]')).toBeNull();
    expect(carrierDialog.querySelector('[name="carrierAddress"]')).toBeNull();
  });

  it('opens the general devis with a default date and calculated totals', async () => {
    const element = fixture.nativeElement as HTMLElement;

    element.querySelector<HTMLButtonElement>('[aria-controls="devis-dialog"]')!.click();

    expect(devisDialog.showModal).toHaveBeenCalledOnce();
    expect(devisDialog.querySelector('[name="devisNumber"]')).not.toBeNull();
    expect(
      devisDialog.querySelector<HTMLInputElement>('[name="devisNumber"]')?.value,
    ).toMatch(/^\d{8}$/);
    const devisDate = devisDialog.querySelector<HTMLInputElement>('[name="devisDate"]')!;
    const today = new Date();
    const expectedDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    expect(devisDate.value).toBe(expectedDate);
    devisDate.value = '2027-01-15';
    devisDate.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(devisDate.value).toBe('2027-01-15');
    expect(
      devisDialog.querySelector<HTMLInputElement>('[name="devisNumber"]')?.value,
    ).toBe('20270101');
    expect(devisDialog.textContent).toContain('DEVIS N°');
    expect(devisDialog.querySelector<HTMLInputElement>('[name="sellerAddress"]')?.value).toBe(
      'Rue Khaireddine Bacha, Moknine 5050',
    );
    expect(devisDialog.querySelector<HTMLInputElement>('[name="sellerTaxId"]')?.value).toBe(
      '1684241Z/AM/000',
    );
    expect(devisDialog.querySelector<HTMLInputElement>('[name="sellerRib"]')?.value).toBe(
      '07042009010110152322',
    );
    expect(devisDialog.querySelector<HTMLInputElement>('[name="sellerPhone"]')?.value).toBe(
      '24465039/73476153',
    );
    expect(devisDialog.querySelector<HTMLInputElement>('[name="sellerEmail"]')?.value).toBe(
      'sidloucif2050@gmail.com',
    );
    expect(devisDialog.querySelector('[name="devisClientName"]')).not.toBeNull();
    expect(
      devisDialog.querySelector<HTMLInputElement>('[name="devisClientName"]')?.value,
    ).toBe('I.M.M');
    expect(
      devisDialog.querySelector<HTMLInputElement>('[name="devisClientTaxId"]')?.value,
    ).toBe('0014159/X/A/M/000');
    expect(
      devisDialog.querySelector<HTMLInputElement>('[name="devisClientEmail"]')?.value,
    ).toBe('contact-afrique-auto@gent.tn');
    expect(
      devisDialog.querySelector<HTMLInputElement>('[name="devisClientCity"]')?.value,
    ).toBe('Tunis');
    expect(
      devisDialog.querySelector<HTMLInputElement>('[name="devisClientFax"]')?.value,
    ).toBe('71941393');
    expect(devisDialog.querySelector('[name="itemDescription"]')).not.toBeNull();
    expect(devisDialog.querySelector('[name="fodecRate"]')).not.toBeNull();
    expect(devisDialog.querySelector('[name="vatRate"]')).not.toBeNull();
    expect(devisDialog.querySelector('[name="totalIncludingTax"]')).not.toBeNull();
    expect(devisDialog.querySelector('[name="amountInWords"]')).not.toBeNull();

    expect(devisDialog.querySelector<HTMLInputElement>('[name="devisDate"]')?.value).toBe(
      '2027-01-15',
    );
    expect(devisDialog.querySelector<HTMLInputElement>('[name="totalIncludingTax"]')?.value).toBe(
      '0,000',
    );

    const unitPrice = devisDialog.querySelector<HTMLInputElement>('[name="itemUnitPrice"]')!;
    unitPrice.value = '1201.9';
    unitPrice.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(devisDialog.querySelector<HTMLInputElement>('[name="totalBeforeTax"]')?.value).toBe(
      new Intl.NumberFormat('fr-FR', {
        minimumFractionDigits: 3,
        maximumFractionDigits: 3,
      }).format(1000),
    );
    expect(devisDialog.querySelector<HTMLInputElement>('[name="totalIncludingTax"]')?.value).toBe(
      '1 201,900',
    );
  });

  it('closes the carrier dialog from its close control', () => {
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('[aria-controls="carrier-dialog"]')!.click();
    fixture.detectChanges();

    carrierDialog.querySelector<HTMLButtonElement>('[aria-label="Fermer le formulaire"]')!.click();

    expect(carrierDialog.close).toHaveBeenCalledOnce();
  });
});

function createApiMock() {
  return {
    getDashboard: vi.fn<PlateauSpecialApi['getDashboard']>().mockResolvedValue(dashboardWith([])),
    createCarrier: vi.fn<PlateauSpecialApi['createCarrier']>().mockResolvedValue(carrier()),
    deleteCarrier: vi.fn<PlateauSpecialApi['deleteCarrier']>().mockResolvedValue(undefined),
    recordDelivery: vi.fn<PlateauSpecialApi['recordDelivery']>().mockResolvedValue(carrier()),
    recordPayment: vi.fn<PlateauSpecialApi['recordPayment']>().mockResolvedValue(carrier()),
    getCarrierDevis: vi
      .fn<PlateauSpecialApi['getCarrierDevis']>()
      .mockResolvedValue(carrierDevis()),
    createGeneralDevis: vi
      .fn<PlateauSpecialApi['createGeneralDevis']>()
      .mockResolvedValue(generalDevis()),
  };
}

function dashboardWith(carriers: PlateauCarrier[]): PlateauDashboard {
  return {
    summary: {
      totalCount: carriers.length,
      inProgressCount: carriers.filter((item) => item.status === 'IN_PROGRESS').length,
      deliveredUnpaidCount: carriers.filter((item) => item.status === 'DELIVERED').length,
      deliveredUnpaidAmount: carriers
        .filter((item) => item.status === 'DELIVERED')
        .reduce((sum, item) => sum + item.balanceDue, 0),
      paidCount: carriers.filter((item) => item.status === 'PAID').length,
    },
    carriers,
  };
}

function carrier(overrides: Partial<PlateauCarrier> = {}): PlateauCarrier {
  return {
    id: 1,
    reference: 'PS-2026-001',
    clientName: 'Client Test',
    clientPhone: null,
    destination: 'Moknine',
    lengthMeters: 12,
    widthMeters: 2.5,
    heightMeters: 3.8,
    amountDue: 18500,
    advanceAmount: 0,
    balanceDue: 18500,
    desiredDeliveryOn: null,
    description: 'Plateau spécial',
    status: 'IN_PROGRESS',
    createdOn: '2026-12-10',
    deliveredOn: null,
    paidOn: null,
    paymentMethod: null,
    paymentReference: null,
    invoiceNumber: null,
    ...overrides,
  };
}

function carrierDevis(): CarrierDevis {
  return {
    companyName: 'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE',
    documentTitle: 'DEVIS ACQUITTÉ',
    invoiceNumber: 'DEV-PS-2026-001',
    reference: 'PS-2026-001',
    clientName: 'Client Test',
    clientPhone: null,
    destination: 'Moknine',
    lengthMeters: 12,
    widthMeters: 2.5,
    heightMeters: 3.8,
    description: 'Plateau spécial',
    amount: 18500,
    advanceAmount: 0,
    deliveredOn: '2026-12-09',
    paidOn: '2026-12-10',
    paymentMethod: 'BUREAU',
    paymentReference: null,
  };
}

function generalDevis(): GeneralDevis {
  return {
    id: 1,
    devisNumber: 'DEV-2026-000001',
    devisDate: '2026-12-10',
    sellerAddress: 'Moknine',
    sellerTaxId: null,
    sellerRib: null,
    clientName: 'Client Test',
    clientTaxId: null,
    clientAddress: null,
    itemReference: null,
    itemDescription: 'Fabrication métallique',
    quantity: 1,
    unitPrice: 1000,
    fodecRate: 1,
    vatRate: 19,
    totalHt: 1000,
    totalFodec: 10,
    totalHtva: 1010,
    totalVat: 191.9,
    totalTtc: 1201.9,
    amountInWords: null,
    notes: null,
  };
}

function setField(dialog: HTMLDialogElement, name: string, value: string): void {
  const field = dialog.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`)!;
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

function dialogWithMockedControls(id: string): HTMLDialogElement {
  const dialog = document.querySelector<HTMLDialogElement>(`#${id}`)!;
  dialog.showModal = vi.fn(() => dialog.setAttribute('open', ''));
  dialog.close = vi.fn(() => dialog.removeAttribute('open'));
  return dialog;
}
