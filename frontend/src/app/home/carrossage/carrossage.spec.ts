import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Carrossage } from './carrossage';
import { CarrossageApi } from './carrossage-api.service';
import { DEFAULT_CARROSSAGE_DRAFT } from './carrossage-calculations';

describe('Carrossage PDF printing', () => {
  it('sends field values to the server PDF generator without rendering an HTML/SVG form', async () => {
    const fields = {
      ...DEFAULT_CARROSSAGE_DRAFT,
      ownerName: 'شركة النور للنقل',
      vin: 'MP1FRN8N9RT000001',
      registration: '12345-A-6',
      F: '4.20',
      insideLength: '6.10',
      X: '1.50',
      PTC: '12',
      PV: '7',
      pvFront: '3',
      pvRear: '4',
      P: '0.225',
      passengerFront: '0.225',
      passengerRear: '0',
      seats: '3',
    };
    const record = {
      id: 1,
      documentNumber: 'CB-00000001',
      status: 'DRAFT' as const,
      fields,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      printedAt: null,
    };
    const api = {
      list: vi.fn().mockResolvedValue([]),
      getSettings: vi.fn().mockResolvedValue({
        builderName: DEFAULT_CARROSSAGE_DRAFT.builderName,
        builderAddress: '',
        builderPhone: '',
      }),
      create: vi.fn().mockResolvedValue(record),
      update: vi.fn().mockResolvedValue(record),
      get: vi.fn().mockResolvedValue(record),
      duplicate: vi.fn(),
      generatePdf: vi.fn().mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' })),
      generateCalibrationPdf: vi.fn().mockResolvedValue(new Blob(['calibration'], { type: 'application/pdf' })),
      markPrinted: vi.fn().mockResolvedValue({ ...record, status: 'FINAL' }),
      delete: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [Carrossage],
      providers: [{ provide: CarrossageApi, useValue: api }],
    }).compileComponents();

    const popup = {
      opener: window,
      location: { replace: vi.fn() },
      close: vi.fn(),
    } as unknown as Window;
    vi.spyOn(window, 'open').mockReturnValue(popup);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:carrossage-pdf');
    vi.spyOn(window, 'setTimeout').mockImplementation(() => 0);

    const fixture = TestBed.createComponent(Carrossage);
    fixture.detectChanges();
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    (element.querySelector('.page-heading .primary-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const owner = element.querySelector<HTMLInputElement>('[dir="auto"]')!;
    owner.value = fields.ownerName;
    owner.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (element.querySelectorAll('.step-navigation button')[4] as HTMLButtonElement).click();
    fixture.detectChanges();
    (Array.from(element.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Imprimer comme brouillon'),
    ) as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.generatePdf).toHaveBeenCalledOnce();
    const [, values] = api.generatePdf.mock.calls[0];
    expect(values).toMatchObject({
      ownerName: fields.ownerName,
      vehicleIdentity: 'MP1FRN8N9RT000001 / Immat. : 12345-A-6',
      frontNumerator: '1,55',
      frontDenominator: '4,20',
      rearNumerator: '2,65',
      rearDenominator: '4,20',
    });
    expect(popup.location.replace).toHaveBeenCalledWith('blob:carrossage-pdf');
    expect(element.querySelector('.print-document, .print-svg-page, app-carrossage-print-page-1'))
      .toBeNull();
    expect(api.markPrinted).not.toHaveBeenCalled();

    (Array.from(element.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Mode de calibration'),
    ) as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.generateCalibrationPdf).toHaveBeenCalledWith(record.id);
    expect(api.markPrinted).not.toHaveBeenCalled();

    fixture.destroy();
    vi.restoreAllMocks();
  });
});
