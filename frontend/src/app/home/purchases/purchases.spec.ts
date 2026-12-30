import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PurchasesApi } from './purchases-api.service';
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

  it('does not let the cleared file picker block invoice validation', () => {
    const element = fixture.nativeElement as HTMLElement;
    (element.querySelector('.purchases-add-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const form = element.querySelector('.purchase-form-dialog form') as HTMLFormElement;
    const fileInput = form.querySelector('input[type="file"]') as HTMLInputElement;
    const amountInput = form.querySelector('input[type="number"]') as HTMLInputElement;
    amountInput.value = '100';
    amountInput.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(fileInput.required).toBe(false);
    expect(fileInput.getAttribute('aria-required')).toBe('true');
    expect(fileInput.checkValidity()).toBe(true);
    expect(element.querySelector('.purchase-form-error')?.textContent).toContain(
      'Ajoutez une photo de la facture.',
    );
    expect(api.createFacture).not.toHaveBeenCalled();
  });
});

function createApi() {
  return {
    getFactures: vi.fn(async () => []),
    createFacture: vi.fn(async () => undefined),
  };
}
