import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Billing } from './billing';

describe('Billing', () => {
  let fixture: ComponentFixture<Billing>;

  beforeEach(async () => {
    window.localStorage.clear();
    await TestBed.configureTestingModule({ imports: [Billing] }).compileComponents();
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
      'clientEmail',
    ]) {
      expect(element.querySelector<HTMLInputElement>(`[name="${field}"]`)?.value).toBe('');
    }
    expect(element.querySelector('.billing-paper')?.textContent).toContain(
      '07042009010110152322',
    );
    expect(element.querySelector('.billing-document-heading h2')?.textContent).toBe('DEVIS');
    expect(element.querySelector<HTMLInputElement>('[name="lineUnit0"]')?.value).toBe('Espèce');
    expect(element.querySelector('.billing-items')?.textContent).toContain('Espèce');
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

    expect(element.querySelector('.billing-document-heading h2')?.textContent).toBe('FACTURE');
    expect(element.querySelector('.billing-items')).not.toBeNull();
    expect(element.querySelector('.billing-totals')).not.toBeNull();
    expect(element.querySelector('.billing-client-name')).toBeNull();

    selector.value = 'BON_DE_LIVRAISON';
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(element.querySelector('.billing-document-heading h2')?.textContent).toBe(
      'BON DE LIVRAISON',
    );
    expect(element.querySelector('.billing-items')).not.toBeNull();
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

    expect(element.querySelector('.billing-total-due')?.textContent).toContain('200,000');
    expect(element.querySelector('.billing-amount-words')?.textContent).toContain(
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

    window.dispatchEvent(new Event('afterprint'));
    expect(document.body.classList.contains('print-report-mode')).toBe(false);
    print.mockRestore();
  });
});
