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

export type CarrossagePrintPage = 'page1' | 'page2' | 'page3';

export interface CarrossagePrintField {
  name: string;
  source: CarrossagePrintValueName;
  page: CarrossagePrintPage;
  x: number;
  y: number;
  maxWidth: number;
  fontSize?: number;
  maxLines?: number;
  lineHeight?: number;
  alignment?: 'start' | 'center' | 'end';
}

const printLayout = [
  { name: 'builderName', source: 'builderName', page: 'page1', x: 144.5, y: 103.5, maxWidth: 303.3 },
  { name: 'builderAddress', source: 'builderAddress', page: 'page1', x: 47.5, y: 117, maxWidth: 300 },
  { name: 'builderPhone', source: 'builderPhone', page: 'page1', x: 350, y: 117, maxWidth: 199.3 },
  { name: 'ownerName', source: 'ownerName', page: 'page1', x: 296.8, y: 130.4, maxWidth: 252.5 },
  { name: 'bodyType', source: 'bodyType', page: 'page1', x: 148.1, y: 162, maxWidth: 401.2 },
  { name: 'genre', source: 'genre', page: 'page1', x: 79, y: 227, maxWidth: 209.4 },
  { name: 'brand', source: 'brand', page: 'page1', x: 86.1, y: 247, maxWidth: 202.3 },
  { name: 'vehicleType', source: 'vehicleType', page: 'page1', x: 74.2, y: 266, maxWidth: 214.2 },
  { name: 'wheelbase', source: 'F', page: 'page1', x: 109.6, y: 284, maxWidth: 178.8 },
  { name: 'vehicleIdentity', source: 'vehicleIdentity', page: 'page1', x: 100.3, y: 302, maxWidth: 188.1 },
  { name: 'energy', source: 'energy', page: 'page1', x: 125, y: 320, maxWidth: 163.4 },
  { name: 'fiscalPower', source: 'fiscalPower', page: 'page1', x: 125.2, y: 338, maxWidth: 163.2 },
  { name: 'seats', source: 'seats', page: 'page1', x: 161, y: 356, maxWidth: 127.4 },
  { name: 'allowedGrossWeight', source: 'PTC', page: 'page1', x: 73.2, y: 389, maxWidth: 215.2 },
  { name: 'overallLength', source: 'overallLength', page: 'page1', x: 134.9, y: 458, maxWidth: 153.5 },
  { name: 'overallWidth', source: 'overallWidth', page: 'page1', x: 107.4, y: 477, maxWidth: 181 },
  { name: 'surface', source: 'surface', page: 'page1', x: 112.9, y: 496, maxWidth: 175.5 },
  { name: 'usefulBodyLength', source: 'insideLength', page: 'page1', x: 134.9, y: 559, maxWidth: 153.5 },
  { name: 'usefulBodyWidth', source: 'insideWidth', page: 'page1', x: 128.9, y: 578, maxWidth: 159.5 },
  { name: 'sideHeight', source: 'sideHeight', page: 'page1', x: 156.4, y: 597, maxWidth: 132 },
  { name: 'centerOfGravity', source: 'Y', page: 'page1', x: 108, y: 660, maxWidth: 180.4 },
  { name: 'usefulOverhang', source: 'usefulOverhang', page: 'page1', x: 225, y: 666, maxWidth: 63.4 },
  { name: 'maximumOverhang', source: 'maxOverhang', page: 'page1', x: 225, y: 714, maxWidth: 63.4 },
  { name: 'grossWeightRight', source: 'PTC', page: 'page1', x: 448.4, y: 190, maxWidth: 100.8 },
  { name: 'unladenWeight', source: 'PV', page: 'page1', x: 398.6, y: 222, maxWidth: 150.6 },
  { name: 'chassisCabWeight', source: 'PC', page: 'page1', x: 360, y: 262, maxWidth: 189.3, fontSize: 6.5 },
  { name: 'spareEquipmentWeight', source: 'M', page: 'page1', x: 349, y: 300, maxWidth: 200.3, fontSize: 6.5 },
  { name: 'bodyEquipmentWeight', source: 'Ca', page: 'page1', x: 368, y: 340, maxWidth: 181.3, fontSize: 6.5 },
  { name: 'frontUnladenWeight', source: 'pvFront', page: 'page1', x: 348.4, y: 376, maxWidth: 200.9 },
  { name: 'rearUnladenWeight', source: 'pvRear', page: 'page1', x: 349.8, y: 414, maxWidth: 199.5 },
  { name: 'passengerWeight', source: 'P', page: 'page1', x: 323.5, y: 487, maxWidth: 225.8 },
  { name: 'frontPassengerWeight', source: 'passengerFront', page: 'page1', x: 341.1, y: 538, maxWidth: 208.1 },
  { name: 'rearPassengerWeight', source: 'passengerRear', page: 'page1', x: 342.5, y: 635, maxWidth: 206.8 },
  { name: 'payloadWeight', source: 'Ch', page: 'page1', x: 397.7, y: 701, maxWidth: 151.6 },
  { name: 'p2Wheelbase', source: 'F', page: 'page2', x: 148.6, y: 469, maxWidth: 400.7 },
  { name: 'p2GravityDistance', source: 'Y', page: 'page2', x: 422.9, y: 489, maxWidth: 126.4 },
  { name: 'p2UsefulOverhang', source: 'usefulOverhang', page: 'page2', x: 201, y: 507, maxWidth: 348.3 },
  { name: 'p2BodyLength', source: 'insideLength', page: 'page2', x: 197.6, y: 525, maxWidth: 351.7 },
  { name: 'p2FrontDistance', source: 'FminusY', page: 'page2', x: 449.2, y: 545, maxWidth: 100 },
  { name: 'frontNum', source: 'frontNumerator', page: 'page2', x: 319, y: 585, maxWidth: 40, fontSize: 6.5, alignment: 'center' },
  { name: 'frontDen', source: 'frontDenominator', page: 'page2', x: 319, y: 601, maxWidth: 40, fontSize: 6.5, alignment: 'center' },
  { name: 'frontChShare', source: 'ChFront', page: 'page2', x: 366, y: 585, maxWidth: 45, fontSize: 6.5 },
  { name: 'rearNum', source: 'rearNumerator', page: 'page2', x: 327, y: 615, maxWidth: 48, fontSize: 6.5, alignment: 'center' },
  { name: 'rearDen', source: 'rearDenominator', page: 'page2', x: 327, y: 631, maxWidth: 48, fontSize: 6.5, alignment: 'center' },
  { name: 'rearChShare', source: 'ChRear', page: 'page2', x: 374, y: 615, maxWidth: 45, fontSize: 6.5 },
  { name: 'frontPV', source: 'pvFront', page: 'page2', x: 146.8, y: 701, maxWidth: 141.6 },
  { name: 'frontPassengers', source: 'passengerFront', page: 'page2', x: 79.3, y: 721, maxWidth: 209.1 },
  { name: 'frontCh', source: 'ChFront', page: 'page2', x: 87, y: 758, maxWidth: 201.4 },
  { name: 'frontPT', source: 'PTFront', page: 'page2', x: 107.6, y: 778, maxWidth: 180.8 },
  { name: 'frontAllowed', source: 'allowedFront', page: 'page2', x: 170.4, y: 795, maxWidth: 118 },
  { name: 'rearPV', source: 'pvRear', page: 'page2', x: 408.6, y: 701, maxWidth: 140.7 },
  { name: 'rearPassengers', source: 'passengerRear', page: 'page2', x: 341.1, y: 721, maxWidth: 208.1 },
  { name: 'rearCh', source: 'ChRear', page: 'page2', x: 348.8, y: 758, maxWidth: 200.5 },
  { name: 'rearPT', source: 'PTRear', page: 'page2', x: 369.5, y: 778, maxWidth: 179.8 },
  { name: 'rearAllowed', source: 'allowedRear', page: 'page2', x: 434.8, y: 795, maxWidth: 114.4 },
  { name: 'articles', source: 'articles', page: 'page3', x: 331, y: 174, maxWidth: 218.3, fontSize: 6.7, maxLines: 2, lineHeight: 8 },
  { name: 'place', source: 'place', page: 'page3', x: 330.7, y: 674, maxWidth: 101.8, fontSize: 7 },
  { name: 'documentDate', source: 'documentDate', page: 'page3', x: 447.5, y: 674, maxWidth: 101.8, fontSize: 7 },
] as const satisfies readonly CarrossagePrintField[];

export const CARROSSAGE_PRINT_LAYOUT: readonly CarrossagePrintField[] = printLayout;
export type CarrossagePrintFieldName = (typeof printLayout)[number]['name'];
export type CarrossagePrintValues = Record<CarrossagePrintValueName, string>;

export interface CarrossagePrintTextLine {
  key: string;
  fieldName: string;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  textLength: number | null;
  anchor: 'start' | 'middle' | 'end';
  direction: 'ltr' | 'rtl';
}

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
    documentDate: draft.documentDate ? new Intl.DateTimeFormat('fr-FR').format(new Date(`${draft.documentDate}T12:00:00`)) : '',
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
    frontDenominator: parseCarrossageNumber(draft.F) === null ? '' : formatCarrossageLength(parseCarrossageNumber(draft.F)),
    rearNumerator: result.FminusY === null ? '' : formatCarrossageLength(result.FminusY),
    rearDenominator: parseCarrossageNumber(draft.F) === null ? '' : formatCarrossageLength(parseCarrossageNumber(draft.F)),
  };
}

export function getCarrossagePrintLines(
  page: CarrossagePrintPage,
  values: CarrossagePrintValues,
  calibrationMode = false,
): CarrossagePrintTextLine[] {
  return CARROSSAGE_PRINT_LAYOUT.filter((field) => field.page === page).flatMap((field, fieldIndex) => {
    const text = calibrationMode ? field.name : values[field.source];
    if (!text) return [];

    const fontSize = field.fontSize ?? 7;
    const maxChars = Math.max(1, Math.floor(field.maxWidth / (fontSize * 0.58)));
    const lines = field.maxLines === undefined || field.maxLines === 1
      ? [text]
      : wrapText(text, maxChars, field.maxLines);
    const direction = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u.test(text) ? 'rtl' : 'ltr';
    const anchor = field.alignment === 'center' ? 'middle' : field.alignment === 'end' ? 'end' : 'start';
    const x = anchor === 'middle'
      ? field.x + field.maxWidth / 2
      : direction === 'rtl' && anchor === 'start'
        ? field.x + field.maxWidth
        : anchor === 'end'
          ? field.x + field.maxWidth
          : field.x;

    return lines.map((line, index) => ({
      key: `${field.name}-${fieldIndex}-${index}`,
      fieldName: field.name,
      text: line,
      x,
      y: field.y + index * (field.lineHeight ?? 7),
      width: field.maxWidth,
      fontSize,
      textLength: line.length * fontSize * 0.62 > field.maxWidth ? field.maxWidth : null,
      anchor,
      direction,
    }));
  });
}

function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/u).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const parts = splitLongWord(word, maxChars);
    for (const part of parts) {
      const candidate = current ? `${current} ${part}` : part;
      if (candidate.length <= maxChars || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = part;
      }
    }
  }
  if (current) lines.push(current);

  if (lines.length <= maxLines) return lines;
  return [...lines.slice(0, maxLines - 1), lines.slice(maxLines - 1).join(' ')];
}

function splitLongWord(word: string, maxChars: number): string[] {
  if (word.length <= maxChars) return [word];
  const characters = Array.from(word);
  const chunks: string[] = [];
  for (let index = 0; index < characters.length; index += maxChars) {
    chunks.push(characters.slice(index, index + maxChars).join(''));
  }
  return chunks;
}
