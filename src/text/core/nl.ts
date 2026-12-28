// Dates, numbers and lists: what utils/dates.ts, number.ts, joinNL.ts and the choice of the language say.

export const nl = {
  weekdaysShort: ['MA', 'DI', 'WO', 'DO', 'VR', 'ZA', 'ZO'],
  /** The short weekday inside a sentence: "za 24 okt". */
  weekdaysInText: ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'],
  weekdaysLong: ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'],
  months: ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'],
  monthsShort: ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'],
  minutes: (m: number) => `${m} min`,
  /** How a training felt, compared with normal: the sheets and the screen after a training use the same words. */
  feel: { better: 'Beter', normal: 'Normaal', worse: 'Slechter' },
  /** The row on Vandaag once you said how it felt: the other questions are still open. */
  feelGiven: (word: string) => `Gevoel: ${word} · aanvullen`,
  hours: (h: number) => `${h} uur`,
  hoursMinutes: (h: number, m: number) => `${h} uur ${m} min`,
  listEnd: (start: string, last: string) => `${start} en ${last}`,
  oneSeparator: 'Gebruik maximaal één komma.',
  wholeNumbers: 'Dit veld rekent in hele getallen.',
  didYouMean: (value: string) => `Bedoel je ${value}? Gebruik een komma voor decimalen.`,
  /** What a tap on a quote does, read out: the words in the other language. */
  quoteShowOriginal: 'Origineel tonen',
  quoteShowDutch: 'Nederlandse vertaling tonen',
  /** The full-screen stage: its two icon buttons, the progress strip, and the mark on the choice the app advises. */
  back: 'Terug',
  close: 'Sluiten',
  screenOf: (at: number, of: number) => `Scherm ${at} van ${of}`,
  advised: 'advies',
};

export type CoreText = typeof nl;
