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
    pvFront: '4.620',
    pvRear: '4.200',
    F: '5.85',
    insideLength: '7.50',
    X: '2.58',
    overallLength: '8.00',
    overallWidth: '2.50',
    insideWidth: '2.40',
    PC: '8.820',
    M: '0',
    Ca: '0',
    allowedFront: '7.000',
    allowedRear: '12.000',
    ...overrides,
  };
}

describe('calculateCarrossage', () => {
  it('calculates the Annex B example with an advanced cab', () => {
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

  it('distributes passengers between axles for a normal cab', () => {
    const result = calculateCarrossage(validDraft({ cabType: 'normale' }));
    expect(result.passengerFront).toBeCloseTo(0.1, 8);
    expect(result.passengerRear).toBeCloseTo(0.05, 8);
  });

  it('accepts comma decimals and explicit Y overrides', () => {
    const result = calculateCarrossage(validDraft({ F: '5,85', yOverride: '1,20' }));
    expect(result.Y).toBe(1.2);
    expect(result.FminusY).toBeCloseTo(4.65, 8);
  });

  it('warns when the axle weights do not match PC + M + Ca', () => {
    const result = calculateCarrossage(validDraft({ Ca: '0.01' }));
    expect(result.warnings).toContain('PV diffère de PC + M + Ca.');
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
    [{ overallLength: '12.01' }, 'longueur hors tout'],
    [{ overallWidth: '2.56' }, 'largeur hors tout'],
    [{ overallWidth: '2.30', insideWidth: '2.31' }, 'largeur intérieure'],
    [{ F: '0' }, 'F doit être différent de zéro'],
  ] as const)('reports validation for invalid input %s', (overrides, message) => {
    const result = calculateCarrossage(validDraft(overrides));
    expect(result.errors.some((error) => error.includes(message))).toBe(true);
  });
});
