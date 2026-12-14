import { describe, expect, it } from 'vitest';
import type { RecoveryMetric } from '../models/metrics';
import { addDays } from '../utils/dates';
import { ignoredNightDates } from './shortNight';
import { resolveSleepNeed, sleepPattern, sleepPatternOn, sleepPatternSentence, sleepPatternWarn, shortSleepNow, sleepRowValue, SLEEP_INFO } from './sleepPattern';

// Alle getallen zijn nagemaakt.
const TODAY = '2026-12-14';
const night = (date: string, sleepMinutes: number | undefined, id = `intervals.icu:${date}`): RecoveryMetric => ({ id, date, sleepMinutes, source: 'garmin' } as RecoveryMetric);
// `minutes[0]` is vandaag, daarna elke dag verder terug.
const nights = (minutes: (number | undefined)[]): RecoveryMetric[] => minutes.map((m, i) => night(addDays(TODAY, -i), m));
const same = (n: number, minutes: number) => Array.from({ length: n }, () => minutes);

describe('sleepPattern (I-433 stap 1)', () => {
  it('zegt te weinig gegevens onder 10 gemeten nachten van de 14', () => {
    const p = sleepPattern({ metrics: nights(same(9, 300)), today: TODAY });
    expect(p.state).toBe('few');
    expect(p.nights).toBe(9);
    expect(p.averageMinutes).toBeUndefined();
    expect(sleepPatternSentence(p)).toBe('Nog te weinig nachten van je horloge om een patroon te zien.');
    expect(sleepRowValue(p)).toBe('nog te weinig nachten');
  });

  it('zegt dat het horloge niets doorgeeft zonder een enkele nacht', () => {
    const p = sleepPattern({ metrics: [], today: TODAY });
    expect(p.state).toBe('none');
    expect(sleepPatternSentence(p)).toBe('Je horloge geeft geen slaap door, dus hier staat niets.');
    expect(sleepRowValue(p)).toBeUndefined();
    // Een ochtend zonder slaap (alleen rusthartslag) is ook geen nacht.
    expect(sleepPattern({ metrics: [{ id: 'x', date: TODAY, restingHeartRate: 50, source: 'garmin' } as RecoveryMetric], today: TODAY }).state).toBe('none');
  });

  it('oude nachten buiten het venster tellen als te weinig, niet als niets', () => {
    expect(sleepPattern({ metrics: [night(addDays(TODAY, -40), 420)], today: TODAY }).state).toBe('few');
  });

  it('is genoeg bij een gemiddelde op of boven je grens', () => {
    const p = sleepPattern({ metrics: nights(same(14, 440)), today: TODAY });
    expect(p.state).toBe('enough');
    expect(p.averageMinutes).toBe(440);
    expect(sleepPatternSentence(p)).toBe('De laatste twee weken sliep je gemiddeld 7 u 20.');
    expect(sleepPatternWarn(p)).toBe(false);
    expect(sleepRowValue(p)).toBe('gemiddeld 7 u 20 in twee weken');
  });

  it('blijft kort bij een laag eigen gemiddelde: de grens is vast, nooit je eigen 28 dagen', () => {
    // Zes weken 5 u 45: het eigen gemiddelde van 28 dagen is 5 u 45, en dan is geen enkele nacht "afwijkend".
    const p = sleepPattern({ metrics: nights(same(14, 345)), today: TODAY });
    expect(p.state).toBe('short');
    expect(sleepPatternWarn(p)).toBe(true);
    expect(sleepPatternSentence(p)).toBe('De laatste twee weken sliep je gemiddeld 5 u 45, en 14 nachten onder 6 uur.');
  });

  it('is kort bij 4 of meer nachten onder 6 uur in de laatste 7, ook met een gemiddelde boven de grens', () => {
    // 4 korte nachten van 5 u 30 in de laatste week, de rest 9 uur: gemiddelde ruim boven 7 uur.
    const list = [330, 330, 330, 330, 540, 540, 540, ...same(7, 540)];
    const p = sleepPattern({ metrics: nights(list), today: TODAY });
    expect(p.averageMinutes).toBeGreaterThanOrEqual(420);
    expect(p.shortInLastWeek).toBe(4);
    expect(p.state).toBe('short');
    // Drie is niet genoeg.
    expect(sleepPattern({ metrics: nights([330, 330, 330, 540, 540, 540, 540, ...same(7, 540)]), today: TODAY }).state).toBe('enough');
    // Vier korte nachten van twee weken terug tellen niet voor de laatste week.
    expect(sleepPattern({ metrics: nights([540, 540, 540, 540, 540, 540, 540, 330, 330, 330, 330, 540, 540, 540]), today: TODAY }).state).toBe('enough');
  });

  it('telt een nacht die je Niet goed gemeten noemde niet mee, ook niet als gemeten nacht', () => {
    const metrics = nights(same(14, 440));
    metrics[2] = night(addDays(TODAY, -2), 120);
    const judgments = [{ date: addDays(TODAY, -2), verdict: 'niet_goed' as const, minutes: 120 }];
    const ignored = ignoredNightDates(judgments, metrics);
    const p = sleepPattern({ metrics, today: TODAY, ignored });
    expect(p.nights).toBe(13);
    expect(p.averageMinutes).toBe(440);
    expect(p.days.find((d) => d.date === addDays(TODAY, -2))?.minutes).toBeUndefined();
    // Zonder het oordeel trekt die nacht het gemiddelde omlaag.
    expect(sleepPattern({ metrics, today: TODAY }).averageMinutes).toBeLessThan(440);
  });

  it('telt twee bronnen op dezelfde dag één keer, de eerste bron in de vaste volgorde', () => {
    const metrics = [night(TODAY, 100, `health-connect:${TODAY}`), night(addDays(TODAY, -1), 100, `import:${addDays(TODAY, -1)}`), ...nights(same(14, 440))];
    const p = sleepPattern({ metrics, today: TODAY });
    expect(p.nights).toBe(14);
    expect(p.averageMinutes).toBe(440);
  });

  it('gebruikt je grens uit de instelling en kent alleen 7 u en 6 u 30', () => {
    const list = nights(same(14, 400));
    expect(sleepPattern({ metrics: list, today: TODAY, needMinutes: 420 }).state).toBe('short');
    expect(sleepPattern({ metrics: list, today: TODAY, needMinutes: 390 }).state).toBe('enough');
    expect(resolveSleepNeed(390)).toBe(390);
    expect(resolveSleepNeed(420)).toBe(420);
    expect(resolveSleepNeed(360)).toBe(420);
    expect(resolveSleepNeed('zes')).toBe(420);
    expect(resolveSleepNeed(undefined)).toBe(420);
  });

  it('negeert onzin in de minuten', () => {
    const p = sleepPattern({ metrics: nights([...same(10, 440), 0, -5, Number.NaN, 5000]), today: TODAY });
    expect(p.nights).toBe(10);
  });

  it('staat standaard aan en gaat alleen uit bij een uitdrukkelijk nee', () => {
    expect(sleepPatternOn(undefined)).toBe(true);
    expect(sleepPatternOn({})).toBe(true);
    expect(sleepPatternOn({ sleepPattern: false })).toBe(false);
  });

  it('zegt in geen enkele tekst iets over fasen, een score, een oorzaak of een gedachtestreepje', () => {
    const texts = [
      ...SLEEP_INFO,
      sleepPatternSentence(sleepPattern({ metrics: nights(same(14, 345)), today: TODAY })),
      sleepPatternSentence(sleepPattern({ metrics: nights(same(14, 440)), today: TODAY })),
      sleepPatternSentence(sleepPattern({ metrics: [], today: TODAY })),
    ].join(' ');
    expect(texts).not.toMatch(/[–—]/);
    expect(texts).not.toMatch(/alcohol|wiet|stress|score van|diepe slaap|rem/i);
  });

  it('shortSleepNow: kort patroon of een korte nacht in de laatste twee, niet bij een Niet goed gemeten nacht', () => {
    expect(shortSleepNow(undefined)).toBe(false);
    expect(shortSleepNow(sleepPattern({ metrics: nights(same(14, 345)), today: TODAY }))).toBe(true);
    // Gemiddeld ruim genoeg, maar gisteren 5 u 30.
    expect(shortSleepNow(sleepPattern({ metrics: nights([540, 330, ...same(12, 540)]), today: TODAY }))).toBe(true);
    // Een korte nacht van drie dagen terug telt niet meer.
    expect(shortSleepNow(sleepPattern({ metrics: nights([540, 540, 330, ...same(11, 540)]), today: TODAY }))).toBe(false);
    // Die korte nacht noemde je Niet goed gemeten: weggelaten.
    const m = nights([540, 330, ...same(12, 540)]);
    const ignored = ignoredNightDates([{ date: addDays(TODAY, -1), verdict: 'niet_goed' as const, minutes: 330 }], m);
    expect(shortSleepNow(sleepPattern({ metrics: m, today: TODAY, ignored }))).toBe(false);
    // Te weinig gegevens, maar vandaag 5 u: ook dan zwijgen.
    expect(shortSleepNow(sleepPattern({ metrics: nights([300, 480]), today: TODAY }))).toBe(true);
  });
});
