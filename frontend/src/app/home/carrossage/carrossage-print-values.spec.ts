import { describe, expect, it } from 'vitest';
import { DEFAULT_CARROSSAGE_DRAFT, calculateCarrossage } from './carrossage-calculations';
import { createCarrossagePrintValues } from './carrossage-print-values';

describe('Carrossage PDF values', () => {
  it('keeps entered Arabic text and maps both page-two fractions and axle columns', () => {
    const draft = {
      ...DEFAULT_CARROSSAGE_DRAFT,
      ownerName: 'شركة عائلية ذات اسم تجاري طويل جداً للاختبار',
      F: '4.20',
      insideLength: '6.10',
      X: '1.50',
      PTC: '12',
      pvFront: '3',
      pvRear: '4',
      seats: '3',
    };
    const values = createCarrossagePrintValues(draft, calculateCarrossage(draft));

    expect(values.ownerName).toBe(draft.ownerName);
    expect(values.frontNumerator).toBe('1,55');
    expect(values.frontDenominator).toBe('4,20');
    expect(values.rearNumerator).toBe('2,65');
    expect(values.rearDenominator).toBe('4,20');
    expect(values.ChFront).not.toBe('');
    expect(values.ChRear).not.toBe('');
    expect(values.PTFront).not.toBe('');
    expect(values.PTRear).not.toBe('');
  });
});
