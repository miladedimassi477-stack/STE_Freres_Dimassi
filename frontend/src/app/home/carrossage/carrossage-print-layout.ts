import {
  formatCarrossageLength,
  formatCarrossageWeight,
  parseCarrossageNumber,
  type CarrossageDraft,
  type CarrossageResults,
} from './carrossage-calculations';

const printLayout = {
  page1: [
    { name: 'builderName', x: 144.5, y: 103.5, width: 303.3, maxLines: 1 },
    { name: 'builderAddress', x: 47.5, y: 117, width: 300, maxLines: 1 },
    { name: 'builderPhone', x: 350, y: 117, width: 199.3, maxLines: 1 },
    { name: 'ownerName', x: 296.8, y: 130.4, width: 252.5, maxLines: 1 },
    { name: 'bodyType', x: 148.1, y: 143.8, width: 401.2, maxLines: 1 },
    { name: 'genre', x: 79, y: 190.2, width: 209.4 },
    { name: 'brand', x: 86.1, y: 203.6, width: 202.3 },
    { name: 'vehicleType', x: 74.2, y: 217, width: 214.2 },
    { name: 'F', x: 109.6, y: 230.4, width: 178.8 },
    { name: 'vehicleIdentity', x: 100.3, y: 243.7, width: 188.1 },
    { name: 'energy', x: 125, y: 257.1, width: 163.4 },
    { name: 'fiscalPower', x: 125.2, y: 270.5, width: 163.2 },
    { name: 'seats', x: 161, y: 283.9, width: 127.4 },
    { name: 'PTC', x: 73.2, y: 310.5, width: 215.2 },
    { name: 'overallLength', x: 134.9, y: 361.7, width: 153.5 },
    { name: 'overallWidth', x: 107.4, y: 375.1, width: 181 },
    { name: 'surface', x: 112.9, y: 388.5, width: 175.5 },
    { name: 'insideLength', x: 134.9, y: 426.4, width: 153.5 },
    { name: 'insideWidth', x: 128.9, y: 439.8, width: 159.5 },
    { name: 'sideHeight', x: 156.4, y: 453.2, width: 132 },
    { name: 'Y', x: 70.9, y: 493, width: 217.5 },
    { name: 'usefulOverhang', x: 196.4, y: 506.3, width: 92 },
    { name: 'maxOverhang', x: 159.1, y: 533, width: 129.3 },
    { name: 'PTC', x: 448.4, y: 166.1, width: 100.8 },
    { name: 'PV', x: 398.6, y: 192.7, width: 150.6 },
    { name: 'PC', x: 360, y: 218, width: 189.3, fontSize: 6.5 },
    { name: 'M', x: 349, y: 244.5, width: 200.3, fontSize: 6.5 },
    { name: 'Ca', x: 368, y: 271, width: 181.3, fontSize: 6.5 },
    { name: 'pvFront', x: 348.4, y: 298.7, width: 200.9 },
    { name: 'pvRear', x: 349.8, y: 325.3, width: 199.5 },
    { name: 'P', x: 323.5, y: 378.4, width: 225.8 },
    { name: 'passengerFront', x: 341.1, y: 418.2, width: 208.1 },
    { name: 'passengerRear', x: 342.5, y: 484.5, width: 206.8 },
    { name: 'Ch', x: 397.7, y: 537.7, width: 151.6 },
  ],
  page2: [
    { name: 'F', x: 148.6, y: 450, width: 400.7 },
    { name: 'Y', x: 422.9, y: 463.4, width: 126.4 },
    { name: 'usefulOverhang', x: 201, y: 476.8, width: 348.3 },
    { name: 'insideLength', x: 197.6, y: 490.2, width: 351.7 },
    { name: 'FminusY', x: 449.2, y: 503.6, width: 100 },
    { name: 'frontNumerator', x: 319, y: 556, width: 40, fontSize: 6.5, align: 'center' },
    { name: 'frontDenominator', x: 319, y: 571, width: 40, fontSize: 6.5, align: 'center' },
    { name: 'ChFront', x: 366, y: 556, width: 45, fontSize: 6.5 },
    { name: 'rearNumerator', x: 327, y: 596, width: 48, fontSize: 6.5, align: 'center' },
    { name: 'rearDenominator', x: 327, y: 611, width: 48, fontSize: 6.5, align: 'center' },
    { name: 'ChRear', x: 374, y: 596, width: 45, fontSize: 6.5 },
    { name: 'pvFront', x: 146.8, y: 666.4, width: 141.6 },
    { name: 'passengerFront', x: 79.3, y: 693, width: 209.1 },
    { name: 'ChFront', x: 87, y: 706.4, width: 201.4 },
    { name: 'PTFront', x: 107.6, y: 719.8, width: 180.8 },
    { name: 'allowedFront', x: 170.4, y: 733.2, width: 118 },
    { name: 'pvRear', x: 408.6, y: 666.4, width: 140.7 },
    { name: 'passengerRear', x: 341.1, y: 693, width: 208.1 },
    { name: 'ChRear', x: 348.8, y: 706.4, width: 200.5 },
    { name: 'PTRear', x: 369.5, y: 719.8, width: 179.8 },
    { name: 'allowedRear', x: 434.8, y: 733.2, width: 114.4 },
  ],
  page3: [
    { name: 'articles', x: 331, y: 78, width: 218.3, fontSize: 6.7, maxLines: 2, lineHeight: 8 },
    { name: 'place', x: 330.7, y: 212.4, width: 101.8, fontSize: 7 },
    { name: 'documentDate', x: 447.5, y: 212.4, width: 101.8, fontSize: 7 },
  ],
} as const;

export type CarrossagePrintPage = keyof typeof printLayout;
export type CarrossagePrintFieldName =
  (typeof printLayout)[CarrossagePrintPage][number]['name'];
export type CarrossagePrintValues = Record<CarrossagePrintFieldName, string>;

export interface CarrossagePrintField {
  name: CarrossagePrintFieldName;
  x: number;
  y: number;
  width: number;
  fontSize?: number;
  maxLines?: number;
  lineHeight?: number;
  align?: 'start' | 'center' | 'end';
}

export const CARROSSAGE_PRINT_LAYOUT: Record<
  CarrossagePrintPage,
  readonly CarrossagePrintField[]
> = printLayout;

export interface CarrossagePrintTextLine {
  key: string;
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
): CarrossagePrintTextLine[] {
  return CARROSSAGE_PRINT_LAYOUT[page].flatMap((field, fieldIndex) => {
    const text = values[field.name];
    if (!text) return [];

    const fontSize = field.fontSize ?? 7;
    const maxChars = Math.max(1, Math.floor(field.width / (fontSize * 0.58)));
    const lines = wrapText(text, maxChars, field.maxLines ?? 1);
    const direction = /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u.test(text) ? 'rtl' : 'ltr';
    const anchor = field.align === 'center' ? 'middle' : field.align === 'end' ? 'end' : 'start';
    const x = anchor === 'middle'
      ? field.x + field.width / 2
      : direction === 'rtl' && anchor === 'start'
        ? field.x + field.width
        : anchor === 'end'
          ? field.x + field.width
          : field.x;

    return lines.map((line, index) => ({
      key: `${field.name}-${fieldIndex}-${index}`,
      text: line,
      x,
      y: field.y + index * (field.lineHeight ?? 7),
      width: field.width,
      fontSize,
      textLength: line.length * fontSize * 0.62 > field.width ? field.width : null,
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
