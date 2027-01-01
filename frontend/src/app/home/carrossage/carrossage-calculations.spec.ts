import { describe, expect, it } from 'vitest';
import {
  calculateCarrossage,
  DEFAULT_CARROSSAGE_DRAFT,
  formatCarrossageLength,
  formatCarrossageWeight,
  type CarrossageDraft,
} from './carrossage-calculations';

function validDraft(overrides: Partial<CarrossageDraft> = {}): CarrossageDraft {
  return {
    ...DEFAULT_CARROSSAGE_DRAFT,
    builderAddress: 'Zone Industrielle, Tunis',
    ownerName: 'STE Exemple',
    vehicleType: 'Camion',
    vin: 'MP1FRN8N9RT000001',
    energy: 'Diesel',
    fiscalPower: '12',
    seats: '2',
    cabType: 'avancée',
    PTC: '18.000',
    pvFront: '4.620',
    pvRear: '4.200',
    F: '5.85',
    insideLength: '7.50',
    insideWidth: '2.40',
    sideHeight: '0.80',
    X: '2.58',
    overallLength: '8.00',
    overallWidth: '2.50',
    allowedFront: '7.000',
    allowedRear: '12.000',
    place: 'Tunis',
    documentDate: '2027-01-02',
    ...overrides,
  };
}

describe('calculateCarrossage', () => {
  it('calculates the requested sample from T, axle weights, and passenger count', () => {
    const result = calculateCarrossage(validDraft());
    expect(result.Y).toBeCloseTo(1.17, 8);
    expect(result.P).toBeCloseTo(0.15, 8);
    expect(result.PV).toBeCloseTo(8.82, 8);
    expect(result.Ch).toBeCloseTo(9.03, 8);
    expect(result.ChFront).toBeCloseTo(1.806, 8);
    expect(result.ChRear).toBeCloseTo(7.224, 8);
    expect(result.PTFront).toBeCloseTo(6.576, 8);
    expect(result.PTRear).toBeCloseTo(11.424, 8);
    expect(result.usefulOverhang).toBeCloseTo(2.58, 8);
    expect(result.maxOverhang).toBeCloseTo(2.70, 8);
    expect(result.errors).toEqual([]);
  });

  it('splits passenger weight for a normal cab and respects an explicit Y override', () => {
    const result = calculateCarrossage(validDraft({
      cabType: 'normale',
      F: '5,85',
      yOverride: '1,20',
    }));
    expect(result.Y).toBe(1.2);
    expect(result.FminusY).toBeCloseTo(4.65, 8);
    expect(result.P).toBe(0.15);
    expect(result.passengerFront).toBeCloseTo(0.1, 8);
    expect(result.passengerRear).toBeCloseTo(0.05, 8);
    expect(result.PTFront).toBeCloseTo(6.5723076923, 8);
    expect(result.PTRear).toBeCloseTo(11.4276923077, 8);
    expect(result.errors).toEqual([]);
  });

  it('formats lengths and weights to their required precision', () => {
    expect(formatCarrossageLength(1.176)).toBe('1,18');
    expect(formatCarrossageWeight(1.806)).toBe('1,806');
  });

  it('does not produce NaN and reports every missing required measurement', () => {
    const result = calculateCarrossage(validDraft({
      F: '',
      pvFront: '',
      allowedRear: '',
      ownerName: '',
    }));
    expect(result.Ch).toBeNull();
    expect(result.ChFront).toBeNull();
    expect(result.errors.join(' ')).toContain('F est obligatoire');
    expect(result.errors.join(' ')).toContain('PV.AV est obligatoire');
    expect(result.errors.join(' ')).toContain('charge maximale arrière est obligatoire');
    expect(result.errors.join(' ')).toContain('propriétaire est obligatoire');
    expect(JSON.stringify(result)).not.toContain('NaN');
  });

  it.each([
    [{ builderName: '' }, 'nom du carrossier'],
    [{ builderAddress: '' }, 'adresse du carrossier'],
    [{ ownerName: '' }, 'propriétaire'],
    [{ vin: '' }, 'VIN'],
    [{ fiscalPower: '' }, 'puissance fiscale'],
    [{ insideLength: '' }, 'T est obligatoire'],
    [{ insideWidth: '' }, 'largeur intérieure est obligatoire'],
    [{ sideHeight: '' }, 'S est obligatoire'],
    [{ allowedFront: '' }, 'charge maximale avant est obligatoire'],
    [{ place: '' }, 'lieu est obligatoire'],
  ] as const)('reports a blocking error for missing input %s', (overrides, message) => {
    const result = calculateCarrossage(validDraft(overrides));
    expect(result.errors.some((error) => error.includes(message))).toBe(true);
  });

  it.each([
    [{ allowedFront: '6.5' }, 'essieu avant dépasse'],
    [{ allowedRear: '11.0' }, 'essieu arrière dépasse'],
    [{ PTC: '8.9' }, 'charge utile Ch'],
    [{ PTC: '8.97' }, 'charge utile Ch'],
    [{ pvFront: '-0.1' }, 'PV.AV ne peut pas être négatif'],
    [{ overallLength: '12.01' }, 'longueur hors tout'],
    [{ overallWidth: '2.56' }, 'largeur hors tout'],
    [{ overallWidth: '2.30', insideWidth: '2.31' }, 'largeur intérieure'],
    [{ F: '0' }, 'F doit être différent de zéro'],
    [{ seats: '2.5' }, 'doit être un entier'],
    [{ yOverride: 'erreur' }, 'Y manuel'],
    [{ maxOverhangIncrement: 'erreur' }, 'majoration du porte-à-faux maximal doit être un nombre valide'],
    [{ pvRear: '-0.0004' }, 'PV.AR ne peut pas être négatif'],
  ] as const)('reports blocking validation for invalid input %s', (overrides, message) => {
    const result = calculateCarrossage(validDraft(overrides));
    expect(result.errors.some((error) => error.includes(message))).toBe(true);
  });

  it('warns when the useful overhang exceeds optional chassis limits', () => {
    const result = calculateCarrossage(validDraft({ makerMaxOverhang: '1.0' }));
    expect(result.warnings.some((warning) => warning.includes('constructeur du châssis'))).toBe(true);
  });
});
