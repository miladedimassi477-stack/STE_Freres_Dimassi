import { describe, expect, it } from 'vitest';
import { DEFAULT_CARROSSAGE_DRAFT, calculateCarrossage } from './carrossage-calculations';
import {
  CARROSSAGE_PRINT_LAYOUT,
  createCarrossagePrintValues,
  getCarrossagePrintLines,
} from './carrossage-print-layout';

describe('Carrossage SVG print layout', () => {
  it('keeps every mapped field inside its A4 SVG page', () => {
    for (const fields of Object.values(CARROSSAGE_PRINT_LAYOUT)) {
      for (const field of fields) {
        expect(field.x).toBeGreaterThanOrEqual(0);
        expect(field.y).toBeLessThan(841.89);
        expect(field.x + field.width).toBeLessThanOrEqual(595.28);
      }
    }
  });

  it('retains a long Arabic owner name and fits the text to its mapped line', () => {
    const ownerName = 'شركة عائلية ذات اسم تجاري طويل جداً للاختبار وضمان بقاء الشهادة ثلاث صفحات';
    const draft = { ...DEFAULT_CARROSSAGE_DRAFT, ownerName };
    const values = createCarrossagePrintValues(draft, calculateCarrossage(draft));
    const ownerLine = getCarrossagePrintLines('page1', values)
      .find((line) => line.text.includes(ownerName));

    expect(ownerLine?.text).toBe(ownerName);
    expect(ownerLine?.direction).toBe('rtl');
    expect(ownerLine?.textLength).toBeLessThanOrEqual(ownerLine?.width ?? 0);
  });

  it('prints registration beside the VIN without colliding with the seats label', () => {
    const draft = {
      ...DEFAULT_CARROSSAGE_DRAFT,
      vin: 'MP1FRN8N9RT000001',
      registration: '12345-A-6',
    };
    const values = createCarrossagePrintValues(draft, calculateCarrossage(draft));
    const identityLine = getCarrossagePrintLines('page1', values)
      .find((line) => line.text.includes('MP1FRN8N9RT000001'));

    expect(identityLine?.text).toBe('MP1FRN8N9RT000001 / Immat. : 12345-A-6');
    expect(identityLine?.y).toBe(243.7);
  });
});
