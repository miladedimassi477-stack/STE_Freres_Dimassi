import { describe, expect, it } from 'vitest';
import {
  calculateCarrossage,
  DEFAULT_CARROSSAGE_DRAFT,
  type CarrossageDraft,
} from './carrossage-calculations';

function validDraft(overrides: Partial<CarrossageDraft> = {}): CarrossageDraft {
  return {
    ...DEFAULT_CARROSSAGE_DRAFT,
    seats: '2',
    cabType: 'avancée',
    PTC: '18.000',
    PV: '8.820',
    pvFront: '4.620',
    pvRear: '4.200',
    P: '0.150',
    passengerFront: '0.150',
    passengerRear: '0',
    F: '5.85',
    insideLength: '7.50',
    X: '2.58',
    overallLength: '8.00',
    overallWidth: '2.50',
    insideWidth: '2.40',
    allowedFront: '7.000',
    allowedRear: '12.000',
    ...overrides,
  };
}

describe('calculateCarrossage', () => {
  it('calculates CH from PTC, PV, and P and uses the entered axle weights', () => {
    const result = calculateCarrossage(validDraft());
    expect(result.Y).toBeCloseTo(1.17, 8);
    expect(result.P).toBeCloseTo(0.15, 8);
    expect(result.PV).toBeCloseTo(8.82, 8);
    expect(result.Ch).toBeCloseTo(9.03, 8);
    expect(result.ChFront).toBeCloseTo(1.806, 8);
    expect(result.ChRear).toBeCloseTo(7.224, 8);
    expect(result.PTFront).toBeCloseTo(6.576, 8);
    expect(result.PTRear).toBeCloseTo(11.424, 8);
    expect(result.errors).toEqual([]);
  });

  it('warns when entered totals differ from their axle splits', () => {
    const result = calculateCarrossage(validDraft({
      PV: '9',
      P: '0.2',
      passengerRear: '0.02',
    }));
    expect(result.warnings).toContain('PV diffère de PV.AV + PV.AR.');
    expect(result.warnings).toContain('P diffère de P.AV + P.AR.');
  });

  it('accepts comma decimals and explicit Y overrides', () => {
    const result = calculateCarrossage(validDraft({ F: '5,85', yOverride: '1,20' }));
    expect(result.Y).toBe(1.2);
    expect(result.FminusY).toBeCloseTo(4.65, 8);
  });

  it('warns when rear overhang is outside optional chassis maker limits', () => {
    const result = calculateCarrossage(validDraft({ makerMaxOverhang: '1.0' }));
    expect(result.warnings.some((warning) => warning.includes('constructeur du châssis'))).toBe(true);
  });

  it('does not calculate dependent values when a required value is missing', () => {
    const result = calculateCarrossage(validDraft({ F: '' }));
    expect(result.Ch).not.toBeNull();
    expect(result.ChFront).toBeNull();
    expect(result.PTFront).toBeNull();
  });

  it.each([
    [{ allowedFront: '6.5' }, 'avant'],
    [{ allowedRear: '11.0' }, 'arrière'],
    [{ PTC: '8.9' }, 'charge utile'],
    [{ PV: '-0.1' }, 'PV ne peut pas être négatif'],
    [{ passengerFront: '-0.01' }, 'P.AV ne peut pas être négatif'],
    [{ overallLength: '12.01' }, 'longueur hors tout'],
    [{ overallWidth: '2.56' }, 'largeur hors tout'],
    [{ overallWidth: '2.30', insideWidth: '2.31' }, 'largeur intérieure'],
    [{ F: '0' }, 'F doit être différent de zéro'],
  ] as const)('reports validation for invalid input %s', (overrides, message) => {
    const result = calculateCarrossage(validDraft(overrides));
    expect(result.errors.some((error) => error.includes(message))).toBe(true);
  });
});
