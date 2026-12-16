const SMALL_NUMBERS = [
  'zéro',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
];

const TENS: Record<number, string> = {
  20: 'vingt',
  30: 'trente',
  40: 'quarante',
  50: 'cinquante',
  60: 'soixante',
};

const MAX_DINARS_IN_WORDS = 999_999_999_999;

export function amountToFrenchWords(amount: number): string {
  if (!Number.isFinite(amount)) return 'Montant invalide';

  const totalMillimes = Math.round(Math.abs(amount) * 1000);
  const dinars = Math.floor(totalMillimes / 1000);
  if (dinars > MAX_DINARS_IN_WORDS) {
    throw new RangeError('Amount is too large to convert to French words.');
  }

  const millimes = totalMillimes % 1000;
  const dinarLabel = dinars <= 1 ? 'dinar tunisien' : 'dinars tunisiens';
  const millimeLabel = millimes === 1 ? 'millime' : 'millimes';
  const amountWords = `${integerToFrenchWords(dinars)} ${dinarLabel}${
    millimes > 0 ? ` et ${integerToFrenchWords(millimes)} ${millimeLabel}` : ''
  }`;

  return `${amount < 0 && totalMillimes > 0 ? 'Moins ' : ''}${capitalize(amountWords)}`;
}

function integerToFrenchWords(value: number, applyFinalAgreement = true): string {
  if (value < 100) return underOneHundred(value, applyFinalAgreement);
  if (value < 1000) {
    const hundreds = Math.floor(value / 100);
    const remainder = value % 100;
    const prefix = hundreds === 1 ? 'cent' : `${underOneHundred(hundreds)} cent`;
    return `${remainder === 0 && hundreds > 1 && applyFinalAgreement ? `${prefix}s` : prefix}${
      remainder > 0 ? ` ${underOneHundred(remainder, applyFinalAgreement)}` : ''
    }`;
  }
  if (value < 1_000_000) {
    const thousands = Math.floor(value / 1000);
    const remainder = value % 1000;
    const prefix =
      thousands === 1 ? 'mille' : `${integerToFrenchWords(thousands, false)} mille`;
    return `${prefix}${remainder > 0 ? ` ${integerToFrenchWords(remainder)}` : ''}`;
  }
  if (value < 1_000_000_000) {
    const millions = Math.floor(value / 1_000_000);
    const remainder = value % 1_000_000;
    const prefix = `${integerToFrenchWords(millions)} million${millions > 1 ? 's' : ''}`;
    return `${prefix}${remainder > 0 ? ` ${integerToFrenchWords(remainder)}` : ''}`;
  }

  const milliards = Math.floor(value / 1_000_000_000);
  const remainder = value % 1_000_000_000;
  const prefix = `${integerToFrenchWords(milliards)} milliard${milliards > 1 ? 's' : ''}`;
  return `${prefix}${remainder > 0 ? ` ${integerToFrenchWords(remainder)}` : ''}`;
}

function underOneHundred(value: number, applyFinalAgreement = true): string {
  if (value < SMALL_NUMBERS.length) return SMALL_NUMBERS[value];
  if (value < 20) return `dix-${SMALL_NUMBERS[value - 10]}`;
  if (value < 70) {
    const tens = Math.floor(value / 10) * 10;
    const units = value % 10;
    return units === 0
      ? TENS[tens]
      : units === 1
        ? `${TENS[tens]} et un`
        : `${TENS[tens]}-${SMALL_NUMBERS[units]}`;
  }
  if (value < 80) {
    return value === 71 ? 'soixante et onze' : `soixante-${underOneHundred(value - 60)}`;
  }
  const remainder = value - 80;
  if (remainder === 0) return applyFinalAgreement ? 'quatre-vingts' : 'quatre-vingt';
  return `quatre-vingt-${underOneHundred(remainder)}`;
}

function capitalize(value: string): string {
  return value.charAt(0).toLocaleUpperCase('fr-FR') + value.slice(1);
}
