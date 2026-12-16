import { amountToFrenchWords } from './amount-to-words';

describe('amountToFrenchWords', () => {
  it('converts Tunisian dinars and millimes into French words', () => {
    expect(amountToFrenchWords(1562.47)).toBe(
      'Mille cinq cent soixante-deux dinars tunisiens et quatre cent soixante-dix millimes',
    );
    expect(amountToFrenchWords(1201.9)).toBe(
      'Mille deux cent un dinars tunisiens et neuf cents millimes',
    );
  });

  it('handles singulars, zero, French number exceptions, and rounded millimes', () => {
    expect(amountToFrenchWords(0)).toBe('Zéro dinar tunisien');
    expect(amountToFrenchWords(1.001)).toBe('Un dinar tunisien et un millime');
    expect(amountToFrenchWords(71)).toBe('Soixante et onze dinars tunisiens');
    expect(amountToFrenchWords(80)).toBe('Quatre-vingts dinars tunisiens');
    expect(amountToFrenchWords(0.9999)).toBe('Un dinar tunisien');
  });

  it('uses the correct agreement before mille without changing standalone agreement', () => {
    expect(amountToFrenchWords(80_000)).toBe('Quatre-vingt mille dinars tunisiens');
    expect(amountToFrenchWords(200_000)).toBe('Deux cent mille dinars tunisiens');
    expect(amountToFrenchWords(280_000)).toBe(
      'Deux cent quatre-vingt mille dinars tunisiens',
    );
    expect(amountToFrenchWords(200_080)).toBe(
      'Deux cent mille quatre-vingts dinars tunisiens',
    );
  });
});
