import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AnchorEntry } from '../../models/heartAnchor';
import type { RecoveryMetric } from '../../models/metrics';
import { backAnchor, typeAnchor } from '../body/heartAnchors';
import { backRest, maxFollowsSource, restFromMornings, restPatch, restState, restToAuto, sourceMaxPatch, typeRest } from './sourceAnchors';
import { addDays } from '../../utils/dates';

// Made-up numbers: threshold 170, maximum 190, as in src/test/fixtures/runLogs.ts.
const TODAY = '2026-12-13';
// A date in a sentence leaves out the current year, so the clock is fixed to keep this true next year.
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 13, 12));
});
afterAll(() => {
  vi.useRealTimers();
});
const src = (maxHr: number | undefined, lthr?: number) => ({ source: 'intervals.icu', maxHr, lthr, readAt: `${TODAY}T08:00:00.000Z` });
const base = { heartRate: { lthr: 170, maxHr: 190 } };

// A maximum that came from the source.
const followed = { heartRate: { lthr: 170, maxHr: 190 }, heartRateHistory: [{ field: 'maxHr', value: 190, source: 'intervals.icu', measuredOn: '2026-11-01', changedOn: '2026-11-01', auto: true }] as AnchorEntry[] };

describe('the maximum of a source is only a start', () => {
  it('fills an empty field, and follows its own number upwards from 3 beats', () => {
    const patch = sourceMaxPatch({ heartRate: { lthr: 170 } }, src(193), TODAY)!;
    expect(patch.heartRate).toEqual({ lthr: 170, maxHr: 193 });
    expect(patch.heartRateHistory).toEqual([{ field: 'maxHr', value: 193, source: 'intervals.icu', measuredOn: TODAY, changedOn: TODAY, auto: true }]);
    expect(patch.sourceMaxApplied).toEqual({ 'intervals.icu': 193 });
    expect(sourceMaxPatch(followed, src(192), TODAY)).toBeUndefined();
    expect(sourceMaxPatch(followed, src(185), TODAY)).toBeUndefined();
    expect(sourceMaxPatch(followed, src(193), TODAY)!.heartRate.maxHr).toBe(193);
  });

  it('never replaces a number that did not come from it: typed, from your runs or from a lab', () => {
    expect(maxFollowsSource(base)).toBe(false);
    expect(sourceMaxPatch(base, src(199), TODAY)).toBeUndefined();
    for (const source of ['zelf', 'eigen logs', 'labtest'] as const) {
      expect(sourceMaxPatch({ ...base, ...typeAnchor(base, 'maxHr', 188, '2026-12-01', source, '2026-11-30')! }, src(195), TODAY)).toBeUndefined();
    }
  });

  it('never touches the threshold, not even if yours is empty', () => {
    const patch = sourceMaxPatch({ heartRate: {} }, src(195, 150), TODAY)!;
    expect(patch.heartRate).toEqual({ maxHr: 195 });
  });

  it('does nothing with Zelf ingesteld, a failed read or a number outside the limits', () => {
    expect(sourceMaxPatch({ ownMaxHr: 'show' }, src(195), TODAY)).toBeUndefined();
    expect(sourceMaxPatch({ ownMaxHr: 'off' }, src(195), TODAY)).toBeUndefined();
    expect(sourceMaxPatch({}, { ...src(195), failed: true }, TODAY)).toBeUndefined();
    expect(sourceMaxPatch({}, src(240), TODAY)).toBeUndefined();
    expect(sourceMaxPatch({}, undefined, TODAY)).toBeUndefined();
  });

  it('does not come again after you put it back or typed over it', () => {
    const applied = { ...followed, ...sourceMaxPatch(followed, src(193), TODAY)! };
    const back = { ...applied, ...backAnchor(applied, 'maxHr', TODAY)! };
    expect(back.heartRate.maxHr).toBe(190);
    expect(sourceMaxPatch(back, src(193), '2026-12-14')).toBeUndefined();
    const typed = { ...applied, ...typeAnchor(applied, 'maxHr', 188, TODAY)! };
    expect(sourceMaxPatch(typed, src(196), '2026-12-14')).toBeUndefined();
  });
});

const morning = (daysAgo: number, bpm: number | undefined, id?: string): RecoveryMetric => {
  const date = addDays(TODAY, -daysAgo);
  return { id: id ?? `intervals.icu:${date}`, date, restingHeartRate: bpm, source: 'import' };
};
const mornings = (n: number, bpm: (i: number) => number): RecoveryMetric[] => Array.from({ length: n }, (_, i) => morning(i, bpm(i)));

describe('your resting heart rate from your mornings', () => {
  it('is the middle of the days in four weeks, not the average', () => {
    const list = mornings(15, (i) => (i === 3 ? 80 : 50 + (i % 3)));
    expect(restFromMornings(list, TODAY)).toEqual({ days: 15, value: 51, lastDay: TODAY });
  });

  it('counts a day with two sources once, the first source goes first', () => {
    const list = [...mornings(14, () => 50), ...Array.from({ length: 14 }, (_, i) => morning(i, 70, `health-connect:${addDays(TODAY, -i)}`))];
    expect(restFromMornings(list, TODAY)).toEqual({ days: 14, value: 50, lastDay: TODAY });
    // Supplied in reverse order, the outcome is the same.
    expect(restFromMornings([...list].reverse(), TODAY).value).toBe(50);
  });

  it('gives nothing below the lower limit and outside the window', () => {
    expect(restFromMornings(mornings(13, () => 50), TODAY)).toEqual({ days: 13, lastDay: TODAY });
    const old = Array.from({ length: 20 }, (_, i) => morning(28 + i, 50));
    expect(restFromMornings(old, TODAY)).toEqual({ days: 0 });
    expect(restFromMornings([...mornings(14, () => 50), morning(2, undefined, 'health-connect:x')], TODAY).days).toBe(14);
  });

  const rest = { days: 20, value: 52, lastDay: '2026-12-12' };

  it('fills an empty field and writes the source and the measuring day in the history', () => {
    const patch = restPatch({ heartRate: { lthr: 170 } }, rest, TODAY)!;
    expect(patch.heartRate).toEqual({ lthr: 170, restingHr: 52 });
    expect(patch.heartRateHistory).toEqual([{ field: 'restingHr', value: 52, source: 'ochtenden', measuredOn: '2026-12-12', changedOn: TODAY, auto: true }]);
    expect(restState(patch)).toEqual({ kind: 'auto', value: 52 });
  });

  it('replaces an old number without origin only from 2 beats, with one tap back', () => {
    expect(restPatch({ heartRate: { restingHr: 51 } }, rest, TODAY)).toBeUndefined();
    const patch = restPatch({ heartRate: { restingHr: 48 } }, rest, TODAY)!;
    expect(patch.heartRateHistory.map((e: AnchorEntry) => [e.value, e.source, !!e.baseline])).toEqual([[48, 'zelf', true], [52, 'ochtenden', false]]);
    const back = backRest(patch, rest, TODAY)!;
    expect(back.heartRate.restingHr).toBe(48);
    // Putting back is the user's choice, so the current mornings do not come in again.
    expect(restPatch(back, rest, '2026-12-14')).toBeUndefined();
  });

  it('does nothing with Zelf ingesteld, without a middle, or if the number does not fit below your threshold', () => {
    expect(restPatch({ sourceAnchors: 'show' }, rest, TODAY)).toBeUndefined();
    expect(restPatch({ sourceAnchors: 'off' }, rest, TODAY)).toBeUndefined();
    expect(restPatch({}, { days: 5 }, TODAY)).toBeUndefined();
    expect(restPatch({ heartRate: { lthr: 100 } }, { days: 20, value: 105, lastDay: TODAY }, TODAY)).toBeUndefined();
  });

  it('a number you type goes first until your mornings shift 3 beats or you choose Automatisch', () => {
    const auto = restPatch({}, rest, TODAY)!;
    const typed = typeRest(auto, 47, rest, TODAY)!;
    expect(typed.heartRateHistory.at(-1)).toMatchObject({ value: 47, source: 'zelf', against: 52 });
    expect(restState(typed)).toEqual({ kind: 'manual', value: 47, ref: 52 });
    expect(restPatch(typed, rest, '2026-12-14')).toBeUndefined();
    expect(restPatch(typed, { ...rest, value: 54 }, '2026-12-20')).toBeUndefined();
    // The source gives a new line after a meaningful difference.
    expect(restPatch(typed, { ...rest, value: 55 }, '2026-12-27')!.heartRate.restingHr).toBe(55);
    // Or the user picks "Automatisch".
    const again = restToAuto(typed, rest, TODAY)!;
    expect(again.heartRate.restingHr).toBe(52);
    expect(restState(again).kind).toBe('auto');
    expect(restToAuto(again, rest, TODAY)).toBeUndefined();
  });

  it('emptying puts it back on Automatisch', () => {
    const cleared = typeRest(restPatch({}, rest, TODAY)!, undefined, rest, TODAY)!;
    expect(cleared.heartRate.restingHr).toBeUndefined();
    expect(restPatch(cleared, rest, TODAY)!.heartRate.restingHr).toBe(52);
  });
});
