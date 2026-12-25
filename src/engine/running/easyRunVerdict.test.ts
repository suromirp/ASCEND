import { describe, it, expect } from 'vitest';
import { EASY_JUDGE_ADVICE, easyRunMargin, easyRunVerdict, resolveEasyJudge, shareAbove } from './easyRunVerdict';
import { zoneBpm } from '../body/heartRateZones';
import type { SessionLog } from '../../models/training';
import type { ActivityDetail } from '../../models/activityDetail';
import type { RunDetail, RunKm } from '../../models/runDetail';

// Made up data. Threshold 180: zone 2 goes to 160 (0.89 times 180).
const HR = { lthr: 180 };
const TOP = zoneBpm(2, HR)![1];

// A profile of ten minute pieces, each with its own heart rate.
const profile = (beats: number[], coverage = 100): ActivityDetail => ({
  version: 1,
  source: 'import',
  sliceCount: beats.length,
  slices: beats.map((heartRate) => ({ sec: 600, distanceM: 1700, gainM: 0, lossM: 0, heartRate })),
  stretches: [],
  movingSec: beats.length * 600,
  quality: { heartRateCoveragePct: coverage },
});

// Kilometres of a long flat run: even pace, heart rate from `first` to `last`.
const kms = (count: number, first: number, last: number): RunDetail => {
  const list: RunKm[] = Array.from({ length: count }, (_, i) => ({
    index: i + 1,
    startM: i * 1000,
    endM: (i + 1) * 1000,
    distanceM: 1000,
    sec: 360,
    paceSecKm: 360,
    hrAvg: first + ((last - first) * i) / Math.max(1, count - 1),
    gainM: 0,
    lossM: 0,
  }));
  return { version: 1, wholeKm: count, wholeMinutes: count * 6, builtAt: '2026-10-12T09:00:00Z', totalM: count * 1000, movingSec: count * 360, pauseSec: 0, kms: list, line: [] } as unknown as RunDetail;
};

let n = 0;
const log = (extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId: 'tpl_long_run', type: 'cardio', completedDate: '2026-10-12', completedAt: '2026-10-12T08:00:00Z', variant: 'full', durationMinutes: 60, source: 'manual', ...extra,
} as SessionLog);

const ADVICE = resolveEasyJudge(undefined);
const NO_MARGIN = resolveEasyJudge({ easyJudgeMargin: 0 });

describe('settings of the verdict', () => {
  it('without a choice the advice: 3 beats, effort and drift count too', () => {
    expect(ADVICE).toEqual({ marginBpm: 3, weighFeel: true, weighDrift: true });
    expect(EASY_JUDGE_ADVICE.marginBpm).toBe(3);
  });
  it('an odd value gives the advice', () => {
    expect(resolveEasyJudge({ easyJudgeMargin: 4 as never, easyJudgeFeel: 'ja' as never }).marginBpm).toBe(3);
    expect(resolveEasyJudge({ easyJudgeMargin: 4 as never, easyJudgeFeel: 'ja' as never }).weighFeel).toBe(true);
    expect(resolveEasyJudge({ easyJudgeMargin: 5, easyJudgeFeel: false, easyJudgeDrift: false })).toEqual({ marginBpm: 5, weighFeel: false, weighDrift: false });
  });
});

describe('share above a heart rate', () => {
  it('counts the time from that heart rate', () => {
    expect(shareAbove(log({ detail: profile([150, 160, 163, 170]) }), TOP)).toBeCloseTo(0.75);
    expect(shareAbove(log({ detail: profile([150, 160, 163, 170]) }), TOP + 3)).toBeCloseTo(0.5);
  });
  it('without enough heart rate nothing', () => {
    expect(shareAbove(log({ detail: profile([170, 170], 50) }), TOP)).toBeUndefined();
    expect(shareAbove(log(), TOP)).toBeUndefined();
  });
});

describe('the margin', () => {
  it('the advice is 3 beats; felt light and without drift each 2 more', () => {
    expect(easyRunMargin(log(), ADVICE)).toMatchObject({ bpm: 3, feel: false });
    expect(easyRunMargin(log({ rpe: 3 }), ADVICE)).toMatchObject({ bpm: 5, feel: true });
    expect(easyRunMargin(log({ rpe: 3, runDetail: kms(10, 158, 158) }), ADVICE)).toMatchObject({ bpm: 7, feel: true, drift: 'flat' });
  });
  it('a rising heart rate takes the feel away', () => {
    const m = easyRunMargin(log({ rpe: 3, runDetail: kms(10, 150, 170) }), ADVICE);
    expect(m).toMatchObject({ bpm: 3, feel: false, drift: 'rising' });
  });
  it('effort 5, or worse than normal, gives nothing extra', () => {
    expect(easyRunMargin(log({ rpe: 5 }), ADVICE).bpm).toBe(3);
    expect(easyRunMargin(log({ rpe: 3, subjectiveFeel: 'worse' }), ADVICE).bpm).toBe(3);
  });
  it('a falling heart rate counts as flat', () => {
    // Negative drift: the heart rate falls in the second half, so the run was not heavier than it seemed: flat.
    expect(easyRunMargin(log({ rpe: 3, runDetail: kms(10, 166, 156) }), ADVICE)).toMatchObject({ bpm: 7, feel: true, drift: 'flat' });
  });
  it('a short run has no drift', () => {
    const m = easyRunMargin(log({ rpe: 3, runDetail: kms(5, 158, 158) }), ADVICE);
    expect(m.bpm).toBe(5);
    expect(m.drift).toBeUndefined();
  });
  it('weighing off: only the margin', () => {
    const off = resolveEasyJudge({ easyJudgeFeel: false, easyJudgeDrift: false });
    expect(easyRunMargin(log({ rpe: 3, runDetail: kms(10, 158, 158) }), off).bpm).toBe(3);
  });
  it('no margin is the old verdict: then nothing is weighed either', () => {
    expect(easyRunMargin(log({ rpe: 3, runDetail: kms(10, 158, 158) }), NO_MARGIN).bpm).toBe(0);
  });
});

describe('the verdict for an easy run', () => {
  // An hour just above zone 2, effort 3, no drift.
  const justAbove = () => log({ rpe: 3, detail: profile([158, 162, 163, 163, 164, 164]), runDetail: kms(10, 162, 163) });

  it('an hour just above zone 2, effort 3 and without drift is called around your limit, not too hard', () => {
    expect(easyRunVerdict(justAbove(), { hr: HR, judge: ADVICE, byProfile: true })).toEqual({ kind: 'rond', marginBpm: 7 });
  });
  it('without a margin it is called too hard, as before', () => {
    expect(easyRunVerdict(justAbove(), { hr: HR, judge: NO_MARGIN, byProfile: true })).toEqual({ kind: 'te-hard', why: 'hartslag' });
  });
  it('far above the margin stays too hard, also felt light', () => {
    const far = log({ rpe: 3, detail: profile([170, 172, 172, 172, 172, 172]), runDetail: kms(10, 171, 172) });
    expect(easyRunVerdict(far, { hr: HR, judge: ADVICE, byProfile: true })).toEqual({ kind: 'te-hard', why: 'hartslag' });
  });
  it('just above zone 2 with a rising heart rate: the margin is 3 beats', () => {
    const rising = log({ rpe: 3, detail: profile([158, 162, 164, 165, 166, 166]), runDetail: kms(10, 150, 172) });
    expect(easyRunVerdict(rising, { hr: HR, judge: ADVICE, byProfile: true })).toEqual({ kind: 'te-hard', why: 'hartslag' });
  });
  it('exactly 55 percent above the limit is still easy', () => {
    // 11 of 20 pieces above the limit: 55 percent, not more.
    const beats = [...Array(11).fill(162), ...Array(9).fill(150)];
    const l = log({ durationMinutes: 200, detail: profile(beats) });
    expect(easyRunVerdict(l, { hr: HR, judge: NO_MARGIN, byProfile: true })).toEqual({ kind: 'rustig' });
  });
  it('effort 7 or more is too hard, also within the margin', () => {
    const l = log({ rpe: 7, detail: profile([158, 161, 161, 161]) });
    expect(easyRunVerdict(l, { hr: HR, judge: ADVICE, byProfile: true })).toEqual({ kind: 'te-hard', why: 'zwaarte' });
  });
  it('below zone 2 is easy', () => {
    expect(easyRunVerdict(log({ rpe: 3, detail: profile([140, 145, 150, 150]) }), { hr: HR, judge: ADVICE, byProfile: true })).toEqual({ kind: 'rustig' });
  });
  it('without a profile the average heart rate counts with the same margin', () => {
    const avg = (bpm: number) => log({ cardioData: { durationMinutes: 60, avgHeartRate: bpm, source: 'manual' } });
    expect(easyRunVerdict(avg(TOP + 2), { hr: HR, judge: ADVICE, byProfile: false })).toEqual({ kind: 'rond', marginBpm: 3 });
    expect(easyRunVerdict(avg(TOP + 4), { hr: HR, judge: ADVICE, byProfile: false })).toEqual({ kind: 'te-hard', why: 'hartslag' });
    expect(easyRunVerdict(avg(TOP + 1), { hr: HR, judge: NO_MARGIN, byProfile: false })).toEqual({ kind: 'te-hard', why: 'hartslag' });
    expect(easyRunVerdict(avg(TOP), { hr: HR, judge: ADVICE, byProfile: false })).toEqual({ kind: 'rustig' });
  });
  it('without zones only the effort', () => {
    expect(easyRunVerdict(log({ rpe: 8 }), { hr: {}, judge: ADVICE, byProfile: false })).toEqual({ kind: 'te-hard', why: 'zwaarte' });
    expect(easyRunVerdict(log({ rpe: 3 }), { hr: undefined, judge: ADVICE, byProfile: false })).toEqual({ kind: 'rustig' });
  });
  it('calculating twice gives the same', () => {
    const l = justAbove();
    expect(easyRunVerdict(l, { hr: HR, judge: ADVICE, byProfile: true })).toEqual(easyRunVerdict(l, { hr: HR, judge: ADVICE, byProfile: true }));
  });
});
