import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Carrossage } from './carrossage';
import { CarrossageApi } from './carrossage-api.service';
import { DEFAULT_CARROSSAGE_DRAFT } from './carrossage-calculations';

describe('Carrossage PDF printing', () => {
  it('requests a stamped three-page server PDF', async () => {
    const fields = {
      ...DEFAULT_CARROSSAGE_DRAFT,
      builderAddress: 'Zone Industrielle, Tunis',
      ownerName: 'شركة النور للنقل',
      vehicleType: 'Camion',
      vin: 'MP1FRN8N9RT000001',
      energy: 'Diesel',
      fiscalPower: '12',
      seats: '3',
      F: '4.20',
      insideLength: '6.10',
      insideWidth: '2.40',
      sideHeight: '0.80',
      X: '1.50',
      PTC: '12',
      pvFront: '3',
      pvRear: '4',
      allowedFront: '5',
      allowedRear: '8',
      place: 'Tunis',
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
      markPrinted: vi.fn().mockResolvedValue({ ...record, status: 'FINAL' }),
      print: vi.fn().mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' })),
      printRecord: vi.fn().mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' })),
      delete: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [Carrossage],
      providers: [{ provide: CarrossageApi, useValue: api }],
    }).compileComponents();

    const fixture = TestBed.createComponent(Carrossage);
    const element = fixture.nativeElement as HTMLElement;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:test'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });
    fixture.detectChanges();
    await fixture.whenStable();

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

    expect(api.print).toHaveBeenCalledOnce();
    expect(api.print.mock.calls[0][0].ownerName).toBe(fields.ownerName);
    expect(element.querySelector('.carrossage-server-print')).toBeNull();
    expect(api.markPrinted).not.toHaveBeenCalled();
    expect(api.markPrinted).not.toHaveBeenCalled();

    fixture.destroy();
    vi.restoreAllMocks();
  });
});
