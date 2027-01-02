import type { HeartRateBasis } from '../body/heartRateZones';
import { describe, it, expect } from 'vitest';
import type { InfluenceEntry, InfluenceReasonNote } from '../../models/influence';
import type { RecoveryMetric } from '../../models/metrics';
import type { SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';
import { EARLIER_DATES, EASY, TEMPLATES, context, runLog } from '../../test/fixtures/runLogs';
import { InfluenceCalculator, alcoholAmounts, groupOf, hasAnythingToShow, influenceEffects, looksLike, morningOf, occurrencesOf, recordedCounts, shownFor, effectsOfGroup, type EffectsInput } from './influenceEffects';
import { headline, outsideSentence, researchLine, signed, tooFewLine, countLine, factSentence, fewLine, scaleFor, looksLikeText } from './influenceText';

// Made-up data: a calm series of mornings.
const START = '2026-08-20';
const DAYS = 66;

const rest = (i: number) => 49 + (i % 3);
const hrv = (i: number) => 58 + (i % 4);
const sleep = (i: number) => 420 + (i % 5) * 5;

function metrics(over: Record<string, Partial<RecoveryMetric>> = {}): RecoveryMetric[] {
  return Array.from({ length: DAYS }, (_, i) => {
    const date = addDays(START, i);
    return { id: `m${i}`, date, restingHeartRate: rest(i), hrv: hrv(i), sleepMinutes: sleep(i), source: 'garmin' as const, ...over[date] };
  });
}

const entry = (id: string, date: string, reasons: InfluenceReasonNote[], extra: Partial<InfluenceEntry> = {}): InfluenceEntry => ({
  id,
  date,
  reasons,
  updatedAt: '2026-10-24T08:00:00.000Z',
  ...extra,
});

const alcohol = (amount: 'weinig' | 'matig' | 'veel'): InfluenceReasonNote => ({ reason: 'alcohol', amount });

// The mornings on which it showed: the evening before is the day in the calendar.
function nights(mornings: string[], note: InfluenceReasonNote, prefix = 'n'): InfluenceEntry[] {
  return mornings.map((m, i) => entry(`${prefix}${i}`, addDays(m, -1), [note]));
}

const base = (over: Partial<EffectsInput> = {}): EffectsInput => ({ entries: [], metrics: metrics(), logs: [], templates: TEMPLATES, program: null, ...over });

const MORNINGS = ['2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11'];
const bumped = (mornings: string[], by: { restingHeartRate?: number; hrv?: number; sleepMinutes?: number }) =>
  Object.fromEntries(mornings.map((m) => [m, by]));

describe('which morning a note touches', () => {
  it('with a training it is the day of the training, on a day the day after', () => {
    expect(morningOf({ date: '2026-10-10', logId: 'l1' })).toBe('2026-10-10');
    expect(morningOf({ date: '2026-10-10' })).toBe('2026-10-11');
  });

  it('counts a reason once per morning, also if it is on the day and with the training', () => {
    const entries = [entry('a', '2026-10-09', [alcohol('matig')]), entry('b', '2026-10-10', [alcohol('matig')], { logId: 'l1' })];
    expect(occurrencesOf(entries)).toHaveLength(1);
  });

  it('puts alcohol apart per amount and otherwise per own word', () => {
    expect(groupOf(alcohol('matig')).name).toBe('Alcohol, 3 tot 5 glazen');
    expect(groupOf(alcohol('weinig')).key).not.toBe(groupOf(alcohol('veel')).key);
    expect(groupOf({ reason: 'anders', label: ' Reizen ' }).key).toBe(groupOf({ reason: 'anders', label: 'reizen' }).key);
  });
});

describe('resting heart rate, HRV and sleep the morning after', () => {
  const input = base({
    entries: nights(MORNINGS, alcohol('matig')),
    metrics: metrics(bumped(MORNINGS, { restingHeartRate: 57, hrv: 46, sleepMinutes: 385 })),
  });
  const effects = influenceEffects(input);
  const of = (m: string) => effects.find((e) => e.measure === m && e.group.reason === 'alcohol')!;

  it('gives per time the difference with your own fluctuation and whether it falls outside', () => {
    const e = of('restingHr');
    expect(e.count).toBe(4);
    expect(e.enough).toBe(true);
    expect(e.points.every((p) => p.outside)).toBe(true);
    expect(e.meanDiff).toBeGreaterThan(6);
    expect(e.meanDiff).toBeLessThan(8);
    expect(e.outsideCount).toBe(4);
    expect(outsideSentence(e)).toBe('Alle 4 keer buiten je schommeling.');
    expect(of('hrv').meanDiff).toBeLessThan(-10);
    expect(of('sleep').meanDiff).toBeLessThan(-30);
  });

  it('leaves the other recorded mornings out of the band, so that a reason does not pollute its own band', () => {
    const near = '2026-10-12';
    const withNeighbour = base({
      entries: [...nights(MORNINGS, alcohol('matig')), ...nights([near], { reason: 'stress' }, 's')],
      metrics: metrics({ ...bumped(MORNINGS, { restingHeartRate: 57 }), [near]: { restingHeartRate: 60 }, [addDays(near, -1)]: { restingHeartRate: 60 } }),
    });
    const point = new InfluenceCalculator(withNeighbour).pointAt('restingHr', '2026-10-11');
    const calc = new InfluenceCalculator(base({ entries: nights(MORNINGS, alcohol('matig')), metrics: metrics(bumped(MORNINGS, { restingHeartRate: 57 })) }));
    // The other mornings, also your own earlier ones, do not count, so the middle value stays 50.
    expect(point!.center).toBe(50);
    expect(calc.pointAt('restingHr', '2026-10-11')!.center).toBe(50);
  });

  it('calculates with the median: one outlier in the four weeks before does not change the band', () => {
    const plain = new InfluenceCalculator(base({ entries: nights(MORNINGS, alcohol('matig')) })).pointAt('restingHr', '2026-10-11')!;
    const spiky = new InfluenceCalculator(base({ entries: nights(MORNINGS, alcohol('matig')), metrics: metrics({ '2026-10-06': { restingHeartRate: 90 } }) })).pointAt('restingHr', '2026-10-11')!;
    expect(spiky.center).toBe(plain.center);
    expect(spiky.high - spiky.low).toBeCloseTo(plain.high - plain.low, 5);
  });

  it('needs at least a week of own days', () => {
    const few = base({ entries: nights(['2026-08-25'], alcohol('matig')), metrics: metrics() });
    expect(new InfluenceCalculator(few).pointAt('restingHr', '2026-08-25')).toBeUndefined();
  });

  it('counts nights you did not let count for heart rate', () => {
    const flagged = nights(MORNINGS, alcohol('matig')).map((e) => ({ ...e, excludeHeartRate: true }));
    const e = influenceEffects(base({ entries: flagged, metrics: metrics(bumped(MORNINGS, { restingHeartRate: 57 })) })).find((x) => x.measure === 'restingHr')!;
    expect(e.count).toBe(4);
  });

  it('gives below 3 times only the number of times and no number to show', () => {
    const two = base({ entries: nights(MORNINGS.slice(0, 2), alcohol('veel')), metrics: metrics(bumped(MORNINGS.slice(0, 2), { restingHeartRate: 62 })) });
    const e = influenceEffects(two).find((x) => x.measure === 'restingHr')!;
    expect(e.count).toBe(2);
    expect(e.enough).toBe(false);
    expect(shownFor([e], 'restingHr')).toEqual([]);
    expect(hasAnythingToShow([e])).toBe(false);
  });

  it('keeps the amounts of alcohol apart', () => {
    const mixed = base({
      entries: [...nights(MORNINGS.slice(0, 3), alcohol('matig')), ...nights(MORNINGS.slice(3), alcohol('weinig'), 'w')],
      metrics: metrics(bumped(MORNINGS, { restingHeartRate: 57 })),
    });
    const list = influenceEffects(mixed).filter((e) => e.measure === 'restingHr');
    expect(list.map((e) => [e.group.amount, e.count]).sort()).toEqual([['matig', 3], ['weinig', 1]]);
    expect(alcoholAmounts(mixed.entries)).toEqual([{ amount: 'weinig', count: 1 }, { amount: 'matig', count: 3 }, { amount: 'veel', count: 0 }]);
  });

  it('sorts by how big the difference is', () => {
    const entries = [...nights(MORNINGS.slice(0, 3), { reason: 'stress' }, 's'), ...nights(['2026-09-22', '2026-09-29', '2026-10-06'], alcohol('veel'), 'v')];
    const m = metrics({ ...bumped(MORNINGS.slice(0, 3), { restingHeartRate: 53 }), ...bumped(['2026-09-22', '2026-09-29', '2026-10-06'], { restingHeartRate: 62 }) });
    const shown = shownFor(influenceEffects(base({ entries, metrics: m })), 'restingHr');
    expect(shown.map((e) => e.group.reason)).toEqual(['alcohol', 'stress']);
  });

  it('says in a heading sentence only what falls clearly outside the band', () => {
    const grouped = effectsOfGroup(effects, 'alcohol:matig');
    const parts = headline(grouped.get('restingHr')!.group, grouped)!;
    const text = parts.map((p) => ('text' in p ? p.text : p.num)).join('');
    expect(text).toContain('Na 3 tot 5 glazen ligt je rusthartslag de ochtend erna gemiddeld 7 hoger');
    expect(text).toContain('je HRV');
    expect(text).toContain('minuten korter');
    expect(parts.some((p) => 'num' in p)).toBe(true);
  });

  it('says nothing in the heading sentence if everything falls within the band', () => {
    const calm = influenceEffects(base({ entries: nights(MORNINGS, alcohol('weinig')), metrics: metrics(bumped(MORNINGS, { restingHeartRate: 51 })) }));
    const grouped = effectsOfGroup(calm, 'alcohol:weinig');
    expect(headline(grouped.get('restingHr')!.group, grouped)).toBeUndefined();
  });

  it('names what is still too little, without an instruction', () => {
    const entries = [...nights(MORNINGS.slice(0, 2), { reason: 'wiet' }), ...nights(MORNINGS.slice(2, 3), { reason: 'laat_gegeten' }, 'l'), ...nights(MORNINGS, alcohol('matig'), 'a')];
    expect(recordedCounts(entries).map((c) => [c.group.key, c.count])).toEqual([['alcohol:matig', 4], ['wiet', 2], ['laat_gegeten', 1]]);
    const line = tooFewLine(entries)!;
    expect(line).toContain('wiet (2 keer)');
    expect(line).toContain('laat gegeten (1 keer)');
    expect(line).not.toMatch(/nog \d keer nodig/);
    expect(tooFewLine(nights(MORNINGS, alcohol('matig')))).toBeUndefined();
  });

  it('writes a minus with the minus sign and a plus for more', () => {
    expect(signed(7)).toBe('+7');
    expect(signed(-12)).toBe('−12');
    expect(signed(0.2)).toBe('0');
  });
});

describe('onderzoeksregels', () => {
  it('are only there for alcohol and weed and only with numbers from the research', () => {
    expect(researchLine(groupOf(alcohol('matig')), 'restingHr')).toBe('Onderzoek vindt bij 3 tot 5 glazen 4 tot 8 slagen hoger.');
    expect(researchLine(groupOf(alcohol('matig')), 'hrv')).toContain('6 tot 15 ms lager');
    expect(researchLine(groupOf(alcohol('veel')), 'restingHr')).toContain('8 tot 15 slagen');
    expect(researchLine(groupOf({ reason: 'wiet' }), 'paceHr')).toContain('14 tot 18 slagen');
    expect(researchLine(groupOf({ reason: 'stress' }), 'restingHr')).toBeUndefined();
    expect(researchLine(groupOf(alcohol('matig')), 'effort')).toBeUndefined();
    expect(researchLine(groupOf({ reason: 'alcohol' }), 'restingHr')).toBeUndefined();
  });
});

describe('zwaarte', () => {
  const logAt = (id: string, date: string, feel: 'better' | 'normal' | 'worse'): SessionLog => ({
    id, templateId: 'x', type: 'cardio', completedDate: date, completedAt: `${date}T08:00:00.000Z`, variant: 'custom', durationMinutes: 40, subjectiveFeel: feel, source: 'manual',
  });
  it('compares how a training felt with your normal trainings of the four weeks before', () => {
    const normal = ['2026-09-22', '2026-09-24', '2026-09-26', '2026-09-30', '2026-10-02', '2026-10-05'].map((d, i) => logAt(`n${i}`, d, 'normal'));
    const heavy = ['2026-10-08', '2026-10-10', '2026-10-12'].map((d, i) => logAt(`h${i}`, d, 'worse'));
    const entries = heavy.map((l, i) => entry(`e${i}`, l.completedDate, [alcohol('matig')], { logId: l.id }));
    const e = influenceEffects(base({ entries, logs: [...normal, ...heavy] })).find((x) => x.measure === 'effort')!;
    expect(e.count).toBe(3);
    expect(e.points.every((p) => p.outside)).toBe(true);
    expect(e.meanDiff).toBe(2);
  });
});

describe('heart rate at an easy pace', () => {
  const cool = { tempC: 12, feelsC: 11, windKmh: 10, gustKmh: 18, rainMm: 0, source: 'lookup' as const };
  const earlier = EARLIER_DATES.map((date, i) => runLog({ id: `e${i}`, date, spec: { ...EASY, seed: 10 + i }, conditions: cool, strap: true }));
  const subject = (hr: number) => runLog({ id: 's', date: '2026-10-18', spec: { ...EASY, hr, seed: 99 }, conditions: cool, strap: true });
  const run = (logs: SessionLog[]) => ({ hr: { lthr: 170, restingHr: 50 }, legs: context(logs).legs, chestStrap: true });

  it('uses the existing comparison and gives the difference in beats', () => {
    const logs = [...earlier, subject(150)];
    const input = base({ entries: [entry('r', '2026-10-18', [{ reason: 'wiet' }], { logId: 's' })], logs, run: run(logs) });
    const p = new InfluenceCalculator(input).pointAt('paceHr', '2026-10-18')!;
    expect(p.diff).toBeGreaterThan(6);
    expect(p.diff).toBeLessThan(10);
    expect(p.outside).toBe(true);
  });

  it('sees an ordinary little run as within the fluctuation', () => {
    const logs = [...earlier, subject(143)];
    const input = base({ entries: [entry('r', '2026-10-18', [{ reason: 'wiet' }], { logId: 's' })], logs, run: run(logs) });
    expect(new InfluenceCalculator(input).pointAt('paceHr', '2026-10-18')!.outside).toBe(false);
  });

  it('reads a run with the numbers of its own day', () => {
    const logs = [...earlier, subject(150)];
    const at = (hr: HeartRateBasis) => new InfluenceCalculator(base({ logs, run: { ...run(logs), hr } })).pointAt('paceHr', '2026-10-18');
    const then = at({ lthr: 170, restingHr: 50 });
    expect(at((day) => ({ lthr: day === '2026-10-18' ? 170 : 200, restingHr: 50 }))).toEqual(then);
    expect(at({ lthr: 200, restingHr: 50 })).not.toEqual(then);
  });

  it('is not there without running data', () => {
    const logs = [...earlier, subject(150)];
    expect(new InfluenceCalculator(base({ logs })).pointAt('paceHr', '2026-10-18')).toBeUndefined();
  });
});

describe('looks like', () => {
  // Four times alcohol (+8) against ordinary mornings without a note, around 50: this morning is at +8.
  const wine = ['2026-10-01', '2026-10-05', '2026-10-09', '2026-10-13'];
  const entries = nights(wine, alcohol('matig'), 'a');
  const mm = (now: number, extra: Record<string, Partial<RecoveryMetric>> = {}) => metrics({ ...bumped(wine, { restingHeartRate: 58 }), '2026-10-20': { restingHeartRate: now }, ...extra });
  const ask = (now: number, over: Record<string, unknown> = {}, list = entries, extra: Record<string, Partial<RecoveryMetric>> = {}) =>
    looksLike({ ...base({ entries: list, metrics: mm(now, extra) }), cause: 'patroon', measure: 'restingHr', date: '2026-10-20', ...over });

  it('gives an answer if only alcohol is recorded, against your ordinary mornings', () => {
    const r = ask(58)!;
    expect(r.group.key).toBe('alcohol:matig');
    expect(r.times).toBe(4);
    expect(r.otherTimes).toBeGreaterThanOrEqual(4);
    expect(looksLikeText(r).line).toBe(`Uit 4 keer met die reden en ${r.otherTimes} keer zonder. Zeker is het niet.`);
  });

  it('says nothing if the value fits your ordinary mornings', () => {
    expect(ask(50)).toBeUndefined();
    expect(ask(51)).toBeUndefined();
  });

  it('says nothing with fewer than 4 times with the reason', () => {
    expect(ask(58, {}, entries.slice(0, 3))).toBeUndefined();
  });

  it('says nothing if the bands touch each other', () => {
    expect(ask(58, {}, entries, { '2026-10-02': { restingHeartRate: 58 }, '2026-10-03': { restingHeartRate: 58 } })).toBeUndefined();
  });

  it('another reason is not the other side: mornings with that reason do not count as ordinary', () => {
    const stress = nights(['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27'], { reason: 'stress' }, 's');
    const r = ask(58, {}, [...entries, ...stress], bumped(['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27'], { restingHeartRate: 58 }))!;
    expect(r.group.key).toBe('alcohol:matig');
  });

  it('answers only for a pattern or without a choice', () => {
    expect(ask(58, { cause: undefined })).toBeDefined();
    expect(ask(58, { cause: 'uit' })).toBeUndefined();
    expect(ask(58, { cause: 'weet' })).toBeUndefined();
  });

  it('uses for weed only your own times', () => {
    const r = ask(58, {}, nights(wine, { reason: 'wiet' }, 'w'))!;
    expect(r.group.reason).toBe('wiet');
    expect(r.times).toBe(4);
  });
});

describe('what does not count stays out of the bands', () => {
  const morning = '2026-10-11';
  const at = (over: Partial<EffectsInput>) => new InfluenceCalculator(base({ entries: nights([morning], alcohol('matig')), ...over }));

  it('a night without a reason that does not count takes no part in the band', () => {
    const odd = Array.from({ length: 14 }, (_, i) => addDays('2026-09-25', i));
    const high = Object.fromEntries(odd.map((d) => [d, { restingHeartRate: 70 }]));
    const withOdd = at({ metrics: metrics(high) }).pointAt('restingHr', morning)!;
    const flagged = odd.map((d, i) => entry(`x${i}`, addDays(d, -1), [], { excludeHeartRate: true }));
    const skipped = at({ entries: [...nights([morning], alcohol('matig')), ...flagged], metrics: metrics(high) }).pointAt('restingHr', morning)!;
    expect(withOdd.center).toBeGreaterThan(50);
    expect(skipped.center).toBe(50);
  });

  it('a night you called not well measured does not count for sleep and HRV, but for resting heart rate without fail', () => {
    const days = ['2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09'];
    const low = Object.fromEntries(days.map((d) => [d, { hrv: 20, sleepMinutes: 120 }]));
    const judgments = days.map((d) => ({ date: d, verdict: 'niet_goed' as const, minutes: 120 }));
    const plain = at({ metrics: metrics(low) });
    const judged = at({ metrics: metrics(low), nightJudgments: judgments });
    expect(plain.pointAt('hrv', morning)!.center).toBeLessThan(judged.pointAt('hrv', morning)!.center);
    expect(judged.pointAt('sleep', morning)!.center).toBeGreaterThan(400);
  });

  it('a training without a reason that does not count stays out of the band of heaviness', () => {
    const logAt = (id: string, date: string, feel: 'normal' | 'worse'): SessionLog => ({
      id, templateId: 'x', type: 'cardio', completedDate: date, completedAt: `${date}T08:00:00.000Z`, variant: 'custom', durationMinutes: 40, subjectiveFeel: feel, source: 'manual',
    });
    const normal = ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04'].map((d, i) => logAt(`n${i}`, d, 'normal'));
    const heavy = ['2026-10-05', '2026-10-06', '2026-10-07', '2026-10-08', '2026-10-09'].map((d, i) => logAt(`h${i}`, d, 'worse'));
    const target = logAt('t', '2026-10-10', 'worse');
    const entriesFor = (skip: boolean) => [entry('e', '2026-10-10', [alcohol('matig')], { logId: 't' }), ...(skip ? heavy.map((l, i) => entry(`s${i}`, l.completedDate, [], { logId: l.id, excludeHeartRate: true })) : [])];
    const without = new InfluenceCalculator(base({ entries: entriesFor(false), logs: [...normal, ...heavy, target] })).pointAt('effort', '2026-10-10')!;
    const withSkip = new InfluenceCalculator(base({ entries: entriesFor(true), logs: [...normal, ...heavy, target] })).pointAt('effort', '2026-10-10')!;
    expect(withSkip.center).toBe(0);
    expect(without.center).toBeGreaterThan(0);
  });

  it('with a reason a night that does not count does count as a point', () => {
    const flagged = nights(['2026-09-20', '2026-09-27', '2026-10-04'], alcohol('matig')).map((e) => ({ ...e, excludeHeartRate: true }));
    const e = influenceEffects(base({ entries: flagged, metrics: metrics(bumped(['2026-09-20', '2026-09-27', '2026-10-04'], { restingHeartRate: 57 })) })).find((x) => x.measure === 'restingHr')!;
    expect(e.count).toBe(3);
  });
});

describe('the sentences under the strip', () => {
  const MORNS = ['2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11'];
  const input = base({ entries: nights(MORNS, alcohol('matig')), metrics: metrics(bumped(MORNS, { restingHeartRate: 57, hrv: 46, sleepMinutes: 385 })) });
  const effects = influenceEffects(input);
  const pick = (m: string) => effects.find((e) => e.measure === m)!;

  it('counts the times and what fell outside', () => {
    expect(countLine(pick('restingHr'))).toBe('4 keer \u00b7 elke keer erbuiten');
  });

  it('gives per measurement one factual sentence without a verdict', () => {
    expect(factSentence(pick('restingHr'))).toBe('Alle 4 keer buiten je schommeling.');
    expect(factSentence(pick('hrv'))).toMatch(/^Alle 4 keer buiten je schommeling\. Dat is \d+% onder je gemiddelde van \d+ ms\.$/);
    expect(factSentence(pick('sleep'))).toContain('Gemiddeld 6 u 25 tegen');
    expect(factSentence(pick('sleep'))).toContain('De duur is betrouwbaarder dan de fasen');
    for (const m of ['restingHr', 'hrv', 'sleep']) expect(factSentence(pick(m))).not.toMatch(/helaas|[\u2013\u2014]/);
  });

  it('says below 3 times only how much there is, without an instruction', () => {
    expect(fewLine('effort', 2)).toBe('Nog te weinig: 2 trainingen met een zwaarte. Vanaf 3 staat het hier.');
    expect(fewLine('restingHr', 1)).toContain('1 ochtend met een rusthartslag');
    expect(fewLine('hrv', 0)).toContain('Nog niets');
    expect(fewLine('effort', 2)).not.toMatch(/nog \d keer nodig/);
  });
});

describe('the scale of a measurement', () => {
  it('is the same for all reasons and fits around the biggest deviation and the band', () => {
    const MORNS = ['2026-09-20', '2026-09-27', '2026-10-04'];
    const effects = influenceEffects(base({ entries: nights(MORNS, alcohol('veel')), metrics: metrics(bumped(MORNS, { restingHeartRate: 60 })) }));
    const e = effects.find((x) => x.measure === 'restingHr')!;
    expect(scaleFor([e])).toBeGreaterThan(Math.max(...e.points.map((p) => Math.abs(p.diff))));
    expect(scaleFor([])).toBe(1);
  });
});

describe('looks like, the sentences', () => {
  it('names the reason in lower case and the number of times, without a percentage', () => {
    const t = looksLikeText({ group: groupOf({ reason: 'alcohol', amount: 'matig' }), measure: 'paceHr', times: 4, otherTimes: 6 });
    expect(t.title).toBe('Lijkt op je lopen bij alcohol, 3 tot 5 glazen');
    expect(t.line).toBe('Uit 4 keer met die reden en 6 keer zonder. Zeker is het niet.');
    expect(`${t.title} ${t.line}`).not.toMatch(/%|waarschijnlijk/);
  });

  it('leaves an own word as you wrote it', () => {
    const t = looksLikeText({ group: groupOf({ reason: 'anders', label: 'Verjaardag' }), measure: 'paceHr', times: 4, otherTimes: 4 });
    expect(t.title).toBe('Lijkt op je lopen bij Verjaardag');
  });
});
