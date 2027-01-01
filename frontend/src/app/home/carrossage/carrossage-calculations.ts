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
  const sideHeight = n(draft.sideHeight);
  const X = n(draft.X);
  const F = n(draft.F);
  const yOverride = n(draft.yOverride);
  const parsedIncrement = n(draft.maxOverhangIncrement);
  const increment = parsedIncrement ?? 0.12;
  const PTCValue = n(draft.PTC);
  const pvFrontValue = n(draft.pvFront);
  const pvRearValue = n(draft.pvRear);
  const seats = n(draft.seats);
  const allowedFront = n(draft.allowedFront);
  const allowedRear = n(draft.allowedRear);

  const PTCMilli = PTCValue === null ? null : Math.round(PTCValue * 1000);
  const pvFrontMilli = pvFrontValue === null ? null : Math.round(pvFrontValue * 1000);
  const pvRearMilli = pvRearValue === null ? null : Math.round(pvRearValue * 1000);
  const PTC = PTCMilli === null ? null : PTCMilli / 1000;
  const pvFront = pvFrontMilli === null ? null : pvFrontMilli / 1000;
  const pvRear = pvRearMilli === null ? null : pvRearMilli / 1000;
  const PV = pvFrontMilli === null || pvRearMilli === null
    ? null
    : (pvFrontMilli + pvRearMilli) / 1000;
  const P = seats === null ? null : seats * 0.075;
  const passengerFront = P === null
    ? null
    : draft.cabType === 'avancée' ? P : P * 2 / 3;
  const passengerRear = P === null
    ? null
    : draft.cabType === 'avancée' ? 0 : P / 3;
  const Y = yOverride ?? (
    insideLength !== null && X !== null ? insideLength / 2 - X : null
  );
  const Ch = PTCMilli === null || pvFrontMilli === null || pvRearMilli === null || seats === null
    ? null
    : (PTCMilli - pvFrontMilli - pvRearMilli - seats * 75) / 1000;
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

  for (const [label, value] of [
    ['nom du carrossier', draft.builderName],
    ['adresse du carrossier', draft.builderAddress],
    ['propriétaire', draft.ownerName],
    ['type de carrosserie', draft.bodyType],
    ['genre', draft.genre],
    ['marque', draft.brand],
    ['type du véhicule', draft.vehicleType],
    ['VIN', draft.vin],
    ['énergie', draft.energy],
    ['lieu', draft.place],
    ['date', draft.documentDate],
  ] as const) {
    if (!value.trim()) errors.push(`${label} est obligatoire.`);
  }

  const requiredNumbers = [
    ['F', F],
    ['L', length],
    ['l', width],
    ['T', insideLength],
    ['largeur intérieure', insideWidth],
    ['S', sideHeight],
    ['X', X],
    ['PTC', PTC],
    ['PV.AV', pvFront],
    ['PV.AR', pvRear],
    ['nombre de places', seats],
    ['puissance fiscale', n(draft.fiscalPower)],
    ['charge maximale avant', allowedFront],
    ['charge maximale arrière', allowedRear],
  ] as const;
  for (const [label, value] of requiredNumbers) {
    if (value === null) errors.push(`${label} est obligatoire et doit être un nombre valide.`);
  }

  if (draft.yOverride.trim() && yOverride === null) {
    errors.push('Y manuel doit être un nombre valide.');
  }
  if (draft.maxOverhangIncrement.trim() && parsedIncrement === null) {
    errors.push('La majoration du porte-à-faux maximal doit être un nombre valide.');
  }
  if (increment < 0) errors.push('La majoration du porte-à-faux maximal ne peut pas être négative.');

  if (F === 0) errors.push('F doit être différent de zéro.');
  if (F !== null && F < 0) errors.push('F ne peut pas être négatif.');
  if (Ch !== null && Ch <= 0) errors.push('La charge utile Ch doit être supérieure à zéro.');
  if (seats !== null && (!Number.isInteger(seats) || seats < 1)) {
    errors.push('Le nombre de places doit être un entier supérieur à zéro.');
  }
  for (const [label, value] of [
    ['PTC', PTCValue],
    ['PV.AV', pvFrontValue],
    ['PV.AR', pvRearValue],
    ['charge maximale avant', allowedFront],
    ['charge maximale arrière', allowedRear],
  ] as const) {
    if (value !== null && value < 0) errors.push(`${label} ne peut pas être négatif.`);
  }
  for (const [label, value] of [
    ['L', length],
    ['l', width],
    ['T', insideLength],
    ['largeur intérieure', insideWidth],
    ['S', sideHeight],
    ['X', X],
  ] as const) {
    if (value !== null && value <= 0) errors.push(`${label} doit être supérieur à zéro.`);
  }
  if (length !== null && length > 12) errors.push('La longueur hors tout L dépasse 12 m.');
  if (width !== null && width > 2.55) errors.push('La largeur hors tout l dépasse 2,55 m.');
  if (insideWidth !== null && width !== null && insideWidth > width) {
    errors.push('La largeur intérieure dépasse la largeur hors tout.');
  }
  if (Y !== null && Y < 0) errors.push('Y ne peut pas être négatif.');
  if (ChFront !== null && PTFront !== null && allowedFront !== null && PTFront > allowedFront) {
    errors.push('La charge totale sur l’essieu avant dépasse la charge autorisée.');
  }
  if (ChRear !== null && PTRear !== null && allowedRear !== null && PTRear > allowedRear) {
    errors.push('La charge totale sur l’essieu arrière dépasse la charge autorisée.');
  }

  const maxOverhang = X === null ? null : X + increment;
  const usefulOverhang = insideLength === null || Y === null ? null : insideLength / 2 - Y;
  const makerMin = n(draft.makerMinOverhang);
  const makerMax = n(draft.makerMaxOverhang);
  if (
    usefulOverhang !== null &&
    ((makerMin !== null && usefulOverhang < makerMin) ||
      (makerMax !== null && usefulOverhang > makerMax))
  ) {
    warnings.push('Le porte-à-faux arrière est hors des limites indiquées par le constructeur du châssis.');
  }

  return {
    surface: length === null || width === null ? null : length * width,
    Y,
    usefulOverhang,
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
