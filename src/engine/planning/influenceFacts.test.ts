import { describe, it, expect } from 'vitest';
import type { InfluenceEntry } from '../../models/influence';
import type { RecoveryMetric } from '../../models/metrics';
import type { SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';
import { TEMPLATES } from '../../test/fixtures/runLogs';
import { derivedFactEntries, knownFacts } from './influence';
import { createFactsCache } from './factsCache';
import { InfluenceCalculator, appliesTo, hasAnythingToShow, influenceEffects, looksLike, recordedCounts, type EffectsInput } from './influenceEffects';

// Made-up data: a calm series of mornings and a few leg days.
const START = '2026-08-20';
const DAYS = 66;
const metrics = (over: Record<string, Partial<RecoveryMetric>> = {}): RecoveryMetric[] =>
  Array.from({ length: DAYS }, (_, i) => {
    const date = addDays(START, i);
    return { id: `m${i}`, date, restingHeartRate: 49 + (i % 3), hrv: 58 + (i % 4), sleepMinutes: 420 + (i % 5) * 5, source: 'garmin' as const, ...over[date] };
  });
const legDay = (id: string, date: string): SessionLog => ({ id, templateId: 'tpl_lower_a', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual' });
const easy = (id: string, date: string): SessionLog => ({ ...legDay(id, date), templateId: 'tpl_easy_run' });
const base = (over: Partial<EffectsInput> = {}): EffectsInput => ({ entries: [], metrics: metrics(), logs: [], templates: TEMPLATES, program: null, ...over });
const note = (id: string, date: string, reason: 'zware_beendag' | 'kort_geslapen', extra: Partial<InfluenceEntry> = {}): InfluenceEntry => ({ id, date, reasons: [{ reason }], updatedAt: '2026-10-24T08:00:00.000Z', ...extra });

const LEGS = ['2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11'];
const legLogs = LEGS.map((d, i) => legDay(`leg${i}`, d));
const afterLegs = Object.fromEntries(LEGS.map((d) => [addDays(d, 1), { restingHeartRate: 58 }]));
const restEffect = (input: EffectsInput, key: string) => influenceEffects(input).find((e) => e.measure === 'restingHr' && e.group.key === key);

describe('facts ASCEND knows itself', () => {
  it('gives the same facts as knownFacts, on every place', () => {
    const logs = [...legLogs, easy('t', '2026-09-21')];
    const rec = metrics({ '2026-09-21': { sleepMinutes: 300 } });
    const ill = [{ id: 'i1', kind: 'above_neck' as const, startDate: '2026-09-21', endDate: '2026-09-21' }];
    const derived = derivedFactEntries({ logs, templates: TEMPLATES, recovery: rec, illness: ill });
    const reasonsAt = (id: string) => derived.find((e) => e.id === id)?.reasons.map((r) => r.reason) ?? [];
    const t = logs.find((l) => l.id === 't') as SessionLog;
    const same = (target: Parameters<typeof knownFacts>[0]['target']) =>
      knownFacts({ target, logs, templates: TEMPLATES, recovery: rec, illness: ill, cause: 'patroon' }).map((f) => f.reason);
    // An illness counts once per period and has its own test below, so it is left out here.
    const noIll = (list: string[]) => list.filter((r) => r !== 'ziek');
    expect(reasonsAt('fact-log-t')).toEqual(noIll(same({ kind: 'log', log: t })));
    expect(reasonsAt('fact-day-2026-09-20')).toEqual(noIll(same({ kind: 'day', date: '2026-09-20' })));
    expect(reasonsAt('fact-day-2026-09-21')).toEqual(noIll(same({ kind: 'day', date: '2026-09-21' })));
    expect(reasonsAt('fact-log-t')).toEqual(['zware_beendag', 'kort_geslapen']);
  });

  it('counts a heavy leg day without a note in the overview', () => {
    const input = base({ logs: legLogs, metrics: metrics(afterLegs) });
    const e = restEffect(input, 'zware_beendag')!;
    expect(e.count).toBe(4);
    expect(e.enough).toBe(true);
    expect(hasAnythingToShow(influenceEffects(input))).toBe(true);
    expect(recordedCounts(new InfluenceCalculator(input).entries).find((c) => c.group.key === 'zware_beendag')?.count).toBe(4);
  });

  it('counts facts even if the setting Mogelijke oorzaak does not occur in it', () => {
    // The setting is not part of the input: facts stay facts, also without proposals.
    expect(restEffect(base({ logs: legLogs, metrics: metrics(afterLegs) }), 'zware_beendag')?.count).toBe(4);
  });

  it('counts a confirmed and a derived heavy leg day in the same place once', () => {
    const entries = [note('a', LEGS[0], 'zware_beendag'), note('b', addDays(LEGS[1], 1), 'zware_beendag', { logId: 't1' })];
    const logs = [...legLogs, easy('t0', addDays(LEGS[0], 1)), easy('t1', addDays(LEGS[1], 1))];
    const e = restEffect(base({ entries, logs, metrics: metrics(afterLegs) }), 'zware_beendag')!;
    expect(e.count).toBe(4);
  });

  it('does not count a night that was not measured well as short sleep', () => {
    const short = ['2026-09-20', '2026-09-27', '2026-10-04'];
    const rec = metrics(Object.fromEntries(short.map((d) => [d, { sleepMinutes: 300 }])));
    const found = (judgments?: EffectsInput['nightJudgments']) =>
      influenceEffects(base({ metrics: rec, nightJudgments: judgments })).find((e) => e.measure === 'sleep' && e.group.key === 'kort_geslapen');
    expect(found()?.count).toBe(3);
    expect(found(short.map((date) => ({ date, verdict: 'niet_goed' as const, minutes: 300 })))).toBeUndefined();
  });

  it('keeps a short night without a verdict in the band and counts it as short sleep', () => {
    const short = ['2026-09-20', '2026-09-27', '2026-10-04'];
    const rec = metrics(Object.fromEntries(short.map((d) => [d, { sleepMinutes: 300 }])));
    const calc = new InfluenceCalculator(base({ metrics: rec }));
    expect(calc.recordedMornings.size).toBe(0);
    expect(calc.isPlain('2026-09-20', 'sleep')).toBe(true);
    expect(influenceEffects(base({ metrics: rec })).find((e) => e.measure === 'sleep' && e.group.key === 'kort_geslapen')?.count).toBe(3);
  });

  it('lets a day with only a fact be ordinary and keeps its morning in the band', () => {
    const calc = new InfluenceCalculator(base({ logs: legLogs }));
    const morning = addDays(LEGS[0], 1);
    expect(calc.isPlain(morning, 'restingHr')).toBe(true);
    expect(calc.isPlain(morning, 'effort')).toBe(true);
    expect(calc.recordedMornings.has(morning)).toBe(false);
    // A note of your own in the same place does take the morning out of the band.
    const own = new InfluenceCalculator(base({ logs: legLogs, entries: [note('a', LEGS[0], 'zware_beendag')] }));
    expect(own.isPlain(morning, 'restingHr')).toBe(false);
  });

  it('leaves alcohol next to an ordinary week with three heavy leg days', () => {
    // A heavy leg day every Saturday, with a morning after it that is 5 beats higher.
    const saturdays = ['2026-08-22', '2026-08-29', '2026-09-05', '2026-09-12', '2026-09-19', '2026-09-26', '2026-10-03', '2026-10-10'];
    const logs = saturdays.map((d, i) => legDay(`sat${i}`, d));
    const wine = ['2026-09-02', '2026-09-09', '2026-09-16', '2026-09-23'];
    const rec = metrics({ ...Object.fromEntries(saturdays.map((d) => [addDays(d, 1), { restingHeartRate: 55 }])), ...Object.fromEntries(wine.map((d) => [d, { restingHeartRate: 62 }])) });
    const entries = wine.map((m, i) => ({ id: `w${i}`, date: addDays(m, -1), reasons: [{ reason: 'alcohol' as const, amount: 'matig' as const }], updatedAt: '2026-10-24T08:00:00.000Z' }));
    const effects = influenceEffects(base({ entries, logs, metrics: rec }));
    const wineEffect = effects.find((e) => e.measure === 'restingHr' && e.group.key === 'alcohol:matig')!;
    expect(wineEffect.count).toBe(4);
    expect(wineEffect.outsideCount).toBe(4);
    expect(wineEffect.clear).toBe(true);
    const legEffect = effects.find((e) => e.measure === 'restingHr' && e.group.key === 'zware_beendag')!;
    expect(legEffect.count).toBeGreaterThanOrEqual(3);
    const calc = new InfluenceCalculator(base({ entries, logs, metrics: rec }));
    expect(saturdays.some((d) => calc.recordedMornings.has(addDays(d, 1)))).toBe(false);
  });

  it('counts warm only for heart rate at pace and heaviness', () => {
    expect(appliesTo({ reason: 'warm' }, 'paceHr')).toBe(true);
    expect(appliesTo({ reason: 'warm' }, 'effort')).toBe(true);
    for (const m of ['restingHr', 'hrv', 'sleep'] as const) expect(appliesTo({ reason: 'warm' }, m)).toBe(false);
    expect(appliesTo({ reason: 'zware_beendag' }, 'sleep')).toBe(true);
    const hot = ['2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11'];
    const facts: InfluenceEntry[] = hot.map((d, i) => ({ id: `f${i}`, date: d, logId: `h${i}`, reasons: [{ reason: 'warm' }], updatedAt: '' }));
    const rec = metrics(Object.fromEntries(hot.map((d) => [d, { restingHeartRate: 60, hrv: 30, sleepMinutes: 300 }])));
    const measures = influenceEffects(base({ facts, metrics: rec })).filter((e) => e.group.key === 'warm').map((e) => e.measure);
    expect(measures).not.toContain('restingHr');
    expect(measures).not.toContain('hrv');
    expect(measures).not.toContain('sleep');
    // Heat is no candidate for a measurement in the morning.
    const entries = hot.map((d, i) => ({ id: `a${i}`, date: addDays(d, -1), reasons: [{ reason: 'alcohol' as const }], updatedAt: '' }));
    const r = looksLike({ ...base({ entries, facts, metrics: rec }), cause: 'patroon', measure: 'restingHr', date: '2026-10-20' });
    expect(r?.group.reason).not.toBe('warm');
  });

  it('counts a sick report once per period, on the first morning, also without a training', () => {
    const ill = [{ id: 'i1', kind: 'above_neck' as const, startDate: '2026-09-21', endDate: '2026-09-27' }];
    const facts = derivedFactEntries({ logs: [easy('t', '2026-09-23')], templates: TEMPLATES, recovery: metrics(), illness: ill });
    const mornings = facts.filter((e) => e.reasons.some((r) => r.reason === 'ziek'));
    expect(mornings).toHaveLength(1);
    // A note on a day touches the morning after it, which is the first morning of the illness.
    expect(addDays(mornings[0].date, 1)).toBe('2026-09-21');
    const e = influenceEffects(base({ illness: ill, metrics: metrics({ '2026-09-21': { restingHeartRate: 60 } }) })).find((x) => x.measure === 'restingHr' && x.group.key === 'ziek')!;
    expect(e.count).toBe(1);
  });

  it('works through 700 logs fast enough', () => {
    const logs: SessionLog[] = Array.from({ length: 700 }, (_, i) => (i % 3 === 0 ? legDay(`p${i}`, addDays('2025-01-01', i)) : easy(`p${i}`, addDays('2025-01-01', i))));
    const recovery: RecoveryMetric[] = Array.from({ length: 400 }, (_, i) => ({ id: `r${i}`, date: addDays('2026-09-20', i - 399), restingHeartRate: 50, sleepMinutes: i % 9 === 0 ? 300 : 430, source: 'garmin' as const }));
    const t0 = performance.now();
    derivedFactEntries({ logs, templates: TEMPLATES, recovery, illness: [{ id: 'i', kind: 'above_neck', startDate: '2026-01-10' }] });
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(1000);
  });

  it('never says anything about a fact at looks like, but does about the same reason as own note', () => {
    const mornings = ['2026-10-01', '2026-10-05', '2026-10-09', '2026-10-13'];
    const rec = metrics({ ...Object.fromEntries(mornings.map((d) => [d, { restingHeartRate: 58 }])), '2026-10-20': { restingHeartRate: 58 } });
    const facts: InfluenceEntry[] = mornings.map((d, i) => ({ id: `f${i}`, date: addDays(d, -1), reasons: [{ reason: 'zware_beendag' }], updatedAt: '' }));
    const ask = (entries: InfluenceEntry[]) => looksLike({ ...base({ entries, facts, metrics: rec }), cause: 'patroon', measure: 'restingHr', date: '2026-10-20' });
    expect(ask([])).toBeUndefined();
    const own = mornings.map((d, i) => note(`n${i}`, addDays(d, -1), 'zware_beendag'));
    expect(ask(own)?.group.key).toBe('zware_beendag');
  });

  it('works through 800 logs with weather fast enough, also for every log', () => {
    const logs: SessionLog[] = Array.from({ length: 800 }, (_, i) => {
      const date = addDays('2024-08-01', i);
      const warm = 8 + (i % 20);
      return { ...(i % 3 === 0 ? legDay(`p${i}`, date) : easy(`p${i}`, date)), type: 'cardio', sport: 'running', detail: { conditions: { tempC: warm, feelsC: warm } } } as unknown as SessionLog;
    });
    const recovery: RecoveryMetric[] = Array.from({ length: 400 }, (_, i) => ({ id: `r${i}`, date: addDays('2026-09-20', i - 399), restingHeartRate: 50, sleepMinutes: i % 9 === 0 ? 300 : 430, source: 'garmin' as const }));
    const t0 = performance.now();
    derivedFactEntries({ logs, templates: TEMPLATES, recovery, illness: undefined });
    const ms = performance.now() - t0;
    expect(ms).toBeLessThan(1000);
  });
});

describe('cache of the facts', () => {
  const input = () => ({ logs: [...legLogs], templates: TEMPLATES, recovery: metrics(), illness: undefined, judgments: [{ date: '2026-10-01', verdict: 'niet_goed' as const, minutes: 300 }] });
  it('counts the same content in new lists as a hit', () => {
    const cache = createFactsCache();
    const first = cache.get(input());
    expect(cache.get(input())).toBe(first);
    expect(cache.computed).toBe(1);
  });
  it('recalculates with a new log and with a changed night verdict', () => {
    const cache = createFactsCache();
    cache.get(input());
    cache.get({ ...input(), logs: [...legLogs, legDay('nieuw', '2026-10-14')] });
    expect(cache.computed).toBe(2);
    cache.get({ ...input(), logs: [...legLogs, legDay('nieuw', '2026-10-14')], judgments: [{ date: '2026-10-01', verdict: 'goed' as never, minutes: 300 }] });
    expect(cache.computed).toBe(3);
  });
});
