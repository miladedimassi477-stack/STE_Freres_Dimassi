export type CarrossageCab = 'avancée' | 'normale';

export interface CarrossageDraft {
  builderName: string;
  builderAddress: string;
  builderPhone: string;
  ownerName: string;
  bodyType: string;
  genre: string;
  brand: string;
  vehicleType: string;
  vin: string;
  registration: string;
  energy: string;
  fiscalPower: string;
  seats: string;
  cabType: CarrossageCab;
  axleReference: 'rear' | 'tandem';
  F: string;
  overallLength: string;
  overallWidth: string;
  insideLength: string;
  insideWidth: string;
  sideHeight: string;
  X: string;
  yOverride: string;
  maxOverhangIncrement: string;
  makerMinOverhang: string;
  makerMaxOverhang: string;
  PTC: string;
  PV: string;
  pvFront: string;
  pvRear: string;
  P: string;
  passengerFront: string;
  passengerRear: string;
  allowedFront: string;
  allowedRear: string;
  articles: string;
  place: string;
  documentDate: string;
}

export interface CarrossageResults {
  surface: number | null;
  Y: number | null;
  usefulOverhang: number | null;
  maxOverhang: number | null;
  FminusY: number | null;
  P: number | null;
  PV: number | null;
  Ch: number | null;
  ChFront: number | null;
  ChRear: number | null;
  passengerFront: number | null;
  passengerRear: number | null;
  PTFront: number | null;
  PTRear: number | null;
  errors: string[];
  warnings: string[];
}

export const DEFAULT_CARROSSAGE_DRAFT: CarrossageDraft = {
  builderName: 'STE FRERES DIMASSI DE CONSTRUCTION METALLIQUE',
  builderAddress: '',
  builderPhone: '',
  ownerName: '',
  bodyType: 'Plateau',
  genre: 'CAMION',
  brand: 'ISUZU',
  vehicleType: '',
  vin: '',
  registration: '',
  energy: '',
  fiscalPower: '',
  seats: '',
  cabType: 'avancée',
  axleReference: 'rear',
  F: '',
  overallLength: '',
  overallWidth: '',
  insideLength: '',
  insideWidth: '',
  sideHeight: '',
  X: '',
  yOverride: '',
  maxOverhangIncrement: '0.12',
  makerMinOverhang: '',
  makerMaxOverhang: '',
  PTC: '',
  PV: '',
  pvFront: '',
  pvRear: '',
  P: '',
  passengerFront: '',
  passengerRear: '',
  allowedFront: '',
  allowedRear: '',
  articles: '',
  place: '',
  documentDate: new Date().toISOString().slice(0, 10),
};

export function parseCarrossageNumber(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!normalized || !/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function calculateCarrossage(draft: CarrossageDraft): CarrossageResults {
  const n = (value: string): number | null => parseCarrossageNumber(value);
  const length = n(draft.overallLength);
  const width = n(draft.overallWidth);
  const insideLength = n(draft.insideLength);
  const insideWidth = n(draft.insideWidth);
  const X = n(draft.X);
  const F = n(draft.F);
  const yOverride = n(draft.yOverride);
  const increment = n(draft.maxOverhangIncrement);
  const PTC = n(draft.PTC);
  const PV = n(draft.PV);
  const pvFront = n(draft.pvFront);
  const pvRear = n(draft.pvRear);
  const P = n(draft.P);
  const passengerFront = n(draft.passengerFront);
  const passengerRear = n(draft.passengerRear);
  const Y = yOverride ?? (
    insideLength !== null && X !== null ? insideLength / 2 - X : null
  );
  const Ch = PTC === null || PV === null || P === null
    ? null
    : PTC - PV - P;
  const ChFront = Ch === null || Y === null || F === null || F === 0
    ? null
    : Ch * Y / F;
  const ChRear = Ch === null || ChFront === null ? null : Ch - ChFront;
  const PTFront = pvFront === null || passengerFront === null || ChFront === null
    ? null
    : pvFront + passengerFront + ChFront;
  const PTRear = pvRear === null || passengerRear === null || ChRear === null
    ? null
    : pvRear + passengerRear + ChRear;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (F === 0) errors.push('F doit être différent de zéro.');
  if (Ch !== null && Ch <= 0) errors.push('La charge utile Ch doit être supérieure à zéro.');
  const weights = [
    ['PTC', PTC],
    ['PV', PV],
    ['PV.AV', pvFront],
    ['PV.AR', pvRear],
    ['P', P],
    ['P.AV', passengerFront],
    ['P.AR', passengerRear],
  ] as const;
  for (const [label, value] of weights) {
    if (value !== null && value < 0) errors.push(`${label} ne peut pas être négatif.`);
  }
  if (length !== null && length > 12) errors.push('La longueur hors tout L dépasse 12 m.');
  if (width !== null && width > 2.55) errors.push('La largeur hors tout l dépasse 2,55 m.');
  if (insideWidth !== null && width !== null && insideWidth > width) {
    errors.push('La largeur intérieure dépasse la largeur hors tout.');
  }
  const allowedFront = n(draft.allowedFront);
  const allowedRear = n(draft.allowedRear);
  if (PTFront !== null && allowedFront !== null && PTFront > allowedFront) {
    errors.push('La charge totale sur l’essieu avant dépasse la charge autorisée.');
  }
  if (PTRear !== null && allowedRear !== null && PTRear > allowedRear) {
    errors.push('La charge totale sur l’essieu arrière dépasse la charge autorisée.');
  }

  if (
    PV !== null && pvFront !== null && pvRear !== null &&
    Math.abs(PV - pvFront - pvRear) > 0.000000001
  ) {
    warnings.push('PV diffère de PV.AV + PV.AR.');
  }
  if (
    P !== null && passengerFront !== null && passengerRear !== null &&
    Math.abs(P - passengerFront - passengerRear) > 0.000000001
  ) {
    warnings.push('P diffère de P.AV + P.AR.');
  }
  const maxOverhang = X === null || increment === null ? null : X + increment;
  const rearOverhang = insideLength !== null && Y !== null ? insideLength / 2 - Y : null;
  const makerMin = n(draft.makerMinOverhang);
  const makerMax = n(draft.makerMaxOverhang);
  if (
    rearOverhang !== null &&
    ((makerMin !== null && rearOverhang < makerMin) ||
      (makerMax !== null && rearOverhang > makerMax))
  ) {
    warnings.push('Le porte-à-faux arrière est hors des limites indiquées par le constructeur du châssis.');
  }

  return {
    surface: length === null || width === null ? null : length * width,
    Y,
    usefulOverhang: insideLength === null || Y === null ? null : insideLength / 2 - Y,
    maxOverhang,
    FminusY: F === null || Y === null ? null : F - Y,
    P,
    PV,
    Ch,
    ChFront,
    ChRear,
    passengerFront,
    passengerRear,
    PTFront,
    PTRear,
    errors,
    warnings,
  };
}

export function formatCarrossageLength(value: number | null): string {
  return value === null ? '—' : value.toFixed(2).replace('.', ',');
}

export function formatCarrossageWeight(value: number | null): string {
  return value === null ? '—' : value.toFixed(3).replace('.', ',');
}
