// All places that read a verdict "Niet goed gemeten" stand next to each other here, because with "Vragen bij een
// korte nacht" off no verdict may count anywhere. The mornings are made up.

import { describe, expect, it } from 'vitest';
import type { NightJudgment } from '../../models/checkIn';
import type { LeavePeriod } from '../../models/leave';
import type { RecoveryMetric } from '../../models/metrics';
import { addDays } from '../../utils/dates';
import { illnessSign } from './illnessSigns';
import { knownFacts } from '../planning/influence';
import { influenceEffects } from '../planning/influenceEffects';
import { morningRule } from './morningRule';
import { ignoredNightDates, judgmentsInUse } from './shortNight';
import { todayWellness } from './wellnessCheck';

const today = '2026-11-20';
const yesterday = addDays(today, -1);

// Five weeks of normal mornings; `special` overwrites single days.
function mornings(special: Record<string, Partial<RecoveryMetric>> = {}): RecoveryMetric[] {
  const out: RecoveryMetric[] = [];
  for (let i = 35; i >= 0; i--) {
    const date = addDays(today, -i);
    out.push({ id: `intervals.icu:${date}`, date, source: 'import', restingHeartRate: 50 + (i % 3) - 1, hrv: 60 + (i % 5) - 2, sleepMinutes: 450 + (i % 4) * 5, ...special[date] });
  }
  return out;
}

interface Stored { askShortNight?: boolean; nightJudgments?: NightJudgment[]; leavePeriods?: LeavePeriod[] }
const judged = (date: string, minutes: number): NightJudgment => ({ date, verdict: 'niet_goed', minutes });

// What the four places make of this morning, read the way the hooks do it: all through judgmentsInUse.
function readers(settings: Stored, metrics: RecoveryMetric[], day = today) {
  const judgments = judgmentsInUse(settings);
  const ask = settings.askShortNight !== false;
  const ignored = ignoredNightDates(judgments, metrics);
  return {
    card: todayWellness(day, metrics, { ask, judgments })?.night?.state,
    ruleHasSleep: !!morningRule(day, metrics, { ignoredNights: ignored })?.signals.some((s) => s.key === 'sleep'),
    shortNightFact: knownFacts({ target: { kind: 'day', date: addDays(day, -1) }, logs: [], templates: [], recovery: metrics, illness: undefined, judgments, cause: 'patroon' }).some((f) => f.reason === 'kort_geslapen'),
    shortNightsInOverview: influenceEffects({ entries: [], metrics, logs: [], templates: [], program: null, nightJudgments: judgments }).find((e) => e.measure === 'sleep' && e.group.key === 'kort_geslapen')?.count ?? 0,
  };
}

describe('judgmentsInUse', () => {
  const list = [judged(today, 200)];

  it('gives the judgments when the setting is on or was never touched', () => {
    expect(judgmentsInUse({ nightJudgments: list })).toBe(list);
    expect(judgmentsInUse({ askShortNight: true, nightJudgments: list })).toBe(list);
    expect(judgmentsInUse({})).toEqual([]);
  });

  it('gives nothing when the setting is off, and always the same empty list', () => {
    const off = judgmentsInUse({ askShortNight: false, nightJudgments: list });
    expect(off).toEqual([]);
    expect(judgmentsInUse({ askShortNight: false, nightJudgments: [judged(yesterday, 100)] })).toBe(off);
  });

  it('leaves the stored list itself alone', () => {
    const settings = { askShortNight: false, nightJudgments: list };
    judgmentsInUse(settings);
    expect(settings.nightJudgments).toEqual([judged(today, 200)]);
  });
});

describe('a judgment with the setting on, off and on again', () => {
  // Three short nights, all three badly measured, the last one today.
  const short = [addDays(today, -14), addDays(today, -7), today];
  const metrics = mornings(Object.fromEntries(short.map((d) => [d, { sleepMinutes: 200 }])));
  const nightJudgments = short.map((d) => judged(d, 200));

  const counted = { card: 'ignored', ruleHasSleep: false, shortNightFact: false, shortNightsInOverview: 0 };
  const notCounted = { card: undefined, ruleHasSleep: true, shortNightFact: true, shortNightsInOverview: 3 };

  it('on: the judgment counts in all four places', () => {
    expect(readers({ nightJudgments }, metrics)).toEqual(counted);
  });

  it('off: the judgment counts nowhere, not in Wat speelde er either', () => {
    expect(readers({ askShortNight: false, nightJudgments }, metrics)).toEqual(notCounted);
  });

  it('off is the same as never having given a judgment', () => {
    expect(readers({ askShortNight: false, nightJudgments }, metrics)).toEqual(readers({ askShortNight: false }, metrics));
  });

  it('on again: the same stored judgment counts again', () => {
    const stored: Stored = { nightJudgments };
    const off: Stored = { ...stored, askShortNight: false };
    const onAgain: Stored = { ...off, askShortNight: true };
    expect(onAgain.nightJudgments).toBe(nightJudgments);
    expect(readers(stored, metrics)).toEqual(counted);
    expect(readers(off, metrics)).toEqual(notCounted);
    expect(readers(onAgain, metrics)).toEqual(counted);
  });
});

describe('a night in a vacation', () => {
  // The night lies in the middle of a free period. None of the places reads the leave: the verdict holds there just
  // like at home, and off is off there too.
  const leavePeriods: LeavePeriod[] = [{ id: 'vrij-1', kind: 'free_days', startDate: addDays(today, -3), endDate: addDays(today, 4) }];
  const metrics = mornings({ [today]: { sleepMinutes: 200 } });
  const nightJudgments = [judged(today, 200)];

  it('the judgment counts just like on an ordinary day', () => {
    expect(readers({ nightJudgments, leavePeriods }, metrics)).toEqual(readers({ nightJudgments }, metrics));
    expect(readers({ nightJudgments, leavePeriods }, metrics).card).toBe('ignored');
  });

  it('the judgment does not count when the setting is off', () => {
    const r = readers({ askShortNight: false, nightJudgments, leavePeriods }, metrics);
    expect(r.card).toBeUndefined();
    expect(r.shortNightFact).toBe(true);
  });
});

describe('seeing sickness early reads the same rule', () => {
  const bad = { restingHeartRate: 57, hrv: 48, sleepMinutes: 200 };
  const metrics = mornings({ [yesterday]: bad, [today]: bad });
  const nightJudgments = [judged(today, 200)];
  const sign = (settings: Stored) => illnessSign({ today, metrics, ignoredNights: ignoredNightDates(judgmentsInUse(settings), metrics) });

  it('on: the HRV of today does not count, so no question', () => {
    expect(sign({ nightJudgments })).toBeUndefined();
  });

  it('off: the judgment does not count, the question comes as without a judgment', () => {
    expect(sign({ askShortNight: false, nightJudgments })?.mornings).toBe(2);
    expect(sign({ askShortNight: false, nightJudgments })).toEqual(sign({}));
  });

  it('on again: the question is gone again', () => {
    expect(sign({ askShortNight: true, nightJudgments })).toBeUndefined();
  });
});
