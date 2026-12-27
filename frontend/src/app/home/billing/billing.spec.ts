import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CLIENT_BILLING_DEFAULTS } from '../client-billing-defaults';
import { vi } from 'vitest';
import { IsuzuApi, IsuzuDashboard } from '../isuzu/isuzu-api.service';
import { Billing } from './billing';

describe('Billing', () => {
  let fixture: ComponentFixture<Billing>;

  beforeEach(async () => {
    window.localStorage.clear();
    const dashboard: IsuzuDashboard = {
      analytics: {
        inYardCount: 1,
        deliveredUnpaidCount: 0,
        checksReceivedInPeriod: 0,
        amountCollectedInPeriod: 0,
        outstandingAmount: 0,
      },
      vehicles: [
        {
          id: 11,
          reference: 'ISZ-9001',
          description: 'Plateforme',
          tonnage: 8,
          vehicleType: 'Camion',
          amountDue: 1000,
          status: 'IN_YARD',
          createdOn: '2026-12-01',
          deliveryDriver: null,
          deliveredOn: null,
          checkId: null,
          checkNumber: null,
          paidOn: null,
        },
      ],
      checks: [],
    };
    await TestBed.configureTestingModule({
      imports: [Billing],
      providers: [
        {
          provide: IsuzuApi,
          useValue: { getDashboard: vi.fn(async () => dashboard) },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(Billing);
    fixture.detectChanges();
  });

  afterEach(() => {
    document.body.classList.remove('print-report-mode');
    document.querySelector('#billing-print-sheet')?.classList.remove('print-report-active');
  });

  it('starts with blank client details and the company billing defaults', () => {
    const element = fixture.nativeElement as HTMLElement;
    for (const field of [
      'clientCode',
      'clientName',
      'clientTaxId',
      'clientAddress',
      'clientPostalCode',
      'clientCity',
      'clientCountry',
      'clientPhone',
      'clientFax',
      'clientEmail',
    ]) {
      expect(element.querySelector<HTMLInputElement>(`[name="${field}"]`)?.value).toBe('');
    }
    expect(element.querySelector<HTMLSelectElement>('[name="clientSource"]')?.value).toBe('OTHER');
    expect(element.querySelector('.billing-paper')?.textContent).toContain(
      '07042009010110152322',
    );
    expect(element.querySelector('.invoice-kind strong')?.textContent).toBe('DEVIS');
    expect(element.querySelector<HTMLInputElement>('[name="lineUnit0"]')?.value).toBe('Espèce');
    expect(element.querySelector('.invoice-items')?.textContent).toContain('Espèce');
  });

  it('prefills Isuzu client details and clears them when Autre is selected', () => {
    const element = fixture.nativeElement as HTMLElement;
    const selector = element.querySelector<HTMLSelectElement>('[name="clientSource"]')!;

    selector.value = 'ISUZU';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    for (const [field, expected] of Object.entries(CLIENT_BILLING_DEFAULTS)) {
      expect(element.querySelector<HTMLInputElement>(`[name="${field}"]`)?.value).toBe(expected);
    }
    expect(element.querySelector('.invoice-client-card h3')?.textContent).toBe(
      CLIENT_BILLING_DEFAULTS.clientName,
    );

    selector.value = 'OTHER';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    for (const field of Object.keys(CLIENT_BILLING_DEFAULTS)) {
      expect(element.querySelector<HTMLInputElement>(`[name="${field}"]`)?.value).toBe('');
    }
    expect(element.querySelector('.invoice-client-card h3')?.textContent).toBe('Client à renseigner');
  });

  it('generates monthly document numbers with a separate sequence for each document type', () => {
    const element = fixture.nativeElement as HTMLElement;
    const dateInput = element.querySelector<HTMLInputElement>('[name="documentDate"]')!;
    const numberInput = element.querySelector<HTMLInputElement>('[name="documentNumber"]')!;
    const typeSelect = element.querySelector<HTMLSelectElement>('[name="documentType"]')!;
    const month = dateInput.value.replaceAll('-', '').slice(0, 6);

    expect(numberInput.value).toBe(`${month}01`);

    typeSelect.value = 'FACTURE';
    typeSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(numberInput.value).toBe(`${month}01`);

    typeSelect.value = 'DEVIS';
    typeSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(numberInput.value).toBe(`${month}02`);

    dateInput.value = '2027-01-15';
    dateInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(numberInput.value).toBe('20270101');
  });

  it('uses the same bill preview for a facture with only its title changed', () => {
    const element = fixture.nativeElement as HTMLElement;
    const selector = element.querySelector<HTMLSelectElement>('[name="documentType"]')!;
    selector.value = 'FACTURE';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(element.querySelector('.invoice-kind strong')?.textContent).toBe('FACTURE');
    expect(element.querySelector('.invoice-items')).not.toBeNull();
    expect(element.querySelector('.invoice-totals')).not.toBeNull();
    expect(element.querySelector('.invoice-client-card h3')?.textContent).toBe('Client à renseigner');

    selector.value = 'BON_DE_LIVRAISON';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(element.querySelector('.invoice-kind strong')?.textContent).toBe(
      'BON DE LIVRAISON',
    );
    expect(element.querySelector('.invoice-items')).not.toBeNull();
  });

  it('shows editable delivery details in the delivery note printout', () => {
    const element = fixture.nativeElement as HTMLElement;
    const selector = element.querySelector<HTMLSelectElement>('[name="documentType"]')!;
    selector.value = 'BON_DE_LIVRAISON';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const clientSelector = element.querySelector<HTMLSelectElement>('[name="clientSource"]')!;
    clientSelector.value = 'ISUZU';
    clientSelector.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(element.querySelector('.invoice-client-card')?.textContent).toContain(
      CLIENT_BILLING_DEFAULTS.clientEmail,
    );

    const driver = element.querySelector<HTMLInputElement>('[name="deliveryDriver0"]')!;
    driver.value = 'H';
    driver.dispatchEvent(new Event('input'));
    const deliveryDate = element.querySelector<HTMLInputElement>('[name="deliveredOn0"]')!;
    deliveryDate.value = '2026-12-21';
    deliveryDate.dispatchEvent(new Event('input'));
    const check = element.querySelector<HTMLInputElement>('[name="checkNumber0"]')!;
    check.value = 'CH-001';
    check.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const deliveryTable = element.querySelector('.invoice-delivery-table');
    expect(deliveryTable?.textContent).toContain('H');
    expect(deliveryTable?.textContent).toContain('21 déc. 2026');
    expect(deliveryTable?.textContent).toContain('CH-001');
    expect(element.querySelector('.invoice-kind')?.textContent).not.toContain('À ENCAISSER');
    expect(element.querySelector('.invoice-tax-summary')?.textContent).toContain('Remise articles');
    expect(element.querySelector('.invoice-totals')?.textContent).toContain('Timbre fiscal');
  });

  it('creates an editable carossage certificate linked to an ISUZU product', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const documentType = element.querySelector<HTMLSelectElement>('[name="documentType"]')!;
    documentType.value = 'CAROSSAGE';
    documentType.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const vehicleSelector = element.querySelector<HTMLSelectElement>(
      '[name="carrossageVehicle"]',
    )!;
    vehicleSelector.value = '11';
    vehicleSelector.dispatchEvent(new Event('change'));
    const model = element.querySelector<HTMLInputElement>('[name="carrossage-vehicleModel"]')!;
    const chassis = element.querySelector<HTMLInputElement>('[name="carrossage-chassisNumber"]')!;
    const owner = element.querySelector<HTMLInputElement>('[name="carrossage-ownerName"]')!;
    model.value = 'Camion plateau';
    model.dispatchEvent(new Event('input'));
    owner.value = 'Société Exemple';
    owner.dispatchEvent(new Event('input'));
    const safety = element.querySelector<HTMLInputElement>(
      '[name="carrossage-safety-frontRearBumpers"]',
    )!;
    safety.checked = true;
    safety.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const printSheet = element.querySelector<HTMLElement>('#carrossage-print-sheet')!;
    expect(vehicleSelector.options).toHaveLength(2);
    expect(chassis.value).toBe('ISZ-9001');
    expect(printSheet.textContent).toContain('CERTIFICAT DE MONTAGE DE CARROSSERIE');
    expect(printSheet.textContent).toContain('Société Exemple');
    expect(printSheet.textContent).toContain('ISZ-9001');
    expect(printSheet.querySelector('.carrossage-check-selected')).not.toBeNull();
    expect(printSheet.querySelectorAll('.carrossage-print-section')).toHaveLength(5);
    expect(printSheet.textContent).toContain('تجهيزات السلامة');

    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    element.querySelector<HTMLButtonElement>('.billing-primary-button')!.click();
    expect(print).toHaveBeenCalledOnce();
    expect(printSheet.classList.contains('print-report-active')).toBe(true);
    window.dispatchEvent(new Event('afterprint'));
    print.mockRestore();
  });

  it('lets the user add and remove item rows without removing the last row', () => {
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('.billing-secondary-button')!.click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.billing-line-editor')).toHaveLength(2);

    element.querySelector<HTMLButtonElement>('[aria-label="Supprimer la ligne 2"]')!.click();
    fixture.detectChanges();
    expect(element.querySelectorAll('.billing-line-editor')).toHaveLength(1);
    expect(
      element.querySelector<HTMLButtonElement>('[aria-label="Supprimer la ligne 1"]')?.disabled,
    ).toBe(true);
  });

  it('recalculates totals from edited line values', () => {
    const element = fixture.nativeElement as HTMLElement;
    const quantity = element.querySelector<HTMLInputElement>('[name="lineQuantity0"]')!;
    const unitPrice = element.querySelector<HTMLInputElement>('[name="lineUnitPrice0"]')!;
    quantity.value = '2';
    quantity.dispatchEvent(new Event('input'));
    unitPrice.value = '100';
    unitPrice.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(element.querySelector('.invoice-grand-total')?.textContent).toContain('200,000');
    expect(element.querySelector('.invoice-amount-words')?.textContent).toContain(
      'Deux cents dinars tunisiens',
    );
  });

  it('prints only the document preview', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('.billing-primary-button')!.click();

    expect(print).toHaveBeenCalledOnce();
    expect(document.body.classList.contains('print-report-mode')).toBe(true);
    expect(element.querySelector('#billing-print-sheet')?.classList.contains('print-report-active'))
      .toBe(true);
    expect(element.querySelector('#billing-print-sheet')?.classList.contains('isuzu-printable-bill'))
      .toBe(true);

    window.dispatchEvent(new Event('afterprint'));
    expect(document.body.classList.contains('print-report-mode')).toBe(false);
    print.mockRestore();
  });

  it('prints blank templates for each document type without changing the current draft', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const element = fixture.nativeElement as HTMLElement;
    const documentType = element.querySelector<HTMLSelectElement>('[name="documentType"]')!;
    const documentNumber = element.querySelector<HTMLInputElement>('[name="documentNumber"]')!;
    const originalNumber = documentNumber.value;
    const blankPrintButtons = element.querySelectorAll<HTMLButtonElement>(
      '.billing-blank-print-actions button',
    );
    const expectedTitles = ['DEVIS', 'FACTURE', 'BON DE LIVRAISON'];

    expect(blankPrintButtons).toHaveLength(3);
    for (const [index, button] of [...blankPrintButtons].entries()) {
      button.click();
      fixture.detectChanges();

      expect(element.querySelector('.invoice-kind strong')?.textContent).toBe(expectedTitles[index]);
      expect(element.querySelectorAll('.invoice-items tbody tr')).toHaveLength(0);
      expect(element.querySelectorAll('.invoice-delivery-table tbody tr')).toHaveLength(0);
      expect(document.querySelector('.invoice-items tbody tr')).toBeNull();
      expect(documentNumber.value).toBe('');
      expect(print).toHaveBeenCalledTimes(index + 1);

      window.dispatchEvent(new Event('afterprint'));
      fixture.detectChanges();
      expect(documentType.value).toBe('DEVIS');
      expect(documentNumber.value).toBe(originalNumber);
      expect(element.querySelectorAll('.invoice-items tbody tr')).toHaveLength(1);
    }

    print.mockRestore();
  });
});
