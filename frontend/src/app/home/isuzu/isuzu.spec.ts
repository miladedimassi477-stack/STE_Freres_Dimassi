import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { Isuzu } from './isuzu';
import {
  IsuzuApi,
  IsuzuDashboard,
  IsuzuDocumentDetailsUpdate,
  IsuzuInvoice,
  IsuzuVehicle,
} from './isuzu-api.service';

describe('Isuzu', () => {
  let fixture: ComponentFixture<Isuzu>;
  let api: ReturnType<typeof createApi>;

  beforeEach(async () => {
    window.localStorage.clear();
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
    expect(element.querySelector('.isuzu-kpi-grid')?.textContent).toContain(
      'En attente de paiement',
    );
    expect(element.querySelector('.isuzu-kpi-grid')?.textContent).toContain('Encaissé ce mois');
    expect(element.querySelector('.isuzu-kpi-grid')?.textContent).not.toContain('Véhicules payés');
    expect(element.textContent).toContain('2');
    expect(element.textContent).toContain('CH-001');
    expect(element.querySelector('.isuzu-vehicle-panel')).not.toBeNull();
    expect(element.querySelector('.isuzu-vehicle-panel')?.textContent).toContain('N° châssis');
    expect(element.querySelector('.isuzu-check-history')?.textContent).toContain('N° document');
    expect(element.querySelector('.isuzu-check-history')?.textContent).toContain('20261203');
    expect(element.querySelector('.isuzu-vehicle-panel')?.textContent).toContain('Camion');
    expect(element.querySelector('.isuzu-vehicle-panel')?.textContent).toContain('12 t');
    expect(element.querySelector('.isuzu-check-panel')).not.toBeNull();
    expect(element.textContent).toContain('Ajouter un produit');
    expect(element.textContent).toContain('Ajouter un chèque');
    expect(element.querySelectorAll('.isuzu-button-document-delivery')).toHaveLength(3);
    expect(element.querySelector('.isuzu-preview-notice')).toBeNull();
    expect(element.querySelector('dialog.isuzu-invoice-dialog')?.hasAttribute('open')).toBe(false);
  });

  it('shows product lifecycle counts and confirmed exits by month in analytics', () => {
    api.dashboard.vehicles.push({
      id: 5,
      reference: 'ISZ-005',
      documentCode: 'ISZ-000005',
      documentNumber: '20261101',
      unit: 'pec',
      description: 'Plateforme compacte',
      tonnage: 5,
      vehicleType: 'Camion',
      amountDue: 300,
      status: 'PAID',
      createdOn: '2026-11-02',
      deliveryDriver: 'Zied',
      deliveredOn: '2026-11-06',
      checkId: 9,
      checkNumber: 'CH-000',
      paidOn: '2026-11-08',
    });
    fixture.componentRef.setInput('analyticsOnly', true);
    fixture.componentRef.setInput('analyticsMonth', '2026-12');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const deliveredCount = element.querySelector('.isuzu-kpi-products-out strong');
    expect(element.querySelectorAll('.isuzu-kpi-grid > .isuzu-kpi')).toHaveLength(6);
    expect(
      [...element.querySelectorAll('.isuzu-kpi-group-heading')].map((heading) =>
        heading.textContent?.trim(),
      ),
    ).toEqual(['ÉTAT DES PRODUITS', 'SUIVI DES PAIEMENTS']);
    expect(element.querySelector('.isuzu-kpi-yard')?.textContent).toContain('En fabrication');
    expect(element.querySelector('.isuzu-kpi-yard strong')?.textContent).toContain('1');
    expect(deliveredCount?.textContent).toContain('4');
    const unpaidProducts = element.querySelector('.isuzu-kpi-unpaid-products');
    expect(unpaidProducts?.textContent).toContain('Produits non payés');
    expect(unpaidProducts?.querySelector('strong')?.textContent).toContain('1');
    expect(element.querySelector('.isuzu-kpi-delivered')?.textContent).not.toContain(
      'Produits non payés',
    );
    expect(element.querySelector('#isuzu-frequency-title')?.textContent).toContain(
      'Produits confirmés sortis par mois',
    );
    expect(element.querySelector('.isuzu-product-frequency-heading > span')?.textContent).toContain(
      '2026',
    );

    const monthRows = element.querySelectorAll<HTMLTableRowElement>(
      '.isuzu-product-frequency-table tbody tr',
    );
    expect(monthRows).toHaveLength(12);
    const november = element.querySelector<HTMLTableRowElement>(
      '.isuzu-product-frequency-table tbody tr[data-month="2026-11"]',
    );
    const december = element.querySelector<HTMLTableRowElement>(
      '.isuzu-product-frequency-table tbody tr[data-month="2026-12"]',
    );
    expect(november?.querySelector('.isuzu-product-frequency-count')?.textContent).toBe('1');
    expect(december?.querySelector('.isuzu-product-frequency-count')?.textContent).toBe('3');
    expect(element.querySelector('.isuzu-product-frequency-table')?.textContent).not.toContain(
      'Payés',
    );
  });

  it('filters vehicles by a partial, case-insensitive series number', () => {
    const element = fixture.nativeElement as HTMLElement;
    const search = element.querySelector<HTMLInputElement>('.isuzu-vehicle-search input')!;

    search.value = 'isz-002';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    const rows = element.querySelectorAll('.isuzu-vehicle-panel .isuzu-table tbody tr');
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('ISZ-002');
    expect(rows[0].textContent).toContain('N° document : 20261202');
    expect(element.querySelector('.isuzu-vehicle-panel thead')?.textContent).toContain('N° châssis');
    expect(element.querySelector<HTMLInputElement>('.isuzu-vehicle-search input')?.placeholder)
      .toContain('N° d’ordre');
    expect(rows[0].textContent).not.toContain('ISZ-001');
    expect(element.querySelector('.isuzu-vehicle-search-count')?.textContent).toContain('1 produit');

    search.value = '20261202';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(element.querySelectorAll('.isuzu-vehicle-panel .isuzu-table tbody tr')).toHaveLength(1);
    expect(element.querySelector('.isuzu-vehicle-panel tbody')?.textContent).toContain('ISZ-002');
  });

  it('orders products by state and filters the list by state', async () => {
    const vehicles = [...api.dashboard.vehicles].reverse();
    api.getDashboard.mockResolvedValue({ ...api.dashboard, vehicles });
    fixture.destroy();
    fixture = TestBed.createComponent(Isuzu);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const rows = () =>
      [...element.querySelectorAll<HTMLTableRowElement>('.isuzu-vehicle-panel .isuzu-table tbody tr')];
    const stateFilter = element.querySelector<HTMLSelectElement>(
      '.isuzu-vehicle-status-filter select',
    )!;

    expect(rows().map((row) => row.querySelector('.isuzu-status')?.textContent?.trim())).toEqual([
      'En fabrication',
      'Livré · non payé',
      'Payé',
      'Payé',
    ]);
    expect([...stateFilter.options].map((option) => option.value)).toEqual([
      'ALL',
      'IN_YARD',
      'DELIVERED',
      'PAID',
    ]);

    stateFilter.value = 'DELIVERED';
    stateFilter.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(rows()).toHaveLength(1);
    expect(rows()[0].textContent).toContain('ISZ-002');
    expect(element.querySelector('.isuzu-vehicle-search-count')?.textContent).toContain('1 produit');

    stateFilter.value = 'PAID';
    stateFilter.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(rows().map((row) => row.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('ISZ-003'), expect.stringContaining('ISZ-004')]),
    );
    expect(rows()).toHaveLength(2);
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

  it('deletes an in-fabrication product after confirmation', async () => {
    const element = fixture.nativeElement as HTMLElement;
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const vehicle = api.dashboard.vehicles[0];

    const row = Array.from(
      element.querySelectorAll<HTMLTableRowElement>('.isuzu-vehicle-panel tbody tr'),
    ).find((candidate) => candidate.textContent?.includes(vehicle.reference));
    Array.from(row?.querySelectorAll<HTMLButtonElement>('button') ?? [])
      .find((button) => button.textContent?.trim() === 'Supprimer')
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.deleteVehicle).toHaveBeenCalledWith(vehicle.id);
    expect(api.dashboard.vehicles).not.toContain(vehicle);
  });

  it('shows delete for delivered and paid products', () => {
    const element = fixture.nativeElement as HTMLElement;
    const rows = element.querySelectorAll<HTMLTableRowElement>(
      '.isuzu-vehicle-panel tbody tr',
    );

    for (const reference of ['ISZ-002', 'ISZ-003']) {
      const row = Array.from(rows).find((candidate) =>
        candidate.textContent?.includes(reference),
      );
      expect(
        Array.from(row?.querySelectorAll<HTMLButtonElement>('button') ?? [])
          .some((button) => button.textContent?.trim() === 'Supprimer'),
      ).toBe(true);
    }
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
    expect(element.querySelector('.isuzu-allocation-list')?.textContent).toContain(
      'N° document : 20261202',
    );
    expect(element.querySelector('.isuzu-allocation-list')?.textContent).toContain(
      'Description : Plateforme',
    );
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
    vehiclePrintButton(element, 'ISZ-003').click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.getInvoice).not.toHaveBeenCalled();
    expect(element.querySelector('#isuzu-bill-title')?.textContent).toContain(
      'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE',
    );
    expect(element.querySelector('.isuzu-printable-bill')?.textContent).toContain('CH-001');
    expect(element.querySelector('.isuzu-printable-bill')?.textContent).toContain('6 t');
    expect(element.querySelector('.isuzu-printable-bill')?.textContent).toContain(
      'BON DE LIVRAISON',
    );
    expect(element.querySelector('.isuzu-printable-bill')?.textContent).toContain(
      'BON DE LIVRAISON N°',
    );
    expect(element.querySelector('.isuzu-printable-bill')?.textContent).not.toContain('FACTURE');
    const dialog = element.querySelector<HTMLDialogElement>('dialog.isuzu-invoice-dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector<HTMLInputElement>('[name="sellerAddress"]')?.value).toBe(
      'Rue Khaireddine Bacha, Moknine 5050',
    );
    expect(dialog.querySelector<HTMLInputElement>('[name="sellerTaxId"]')?.value).toBe(
      '1684241Z/AM/000',
    );
    expect(dialog.querySelector<HTMLInputElement>('[name="sellerRib"]')?.value).toBe(
      '07042009010110152322',
    );
    expect(dialog.querySelector<HTMLInputElement>('[name="sellerPhone"]')?.value).toBe(
      '24465039/73476153',
    );
    expect(dialog.querySelector<HTMLInputElement>('[name="sellerEmail"]')?.value).toBe(
      'sidloucif2050@gmail.com',
    );
    expect(element.querySelector('.invoice-seller')?.textContent).toContain('24465039/73476153');
    expect(element.querySelector('.invoice-seller')?.textContent).toContain(
      'sidloucif2050@gmail.com',
    );
    expect(element.querySelector('.invoice-seller')?.textContent).toContain(
      '07042009010110152322',
    );
    expect(dialog.querySelector<HTMLInputElement>('[name="fodecRate"]')?.value).toBe('1');
    expect(dialog.querySelector<HTMLInputElement>('[name="vatRate"]')?.value).toBe('19');
    expect(element.querySelector('.invoice-amount-words')?.textContent).toContain(
      'Cinq cents dinars tunisiens',
    );
    expect(element.querySelector('.invoice-signatures')).toBeNull();
    expect(element.querySelector('.invoice-signature-text')?.textContent).toBe(
      'Signature et cachet',
    );
    expect(dialog.querySelector<HTMLInputElement>('[name="clientName"]')?.value).toBe('I.M.M');
    expect(element.querySelector('.invoice-client-card')?.textContent).toContain(
      '0014159/X/A/M/000',
    );
    expect(element.querySelector('.invoice-client-card')?.textContent).toContain(
      'Z.I Tunis Charguia, Charguia 2',
    );
    expect(element.querySelector('.invoice-client-card')?.textContent).toContain('71940514');
    expect(element.querySelector('.invoice-client-card')?.textContent).toContain(
      'contact-afrique-auto@gent.tn',
    );

    (dialog.querySelector('.isuzu-invoice-editor .isuzu-button-secondary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog.open).toBe(false);
  });

  it('prints a delivery note for a delivered unpaid vehicle without payment details', async () => {
    const element = fixture.nativeElement as HTMLElement;
    vehiclePrintButton(element, 'ISZ-002').click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.getInvoice).not.toHaveBeenCalled();
    expect(api.receiveCheck).not.toHaveBeenCalled();
    expect(element.querySelector('.invoice-kind')?.textContent).not.toContain('À ENCAISSER');
    const paymentCells = element.querySelectorAll('.invoice-delivery-table tbody tr td');
    expect(paymentCells[3]?.textContent).toContain('—');
    expect(paymentCells[4]?.textContent).toContain('—');
    expect(paymentCells[5]?.textContent).toContain('—');
    expect(element.querySelector<HTMLDialogElement>('dialog.isuzu-invoice-dialog')?.open).toBe(true);
    expect(
      element.querySelector('.invoice-meta-row strong')?.textContent,
    ).toBe('20261202');
  });

  it('saves a changed document number for delivery notes, invoices, and quotes', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const dialog = element.querySelector<HTMLDialogElement>('dialog.isuzu-invoice-dialog')!;
    let savedUnit = 'pec';

    for (const [label, documentNumber] of [
      ['Bon de livraison', 'BL-ISZ-002'],
      ['Facture', 'FACT-ISZ-002'],
      ['Devis', 'DEVIS-ISZ-002'],
    ]) {
      vehicleDocumentButton(element, 'ISZ-002', label).click();
      fixture.detectChanges();
      await fixture.whenStable();

      const input = element.querySelector<HTMLInputElement>('input[name="documentNumber"]')!;
      expect(input.readOnly).toBe(false);
      expect(element.querySelector('.isuzu-document-details-save')).toBeNull();
      input.value = documentNumber;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const unitInput = element.querySelector<HTMLInputElement>('input[name="invoiceUnit0"]')!;
      expect(unitInput.value).toBe(savedUnit);
      unitInput.value = `unit-${label}`;
      unitInput.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.detectChanges();

      const saveButton = element.querySelector<HTMLButtonElement>('.isuzu-document-details-save')!;
      expect(saveButton.textContent).toContain('Enregistrer les modifications');
      saveButton.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api.updateDocumentDetails).toHaveBeenLastCalledWith([{
        vehicleId: 2,
        documentNumber,
        unit: `unit-${label}`,
      }]);
      expect(element.querySelector('.isuzu-document-details-save')).toBeNull();
      expect(element.querySelector('.isuzu-document-details-message')?.textContent)
        .toContain('enregistré');
      expect(element.querySelector('.invoice-meta-row strong')?.textContent).toBe(documentNumber);
      expect(vehiclePrintButton(element, 'ISZ-002').closest('tr')?.textContent)
        .toContain(`N° document : ${documentNumber}`);
      savedUnit = `unit-${label}`;
      dialog.close();
      fixture.detectChanges();
    }

    expect(api.updateDocumentDetails).toHaveBeenCalledTimes(3);
  });

  it('prints individual invoice and quote documents for delivered vehicles', async () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(
      vehicleDocumentButton(element, 'ISZ-002', 'Bon de livraison').classList.contains(
        'isuzu-button-document-delivery',
      ),
    ).toBe(true);
    expect(
      vehicleDocumentButton(element, 'ISZ-002', 'Facture').classList.contains(
        'isuzu-button-document-invoice',
      ),
    ).toBe(true);
    expect(
      vehicleDocumentButton(element, 'ISZ-002', 'Devis').classList.contains(
        'isuzu-button-document-quote',
      ),
    ).toBe(true);

    vehicleDocumentButton(element, 'ISZ-002', 'Facture').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelector('.invoice-kind strong')?.textContent).toContain('FACTURE');
    expect(element.querySelector('.invoice-meta-row')?.textContent).toContain('FACTURE N°');
    expect(
      element.querySelector('.invoice-meta-row strong')?.textContent,
    ).toBe('20261202');
    expect(element.querySelector<HTMLInputElement>('input[name="documentNumber"]')?.readOnly)
      .toBe(false);
    expect(element.querySelector<HTMLInputElement>('input[name="documentNumber"]')?.value)
      .toBe('20261202');
    expect(element.querySelector('.isuzu-printable-bill')?.textContent).not.toContain(
      'BON DE LIVRAISON',
    );

    (element.querySelector('.isuzu-invoice-editor .isuzu-button-secondary') as HTMLButtonElement).click();
    fixture.detectChanges();

    vehicleDocumentButton(element, 'ISZ-002', 'Devis').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelector('.invoice-kind strong')?.textContent).toContain('DEVIS');
    expect(element.querySelector('.invoice-meta-row')?.textContent).toContain('DEVIS N°');
    expect(
      element.querySelector('.invoice-meta-row strong')?.textContent,
    ).toBe('20261202');
  });

  it('opens the local browser print dialog from the delivery-note preview', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    vehiclePrintButton(element, 'ISZ-002').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.isuzu-invoice-editor .isuzu-button-primary')!.click();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    expect(print).toHaveBeenCalledOnce();
    expect(document.body.classList.contains('isuzu-print-mode')).toBe(true);
    window.dispatchEvent(new Event('afterprint'));
    expect(document.body.classList.contains('isuzu-print-mode')).toBe(false);
    print.mockRestore();
  });

  it('updates the printable invoice draft and totals without changing the saved invoice', async () => {
    const element = fixture.nativeElement as HTMLElement;
    vehiclePrintButton(element, 'ISZ-003').click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const clientName = element.querySelector<HTMLInputElement>('input[name="clientName"]')!;
    expect(clientName.value).toBe('I.M.M');
    expect(element.querySelector('.invoice-client-card')?.textContent).toContain('2035');
    clientName.value = 'Client de test';
    clientName.dispatchEvent(new Event('input', { bubbles: true }));
    const vatRate = element.querySelector<HTMLInputElement>('input[name="vatRate"]')!;
    vatRate.value = '19';
    vatRate.dispatchEvent(new Event('input', { bubbles: true }));
    const discountRate = element.querySelector<HTMLInputElement>('input[name="discountRate"]')!;
    discountRate.value = '10';
    discountRate.dispatchEvent(new Event('input', { bubbles: true }));
    const fiscalStamp = element.querySelector<HTMLInputElement>('input[name="fiscalStamp"]')!;
    fiscalStamp.value = '1';
    fiscalStamp.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(element.querySelector('.invoice-client-card')?.textContent).toContain('Client de test');
    expect(element.querySelector('.invoice-totals')?.textContent).toContain('FODEC');
    expect(element.querySelector('.invoice-totals')?.textContent).toContain('3,744');
    expect(element.querySelector('.invoice-totals')?.textContent).toContain('450,00');
    expect(element.querySelector('.invoice-totals')?.textContent).toContain('451,00');
    expect(element.querySelector('.invoice-amount-words')?.textContent).toContain(
      'Quatre cent cinquante et un dinars tunisiens',
    );
    expect(api.invoice.amount).toBe(500);
  });

  it('creates one invoice with multiple paid vehicles and their separate payment details', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const vehicleChecks = element.querySelectorAll<HTMLInputElement>('.isuzu-invoice-select');
    expect(vehicleChecks).toHaveLength(3);

    for (const reference of ['ISZ-003', 'ISZ-004']) {
      const checkbox = vehicleInvoiceCheckbox(element, reference);
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    }
    fixture.detectChanges();

    const groupButton = element.querySelector<HTMLButtonElement>('.isuzu-button-invoice-group')!;
    expect(groupButton.disabled).toBe(false);
    groupButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    expect(api.getInvoice).not.toHaveBeenCalled();
    expect(element.querySelectorAll('.invoice-items tbody tr')).toHaveLength(2);
    expect(element.querySelector<HTMLInputElement>('input[name="documentNumber"]')?.readOnly)
      .toBe(true);
    expect(element.querySelector('.isuzu-document-details-save')).toBeNull();
    expect(element.querySelector('.invoice-items')?.textContent).toContain('pec');
    expect(element.querySelectorAll('.invoice-delivery-table tbody tr')).toHaveLength(2);
    const printableBill = element.querySelector<HTMLElement>('.isuzu-printable-bill')!;
    expect(printableBill.classList).toContain('isuzu-printable-bill-grouped');
    expect(element.querySelector('.invoice-delivery-table')?.textContent).toContain('CH-001');
    expect(element.querySelector('.invoice-delivery-table')?.textContent).toContain('CH-002');
    expect(element.querySelector('.invoice-totals')?.textContent).toContain('10,816');
    expect(element.querySelector('.invoice-totals')?.textContent).toContain('1 300,00');
    const grandTotal = element.querySelector('.invoice-grand-total strong')?.textContent?.replace(/[ \u00a0\u202f]/g, '');
    expect(grandTotal).toContain('1300,00');

    const unitInputs = [
      element.querySelector<HTMLInputElement>('input[name="invoiceUnit0"]')!,
      element.querySelector<HTMLInputElement>('input[name="invoiceUnit1"]')!,
    ];
    unitInputs[0].value = 'pce';
    unitInputs[0].dispatchEvent(new Event('input', { bubbles: true }));
    unitInputs[1].value = 'kg';
    unitInputs[1].dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.isuzu-document-details-save')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.updateDocumentDetails).toHaveBeenLastCalledWith([
      { vehicleId: 3, documentNumber: '20261203', unit: 'pce' },
      { vehicleId: 4, documentNumber: '20261204', unit: 'kg' },
    ]);
    expect(element.querySelector('.isuzu-document-details-save')).toBeNull();
    expect(element.querySelectorAll('.invoice-items tbody tr')[0].textContent).toContain('pce');
    expect(element.querySelectorAll('.invoice-items tbody tr')[1].textContent).toContain('kg');
  });

  it('groups an unpaid delivered vehicle with a paid vehicle', async () => {
    const element = fixture.nativeElement as HTMLElement;
    for (const reference of ['ISZ-002', 'ISZ-003']) {
      const checkbox = vehicleInvoiceCheckbox(element, reference);
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    }
    fixture.detectChanges();

    const groupButton = element.querySelector<HTMLButtonElement>('.isuzu-button-invoice-group')!;
    expect(groupButton.disabled).toBe(false);
    groupButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelectorAll('.invoice-items tbody tr')).toHaveLength(2);
    expect(element.querySelector('.invoice-items')?.textContent).toContain('ISZ-002');
    expect(element.querySelector('.invoice-items')?.textContent).toContain('ISZ-003');
    expect(element.querySelector('.invoice-kind')?.textContent).not.toContain('À ENCAISSER');
    expect(element.querySelector('.invoice-delivery-table')?.textContent).toContain('CH-001');
    expect(api.getInvoice).not.toHaveBeenCalled();
    expect(api.receiveCheck).not.toHaveBeenCalled();
  });

  it('creates grouped invoice and quote documents for delivered and paid vehicles', async () => {
    const element = fixture.nativeElement as HTMLElement;
    for (const reference of ['ISZ-002', 'ISZ-003']) {
      const checkbox = vehicleInvoiceCheckbox(element, reference);
      checkbox.checked = true;
      checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    }
    fixture.detectChanges();

    const invoiceButton = [...element.querySelectorAll<HTMLButtonElement>(
      '.isuzu-button-invoice-group',
    )].find((button) => button.textContent?.includes('facture groupée'))!;
    invoiceButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelectorAll('.invoice-items tbody tr')).toHaveLength(2);
    expect(element.querySelector('.invoice-kind strong')?.textContent).toContain('FACTURE');
    expect(element.querySelector('.invoice-meta-row')?.textContent).toContain('FACTURE N°');
    expect(element.querySelector('.invoice-kind')?.textContent).not.toContain('À ENCAISSER');

    (element.querySelector('.isuzu-invoice-editor .isuzu-button-secondary') as HTMLButtonElement).click();
    fixture.detectChanges();

    const quoteButton = element.querySelector<HTMLButtonElement>('.isuzu-button-quote-group')!;
    quoteButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelectorAll('.invoice-items tbody tr')).toHaveLength(2);
    expect(element.querySelector('.invoice-kind strong')?.textContent).toContain('DEVIS');
    expect(element.querySelector('.invoice-meta-row')?.textContent).toContain('DEVIS N°');
  });
});

function createApi() {
  const vehicles: IsuzuVehicle[] = [
    {
      id: 1,
      reference: 'ISZ-001',
      documentCode: 'ISZ-000001',
      documentNumber: '20261201',
      unit: 'pec',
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
      documentCode: 'ISZ-000002',
      documentNumber: '20261202',
      unit: 'pec',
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
      documentCode: 'ISZ-000003',
      documentNumber: '20261203',
      unit: 'pec',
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
      documentCode: 'ISZ-000004',
      documentNumber: '20261204',
      unit: 'pec',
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
    vehicles: [{ id: 3, reference: 'ISZ-003', documentNumber: '20261203', amount: 500 }],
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
    documentCode: 'ISZ-000003',
    documentNumber: '20261203',
    unit: 'pec',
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
    documentNumber: '20261204',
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
  const unpaidInvoice: IsuzuInvoice = {
    ...invoice,
    billNumber: 'ISUZU-ISZ-002',
    documentNumber: '20261202',
    vehicleReference: 'ISZ-002',
    amount: 425.5,
    paidOn: null,
    checkNumber: null,
    bankName: null,
    deliveryDriver: 'Karim',
    deliveredOn: '2026-12-03',
  };

  return {
    getDashboard: vi.fn(async () => dashboard),
    dashboard,
    invoice,
    createVehicle: vi.fn(async () => vehicles[0]),
    deleteVehicle: vi.fn(async (vehicleId: number) => {
      const index = vehicles.findIndex((vehicle) => vehicle.id === vehicleId);
      if (index >= 0) vehicles.splice(index, 1);
    }),
    recordDelivery: vi.fn(async () => vehicles[1]),
    updateDocumentDetails: vi.fn(async (changes: IsuzuDocumentDetailsUpdate[]) =>
      changes.map((change) => {
        const index = vehicles.findIndex((vehicle) => vehicle.id === change.vehicleId);
        if (index < 0) throw new Error('Vehicle not found');
        const updated = {
          ...vehicles[index],
          documentNumber: change.documentNumber,
          unit: change.unit,
        };
        vehicles[index] = updated;
        return updated;
      }),
    ),
    receiveCheck: vi.fn(async (request: { checkNumber: string }) => ({
      ...check,
      checkNumber: request.checkNumber,
    })),
    getInvoice: vi.fn(async (vehicleId: number) =>
      vehicleId === 2 ? unpaidInvoice : vehicleId === 3 ? invoice : secondInvoice,
    ),
  };
}

function vehiclePrintButton(element: HTMLElement, reference: string): HTMLButtonElement {
  const row = Array.from(
    element.querySelectorAll<HTMLTableRowElement>('.isuzu-vehicle-panel tbody tr'),
  ).find((candidate) => candidate.textContent?.includes(reference));
  const button = row?.querySelector<HTMLButtonElement>('.isuzu-button-document-delivery');
  if (!button) throw new Error(`No print action found for ${reference}.`);
  return button;
}

function vehicleDocumentButton(
  element: HTMLElement,
  reference: string,
  label: string,
): HTMLButtonElement {
  const row = [...element.querySelectorAll<HTMLElement>('.isuzu-table tbody tr')].find(
    (item) => item.textContent?.includes(reference),
  );
  const button = [...row?.querySelectorAll<HTMLButtonElement>('button') ?? []].find(
    (item) => item.textContent?.trim() === label,
  );
  if (!button) throw new Error(`No ${label} action found for ${reference}.`);
  return button;
}

function vehicleInvoiceCheckbox(element: HTMLElement, reference: string): HTMLInputElement {
  const row = Array.from(
    element.querySelectorAll<HTMLTableRowElement>('.isuzu-vehicle-panel tbody tr'),
  ).find((candidate) => candidate.textContent?.includes(reference));
  const checkbox = row?.querySelector<HTMLInputElement>('.isuzu-invoice-select');
  if (!checkbox) throw new Error(`No grouped-bill checkbox found for ${reference}.`);
  return checkbox;
}
