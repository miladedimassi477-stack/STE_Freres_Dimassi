import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Carrossage } from './carrossage';
import { CarrossageApi } from './carrossage-api.service';
import { DEFAULT_CARROSSAGE_DRAFT } from './carrossage-calculations';

describe('Carrossage print template', () => {
  it('keeps three print pages and wraps a long Arabic owner name', async () => {
    const api = {
      list: vi.fn().mockResolvedValue([]),
      getSettings: vi.fn().mockResolvedValue({
        builderName: DEFAULT_CARROSSAGE_DRAFT.builderName,
        builderAddress: '',
        builderPhone: '',
      }),
      create: vi.fn().mockImplementation(async (fields) => ({
        id: 1,
        documentNumber: 'CB-00000001',
        status: 'DRAFT',
        fields,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        printedAt: null,
      })),
      update: vi.fn(),
      get: vi.fn(),
      duplicate: vi.fn(),
      markPrinted: vi.fn(),
      delete: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [Carrossage],
      providers: [{ provide: CarrossageApi, useValue: api }],
    }).compileComponents();

    const fixture = TestBed.createComponent(Carrossage);
    fixture.detectChanges();
    await fixture.whenStable();
    const printSpy = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const printFrame: { callback: FrameRequestCallback | null } = { callback: null };
    const frameSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      printFrame.callback = callback;
      return 0;
    });
    const element = fixture.nativeElement as HTMLElement;

    (element.querySelector('.page-heading .primary-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const owner = element.querySelector<HTMLInputElement>('[dir="auto"]')!;
    owner.value = 'شركة عائلية ذات اسم تجاري طويل جداً للاختبار وضمان بقاء الشهادة ثلاث صفحات';
    owner.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (element.querySelectorAll('.step-navigation button')[4] as HTMLButtonElement).click();
    fixture.detectChanges();
    (Array.from(element.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Imprimer comme brouillon'),
    ) as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelectorAll('.print-page')).toHaveLength(3);
    expect(element.querySelector('.print-page [dir="auto"]')?.textContent).toContain('شركة عائلية');
    printFrame.callback?.(0);
    expect(printSpy).toHaveBeenCalledOnce();

    window.dispatchEvent(new Event('afterprint'));
    await fixture.whenStable();
    printSpy.mockRestore();
    frameSpy.mockRestore();
  });
});
