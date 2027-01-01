import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Carrossage } from './carrossage';
import { CarrossageApi } from './carrossage-api.service';
import { DEFAULT_CARROSSAGE_DRAFT } from './carrossage-calculations';

describe('Carrossage print template', () => {
  it('renders the three reference SVG pages and preserves a long Arabic owner name', async () => {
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

    const pages = element.querySelectorAll<SVGSVGElement>('.print-svg-page');
    expect(pages).toHaveLength(3);
    expect(Array.from(pages).map((page) => page.getAttribute('width'))).toEqual([
      '210mm',
      '210mm',
      '210mm',
    ]);
    expect(Array.from(pages).map((page) => page.getAttribute('height'))).toEqual([
      '297mm',
      '297mm',
      '297mm',
    ]);
    expect(Array.from(pages).map((page) => {
      const image = page.querySelector('image');
      return [
        image?.getAttribute('x'),
        image?.getAttribute('y'),
        image?.getAttribute('width'),
        image?.getAttribute('height'),
      ];
    })).toEqual(Array.from({ length: 3 }, () => [
      '0',
      '0',
      '595.275591',
      '841.889764',
    ]));
    expect(Array.from(pages).map((page) => page.querySelector('image')?.getAttribute('href'))).toEqual([
      '/assets/carrossage/annexe_b_page-1.svg',
      '/assets/carrossage/annexe_b_page-2.svg',
      '/assets/carrossage/annexe_b_page-3.svg',
    ]);
    expect(pages[0].textContent).toContain('شركة عائلية ذات اسم تجاري طويل جداً');
    printFrame.callback?.(0);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    expect(printSpy).toHaveBeenCalledOnce();

    window.dispatchEvent(new Event('afterprint'));
    await fixture.whenStable();
    printSpy.mockRestore();
    frameSpy.mockRestore();
  });
});
