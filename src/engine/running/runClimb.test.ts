import { describe, expect, it } from 'vitest';
import { climbOfLine, climbScale, runClimb, runDetailViews, withClimbScale } from './runClimb';
import { runAdvice, runPatterns } from './detailView/runPatterns';
import { runVerdict } from './detailView/runVerdict';
import type { SessionLog } from '../../models/training';
import type { RunDetail, RunKm } from '../../models/runDetail';
import type { ActivityDetail } from '../../models/activityDetail';

// Made up runs: a watch number on the log and an own count per km.
const km = (index: number, gainM: number | undefined, lossM?: number): RunKm =>
  ({ index, startM: (index - 1) * 1000, endM: index * 1000, distanceM: 1000, sec: 360, paceSecKm: 360, ...(gainM !== undefined ? { gainM } : {}), ...(lossM !== undefined ? { lossM } : {}) }) as RunKm;

function runDetail(gains: (number | undefined)[], counter?: number): RunDetail {
  return {
    version: 1,
    ...(counter !== undefined ? { counter } : {}),
    wholeKm: gains.length,
    wholeMinutes: gains.length * 6,
    builtAt: '2026-01-01T00:00:00.000Z',
    totalM: gains.length * 1000,
    movingSec: gains.length * 360,
    pauseSec: 0,
    kms: gains.map((g, i) => km(i + 1, g, g)),
    line: { n: 0, distM: [], timeSec: [] },
  } as unknown as RunDetail;
}

function detail(ownGainM: number, watchGainM: number | undefined, counter?: number): ActivityDetail {
  return {
    version: 1,
    ...(counter !== undefined ? { counter } : {}),
    source: 'garmin',
    sliceCount: 1,
    slices: [{ sec: 600, distanceM: 1000, gainM: ownGainM, lossM: ownGainM }],
    stretches: [],
    movingSec: 600,
    quality: { heartRateCoveragePct: 100, ...(watchGainM && watchGainM > 0 ? { gainAgreementPct: Math.round((ownGainM / watchGainM) * 100) } : {}) },
  } as unknown as ActivityDetail;
}

function log(o: { watch?: number; watchLoss?: number; kms?: (number | undefined)[]; counter?: number; noDetail?: boolean }): SessionLog {
  const kms = o.kms ?? [];
  const own = kms.reduce<number>((n, g) => n + (g ?? 0), 0);
  return {
    id: 'log_a',
    templateId: 'tpl_long_run',
    type: 'cardio',
    sport: 'running',
    completedDate: '2026-01-10',
    completedAt: '2026-01-10T08:00:00.000Z',
    variant: 'custom',
    durationMinutes: kms.length * 6 || 40,
    cardioData: {
      durationMinutes: kms.length * 6 || 40,
      distanceKm: kms.length || 7,
      ...(o.watch !== undefined ? { elevationGainM: o.watch } : {}),
      ...(o.watchLoss !== undefined ? { elevationLossM: o.watchLoss } : {}),
      source: 'garmin',
    },
    source: 'garmin',
    ...(kms.length > 0 ? { runDetail: runDetail(kms, o.counter) } : {}),
    ...(kms.length > 0 && !o.noDetail ? { detail: detail(own, o.watch, o.counter) } : {}),
  } as SessionLog;
}

describe('one number for the climb of a run', () => {
  it('the number of the watch is the total, also if the own count of the km comes out lower', () => {
    // An old count (unmarked) counted every climb too low: 85 against 130.
    expect(runClimb(log({ watch: 130, kms: [20, 15, 10, 20, 20] }))).toEqual({ gainM: 130, from: 'log' });
  });

  it('a 0 from the watch is not a measurement: then the own count', () => {
    expect(runClimb(log({ watch: 0, kms: [10, 10, 10] }))).toEqual({ gainM: 30, from: 'own' });
  });

  it('an own count far above the watch, with the current mark: then the own count', () => {
    expect(runClimb(log({ watch: 40, kms: [40, 40, 40], counter: 2 }))).toEqual({ gainM: 120, from: 'own' });
  });

  it('flat: an own count well above the watch but less than 20 m apart keeps the watch', () => {
    expect(runClimb(log({ watch: 25, kms: [14, 14, 12], counter: 2 }))).toEqual({ gainM: 25, from: 'log' });
  });

  it('five flat runs and a hill run with the current counter all keep their watch number', () => {
    // Made up runs: own count per km against the watch number.
    const runs: [number[], number][] = [[[10, 10, 10, 10], 30], [[10, 10, 10, 10], 25], [[5, 5, 5], 20], [[10, 10, 10], 20], [[5, 5, 5, 5], 30], [[15, 15, 15, 15, 15, 15, 15, 20], 135]];
    for (const [kms, watch] of runs) expect(runClimb(log({ watch, kms, counter: 2 }))).toEqual({ gainM: watch, from: 'log' });
  });

  it('without a watch number the own count, without both nothing', () => {
    expect(runClimb(log({ kms: [5, 5] }))).toEqual({ gainM: 10, from: 'own' });
    expect(runClimb(log({}))).toBeUndefined();
  });

  it('own numbers put back: the climb you typed, never the count of the source (I-625)', () => {
    // Same km and minutes as the source, so the kilometres still fit; a flat own count would say 0 m.
    const back = (o: Parameters<typeof log>[0]) => ({ ...log(o), source: 'manual' }) as SessionLog;
    expect(runClimb(back({ watch: 60, kms: [0, 0, 0], counter: 2 }))).toEqual({ gainM: 60, from: 'log' });
    expect(runClimb(back({ watch: 40, kms: [40, 40, 40], counter: 2 }))).toEqual({ gainM: 40, from: 'log' });
    expect(runClimb(back({ kms: [40, 40, 40], counter: 2 }))).toBeUndefined();
    // Still tied to an activity: the rules of the source hold.
    expect(runClimb({ ...back({ watch: 40, kms: [40, 40, 40], counter: 2 }), externalId: 'x' })).toEqual({ gainM: 120, from: 'own' });
  });

  it('a log without a series keeps the number that is on it', () => {
    expect(runClimb(log({ watch: 60 }))).toEqual({ gainM: 60, from: 'log' });
  });
});

describe('the km follow the total', () => {
  it('the km add up to the number of the watch', () => {
    const l = log({ watch: 130, watchLoss: 130, kms: [20, 15, 10, 20, 20] });
    const shown = withClimbScale(l.runDetail!, climbScale(l));
    const sum = shown.kms.reduce((n, k) => n + (k.gainM ?? 0), 0);
    expect(Math.abs(sum - 130)).toBeLessThanOrEqual(0.5);
    // The ratio between the km stays.
    expect(shown.kms[0].gainM! / shown.kms[2].gainM!).toBeCloseTo(2, 1);
    // The stored km stay as they were (history).
    expect(l.runDetail!.kms[0].gainM).toBe(20);
  });

  it('total and sum of the km are never more than 10 percent apart', () => {
    for (const l of [
      log({ watch: 130, kms: [20, 15, 10, 20, 20] }),
      log({ watch: 0, kms: [10, 10, 10] }),
      log({ watch: 40, kms: [40, 40, 40], counter: 2 }),
      log({ watch: 25, kms: [14, 14, 12], counter: 2 }),
      log({ watch: 22, kms: [1, 1, 1, 1], noDetail: true }),
    ]) {
      const total = runClimb(l)!.gainM;
      const sum = withClimbScale(l.runDetail!, climbScale(l)).kms.reduce((n, k) => n + (k.gainM ?? 0), 0);
      expect(Math.abs(sum - total)).toBeLessThanOrEqual(total * 0.1 + 0.5);
    }
  });

  it('the descent follows the descent of the watch, only if the watch applies', () => {
    const l = log({ watch: 130, watchLoss: 100, kms: [20, 15, 10, 20, 20] });
    const shown = withClimbScale(l.runDetail!, climbScale(l));
    expect(Math.round(shown.kms.reduce((n, k) => n + (k.lossM ?? 0), 0))).toBe(100);
    const own = log({ watch: 40, watchLoss: 40, kms: [40, 40, 40], counter: 2 });
    expect(climbScale(own)).toEqual({ gain: 1, loss: 1 });
  });

  it('without own climb or without a number from the watch nothing changes', () => {
    expect(climbScale(log({ watch: 30, kms: [0, 0, 0] })).gain).toBe(1);
    expect(climbScale(log({ kms: [5, 5] }))).toEqual({ gain: 1, loss: 1 });
    expect(climbScale(log({ watch: 30, kms: [undefined, undefined] })).gain).toBe(1);
  });

  it('also the laps and the best 5 km', () => {
    const l = log({ watch: 130, kms: [20, 15, 10, 20, 20] });
    const rd = { ...l.runDetail!, laps: [{ ...km(1, 40), kind: 'work' }], bestFive: { startM: 0, endM: 5000, startSec: 0, sec: 1800, kms: [km(1, 20)] } } as unknown as RunDetail;
    const shown = withClimbScale(rd, climbScale(l));
    expect(shown.laps![0].gainM).toBeCloseTo(40 * (130 / 85), 0);
    expect(shown.bestFive!.kms[0].gainM).toBeCloseTo(20 * (130 / 85), 0);
  });
});

describe('the verdicts read the stored km, not the scaled ones', () => {
  // An old long run (unmarked): 6 m per km on the own count, 60 m per km on the watch. Heart rate rises at even
  // pace.
  function oldLongRun(): SessionLog {
    const kms = Array.from({ length: 14 }, (_, i) => ({ ...km(i + 1, 6, 6), hrAvg: 140 + i * 2 }));
    const rd = { ...runDetail(kms.map(() => 6)), kms, movingSec: 14 * 360, wholeMinutes: 84 } as RunDetail;
    const base = log({ watch: 14 * 60, watchLoss: 14 * 60, kms: kms.map(() => 6) });
    return { ...base, runDetail: rd };
  }

  it('the verdict, the patterns and the advice stay the same with and without scaling', () => {
    const l = oldLongRun();
    const v = runDetailViews(l, l.runDetail!);
    expect(climbScale(l).gain).toBeCloseTo(10, 5);
    expect(v.rules).toBe(l.runDetail);
    expect(runVerdict(v.rules, 'long')).toEqual(runVerdict(l.runDetail!, 'long'));
    expect(runVerdict(v.rules, 'long').word).toBe('Hartslag liep op');
    expect(runPatterns(v.rules, { kind: 'long' })).toEqual(runPatterns(l.runDetail!, { kind: 'long' }));
    expect(runAdvice(v.rules, 'long')).toEqual(runAdvice(l.runDetail!, 'long'));
    // Why it matters: with the scaled km the verdict would lapse.
    expect(runVerdict(v.shown, 'long').word).not.toBe('Hartslag liep op');
    // On screen the km do add up to the watch number.
    expect(Math.round(v.shown.kms.reduce((n, k) => n + (k.gainM ?? 0), 0))).toBe(14 * 60);
  });
});

describe('the line in the Logboek', () => {
  it('names the same number as the log sheet', () => {
    expect(climbOfLine(log({ watch: 130, kms: [20, 15, 10, 20, 20] }))).toEqual({ elevationGainM: 130, elevationEstimated: false });
    expect(climbOfLine(log({ watch: 0, kms: [10, 10, 10] }))).toEqual({ elevationGainM: 30, elevationEstimated: false });
    expect(climbOfLine(log({}))).toEqual({});
  });

  it('only says estimated if the number on the log is estimated', () => {
    const est = (l: SessionLog): SessionLog => ({ ...l, cardioData: { ...l.cardioData!, estimatedElevation: true } });
    expect(climbOfLine(est(log({ watch: 60 }))).elevationEstimated).toBe(true);
    expect(climbOfLine(est(log({ watch: 0, kms: [10, 10, 10] }))).elevationEstimated).toBe(false);
  });
});
