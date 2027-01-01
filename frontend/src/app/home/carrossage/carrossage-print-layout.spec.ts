import { describe, expect, it } from 'vitest';
import { DEFAULT_CARROSSAGE_DRAFT, calculateCarrossage } from './carrossage-calculations';
import {
  CARROSSAGE_PRINT_LAYOUT,
  createCarrossagePrintValues,
  getCarrossagePrintLines,
} from './carrossage-print-layout';

describe('Carrossage SVG print layout', () => {
  it('keeps every mapped field inside its A4 SVG page', () => {
    for (const field of CARROSSAGE_PRINT_LAYOUT) {
      expect(field.x).toBeGreaterThanOrEqual(0);
      expect(field.y).toBeGreaterThan(0);
      expect(field.y).toBeLessThan(841.89);
      expect(field.maxWidth).toBeGreaterThan(0);
      expect(field.x + field.maxWidth).toBeLessThanOrEqual(595.28);
    }
  });

  it('maps every print slot once and places all page-2 calculations and axle columns', () => {
    const names = CARROSSAGE_PRINT_LAYOUT.map((field) => field.name);
    expect(new Set(names).size).toBe(names.length);
    expect(CARROSSAGE_PRINT_LAYOUT.filter((field) => field.page === 'page2').map((field) => field.name))
      .toEqual(expect.arrayContaining([
        'frontNum',
        'frontDen',
        'rearNum',
        'rearDen',
        'frontPV',
        'frontPassengers',
        'frontCh',
        'frontPT',
        'frontAllowed',
        'rearPV',
        'rearPassengers',
        'rearCh',
        'rearPT',
        'rearAllowed',
      ]));
  });

  it('renders each layout field name in calibration mode on its mapped page', () => {
    const draft = { ...DEFAULT_CARROSSAGE_DRAFT };
    const values = createCarrossagePrintValues(draft, calculateCarrossage(draft));

    for (const page of ['page1', 'page2', 'page3'] as const) {
      const expected = CARROSSAGE_PRINT_LAYOUT.filter((field) => field.page === page);
      const actual = getCarrossagePrintLines(page, values, true);
      expect(actual.map((line) => line.fieldName)).toEqual(expected.map((field) => field.name));
      expect(actual.map((line) => line.text)).toEqual(expected.map((field) => field.name));
    }
  });

  it('links every layout slot to a known form or calculated value', () => {
    const draft = { ...DEFAULT_CARROSSAGE_DRAFT };
    const values = createCarrossagePrintValues(draft, calculateCarrossage(draft));

    for (const field of CARROSSAGE_PRINT_LAYOUT) {
      expect(Object.hasOwn(values, field.source)).toBe(true);
    }
  });

  it('retains a long Arabic owner name and fits the text to its mapped line', () => {
    const ownerName = 'شركة عائلية ذات اسم تجاري طويل جداً للاختبار وضمان بقاء الشهادة ثلاث صفحات';
    const draft = { ...DEFAULT_CARROSSAGE_DRAFT, ownerName };
    const values = createCarrossagePrintValues(draft, calculateCarrossage(draft));
    const ownerLine = getCarrossagePrintLines('page1', values)
      .find((line) => line.fieldName === 'ownerName');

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
      .find((line) => line.fieldName === 'vehicleIdentity');

    expect(identityLine?.text).toBe('MP1FRN8N9RT000001 / Immat. : 12345-A-6');
    expect(identityLine?.y).toBe(302);
  });

  it('places page-3 articles and date/place values on the lower reference lines', () => {
    const page3 = CARROSSAGE_PRINT_LAYOUT.filter((field) => field.page === 'page3');
    expect(page3.find((field) => field.name === 'articles')?.y).toBeGreaterThan(150);
    expect(page3.find((field) => field.name === 'place')?.y).toBeGreaterThan(650);
    expect(page3.find((field) => field.name === 'documentDate')?.y).toBeGreaterThan(650);
  });
});
