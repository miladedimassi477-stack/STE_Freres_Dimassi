import {
  formatCarrossageLength,
  formatCarrossageWeight,
  parseCarrossageNumber,
  type CarrossageDraft,
  type CarrossageResults,
} from './carrossage-calculations';

type CarrossagePrintValueName =
  | 'builderName' | 'builderAddress' | 'builderPhone' | 'ownerName' | 'bodyType'
  | 'genre' | 'brand' | 'vehicleType' | 'F' | 'vehicleIdentity' | 'energy'
  | 'fiscalPower' | 'seats' | 'PTC' | 'overallLength' | 'overallWidth' | 'surface'
  | 'insideLength' | 'insideWidth' | 'sideHeight' | 'Y' | 'usefulOverhang'
  | 'maxOverhang' | 'PV' | 'PC' | 'M' | 'Ca' | 'pvFront' | 'pvRear' | 'P'
  | 'passengerFront' | 'passengerRear' | 'Ch' | 'FminusY' | 'frontNumerator'
  | 'frontDenominator' | 'ChFront' | 'rearNumerator' | 'rearDenominator'
  | 'ChRear' | 'PTFront' | 'PTRear' | 'allowedFront' | 'allowedRear'
  | 'articles' | 'place' | 'documentDate';

export type CarrossagePrintValues = Record<CarrossagePrintValueName, string>;

const length = (value: number | null): string =>
  value === null ? '' : `${formatCarrossageLength(value)} m`;

const weight = (value: number | null): string =>
  value === null ? '' : `${formatCarrossageWeight(value)} t`;

const enteredNumber = (value: string, decimals: 2 | 3, unit: string): string => {
  const parsed = parseCarrossageNumber(value);
  return parsed === null ? '' : `${parsed.toFixed(decimals).replace('.', ',')} ${unit}`;
};

const plain = (value: string): string => value.trim();

export function createCarrossagePrintValues(
  draft: CarrossageDraft,
  result: CarrossageResults,
): CarrossagePrintValues {
  return {
    builderName: plain(draft.builderName),
    builderAddress: plain(draft.builderAddress),
    builderPhone: plain(draft.builderPhone),
    ownerName: plain(draft.ownerName),
    bodyType: plain(draft.bodyType),
    genre: plain(draft.genre),
    brand: plain(draft.brand),
    vehicleType: plain(draft.vehicleType),
    vehicleIdentity: [
      plain(draft.vin),
      draft.registration.trim() ? `Immat. : ${plain(draft.registration)}` : '',
    ].filter(Boolean).join(' / '),
    energy: plain(draft.energy),
    fiscalPower: plain(draft.fiscalPower),
    seats: plain(draft.seats),
    F: length(parseCarrossageNumber(draft.F)),
    overallLength: enteredNumber(draft.overallLength, 2, 'm'),
    overallWidth: enteredNumber(draft.overallWidth, 2, 'm'),
    surface: result.surface === null ? '' : `${result.surface.toFixed(2).replace('.', ',')} m²`,
    insideLength: enteredNumber(draft.insideLength, 2, 'm'),
    insideWidth: enteredNumber(draft.insideWidth, 2, 'm'),
    sideHeight: enteredNumber(draft.sideHeight, 2, 'm'),
    PTC: enteredNumber(draft.PTC, 3, 't'),
    PC: enteredNumber(draft.PC, 3, 't'),
    M: enteredNumber(draft.M, 3, 't'),
    Ca: enteredNumber(draft.Ca, 3, 't'),
    pvFront: enteredNumber(draft.pvFront, 3, 't'),
    pvRear: enteredNumber(draft.pvRear, 3, 't'),
    allowedFront: enteredNumber(draft.allowedFront, 3, 't'),
    allowedRear: enteredNumber(draft.allowedRear, 3, 't'),
    articles: plain(draft.articles),
    place: plain(draft.place),
    documentDate: draft.documentDate
      ? new Intl.DateTimeFormat('fr-FR').format(new Date(`${draft.documentDate}T12:00:00`))
      : '',
    PV: weight(result.PV),
    P: weight(result.P),
    Ch: weight(result.Ch),
    Y: length(result.Y),
    usefulOverhang: length(result.usefulOverhang),
    maxOverhang: length(result.maxOverhang),
    FminusY: length(result.FminusY),
    ChFront: weight(result.ChFront),
    ChRear: weight(result.ChRear),
    passengerFront: weight(result.passengerFront),
    passengerRear: weight(result.passengerRear),
    PTFront: weight(result.PTFront),
    PTRear: weight(result.PTRear),
    frontNumerator: result.Y === null ? '' : formatCarrossageLength(result.Y),
    frontDenominator: parseCarrossageNumber(draft.F) === null
      ? ''
      : formatCarrossageLength(parseCarrossageNumber(draft.F)),
    rearNumerator: result.FminusY === null ? '' : formatCarrossageLength(result.FminusY),
    rearDenominator: parseCarrossageNumber(draft.F) === null
      ? ''
      : formatCarrossageLength(parseCarrossageNumber(draft.F)),
  };
}
