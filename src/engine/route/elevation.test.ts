import { describe, it, expect } from 'vitest';
import {
  ELEVATION_THRESHOLD_M, NEARLY_FLAT_M, climbAndDescent, hysteresisLine, isNearlyFlat, modelThresholdM, smoothOverTime, watchLine,
} from './elevation';
import { ascentOf } from './routeGeometry';
import { composeSimple } from './planner/hillRepeats';
import { proposalFacts } from './planner/proposalText';
import { proposeRoutes } from './planner/proposeRoutes';
import { similarRuns } from '../running/runComparison';
import { buildRunDetail } from '../running/detail/buildRunDetail';
import { context, runLog } from '../../test/fixtures/runLogs';
import { segmentRun } from '../../test/fixtures/testRun';
import { buildActivityDetail, deadBand } from '../history/activityDetail';
import { SIX_RUNS, makeAltitude } from '../../test/fixtures/elevationSeries';
import { makeStreams } from '../../test/fixtures/runStreams';
import type { RouteFn, RoutePoint, RouteProposal } from '../../models/route';
import type { RunDetail } from '../../models/runDetail';
import type { SessionLog } from '../../models/training';

// Made-up series only.

const ups = (line: number[]) => line.reduce((s, v, i) => (i > 0 && v > line[i - 1] ? s + v - line[i - 1] : s), 0);
const downs = (line: number[]) => line.reduce((s, v, i) => (i > 0 && v < line[i - 1] ? s + line[i - 1] - v : s), 0);

// The two previous counters, kept to compare before and after.
function oldAscentOf(ele: number[], band = 5): number {
  let total = 0;
  let anchor: number | undefined;
  for (const e of ele) {
    if (anchor === undefined) anchor = e;
    else if (e >= anchor + band) {
      total += e - anchor;
      anchor = e;
    } else if (e <= anchor - band) anchor = e;
  }
  return total;
}
const oldLogGain = (alt: number[]) => ups(deadBand(alt, 5));

describe('the counter: ascent and descent with hysteresis', () => {
  it('counts a climb of exactly the threshold, and not a climb just below it', () => {
    expect(climbAndDescent([100, 102], 2)).toEqual({ ascentM: 2, descentM: 0 });
    expect(climbAndDescent([100, 101.9], 2)).toEqual({ ascentM: 0, descentM: 0 });
    expect(climbAndDescent([100, 105, 100], 5)).toEqual({ ascentM: 5, descentM: 5 });
  });

  it('does not count a sawtooth below the threshold: that is noise', () => {
    const saw = Array.from({ length: 200 }, (_, i) => 100 + (i % 2) * 1.8);
    expect(climbAndDescent(saw, 2)).toEqual({ ascentM: 0, descentM: 0 });
    expect(climbAndDescent([10, 12, 10, 13, 11, 14], 5)).toEqual({ ascentM: 0, descentM: 0 });
  });

  it('counts a long climb with small dips from valley to summit, without counting the dips twice', () => {
    const climb = [100, 104, 103, 109, 108, 113, 112, 118, 117, 123, 122, 127];
    expect(climbAndDescent(climb, 5)).toEqual({ ascentM: 27, descentM: 0 });
    // The old counter lost the last stretch to the top, below its jumping anchor.
    expect(oldAscentOf(climb)).toBe(23);
  });

  it('counts from the real valley and up to the real summit: no threshold lost per climb', () => {
    // A 3 m dip below the threshold, then the climb starts from the valley.
    expect(climbAndDescent([100, 97, 110], 5).ascentM).toBe(13);
    expect(oldAscentOf([100, 97, 110])).toBe(10);
    // Eight times a 30 m hill with points every 2.5 m: 240 m, not less.
    const reps: number[] = [];
    for (let r = 0; r < 8; r++) {
      for (let k = 0; k <= 12; k++) reps.push(50 + 2.5 * k + (k % 3 === 1 ? 1.2 : 0));
      for (let k = 11; k >= 1; k--) reps.push(50 + 2.5 * k - (k % 4 === 2 ? 1 : 0));
    }
    reps.push(50);
    expect(climbAndDescent(reps, 5)).toEqual({ ascentM: 240, descentM: 240 });
    expect(oldAscentOf(reps)).toBeCloseTo(192.1, 1);
  });

  it('skips a gap or a measurement that is not a number and keeps counting after it', () => {
    const withHoles = [100, null, Number.NaN, 110, undefined, 105, Number.POSITIVE_INFINITY, 120];
    expect(climbAndDescent(withHoles, 2)).toEqual({ ascentM: 25, descentM: 5 });
    expect(climbAndDescent([null, undefined, Number.NaN], 2)).toEqual({ ascentM: 0, descentM: 0 });
  });

  it('gives zero with one point, with an empty series and with a flat series', () => {
    expect(climbAndDescent([123], 2)).toEqual({ ascentM: 0, descentM: 0 });
    expect(climbAndDescent([], 2)).toEqual({ ascentM: 0, descentM: 0 });
    expect(climbAndDescent([50, 50, 50, 50], 2)).toEqual({ ascentM: 0, descentM: 0 });
  });

  it('counts only descent when only descending', () => {
    expect(climbAndDescent([300, 280, 281, 250, 249, 200], 5)).toEqual({ ascentM: 0, descentM: 100 });
  });

  it('counts every step with a threshold of zero or a threshold that is not a number', () => {
    expect(climbAndDescent([1, 2, 1, 3], 0)).toEqual({ ascentM: 3, descentM: 1 });
    expect(climbAndDescent([1, 2, 1, 3], Number.NaN)).toEqual({ ascentM: 3, descentM: 1 });
    expect(climbAndDescent([1, 2, 1, 3], -4)).toEqual({ ascentM: 3, descentM: 1 });
    // Also when the series starts with a descent.
    expect(climbAndDescent([5, 3, 4], 0)).toEqual({ ascentM: 1, descentM: 2 });
    expect(climbAndDescent([5, 4, 3], 0)).toEqual({ ascentM: 0, descentM: 2 });
    expect(climbAndDescent([5, 5, 4, 4, 6], 0)).toEqual({ ascentM: 2, descentM: 1 });
  });
});

describe('the line with the counter', () => {
  it('adds up per step to the same as the counter over the whole', () => {
    for (const { spec } of SIX_RUNS) {
      const { altitudeM } = makeAltitude(spec);
      for (const threshold of [2, 5, 10]) {
        const whole = climbAndDescent(altitudeM, threshold);
        const line = hysteresisLine(altitudeM, threshold);
        expect(line).toHaveLength(altitudeM.length);
        expect(ups(line)).toBeCloseTo(whole.ascentM, 6);
        expect(downs(line)).toBeCloseTo(whole.descentM, 6);
      }
    }
  });

  it('within a climb only goes up and stays flat in noise', () => {
    expect(hysteresisLine([100, 104, 103, 109, 108, 113], 5)).toEqual([100, 104, 104, 109, 109, 113]);
    expect(hysteresisLine([100, 101, 99, 101, 100], 5)).toEqual([100, 100, 100, 100, 100]);
  });

  it('holds the last value in a gap and is zero without measurements', () => {
    expect(hysteresisLine([null, 100, null, 110, Number.NaN], 5)).toEqual([100, 100, 100, 110, 110]);
    expect(hysteresisLine([null, null], 5)).toEqual([0, 0]);
    expect(hysteresisLine([], 5)).toEqual([]);
    expect(hysteresisLine([42], 5)).toEqual([42]);
  });
});

describe('smoothing a watch series', () => {
  it('averages over the window, leaves a gap a gap and does not look across a break', () => {
    const t = [0, 1, 2, 3, 4, 100, 101, 102];
    const v = [10, 10, null, 10, 10, 50, 50, 50];
    const out = smoothOverTime(v, t, 15);
    expect(out[2]).toBeNull();
    expect(out[4]).toBe(10);
    expect(out[5]).toBe(50);
  });

  it('does not smooth when a timestamp is not a number: the series passes unchanged', () => {
    expect(smoothOverTime([10, null, 30], [0, Number.NaN, 2], 15)).toEqual([10, null, 30]);
    expect(smoothOverTime([10, 20, 30], [0, 1], 15)).toEqual([10, 20, 30]);
    expect(smoothOverTime([10, 20, 30], [0, 1, 2], 0)).toEqual([10, 20, 30]);
  });

  it('what smoothing costs on something short and steep: a bump of 6 m in 10 s disappears', () => {
    // A triangle: `half` seconds up to `h` metres and as long down, on flat ground.
    const bump = (h: number, half: number) => {
      const t = Array.from({ length: 240 }, (_, i) => i);
      const alt = t.map((i) => 100 + (i >= 100 && i <= 100 + 2 * half ? h * (1 - Math.abs(i - 100 - half) / half) : 0));
      return { raw: climbAndDescent(alt, 2).ascentM, counted: ups(watchLine(alt, t)) };
    };
    // Stairs or bridge: 6 m raw, nothing after 30 s smoothing.
    expect(bump(6, 10)).toEqual({ raw: 6, counted: 0 });
    // 6 m in 20 s gives 3.7 m, 10 m in 20 s gives 6.1 m.
    expect(bump(6, 20).counted).toBeCloseTo(3.7, 1);
    expect(bump(10, 20).counted).toBeCloseTo(6.1, 1);
  });

  it('does not turn jumps of one second into elevation gain', () => {
    // 1.5 m up and down every second goes far over the 2 m threshold raw.
    const t = Array.from({ length: 600 }, (_, i) => i);
    const jumpy = t.map((i) => 100 + (i % 2 === 0 ? 1.5 : -1.5));
    expect(climbAndDescent(jumpy, ELEVATION_THRESHOLD_M.watch).ascentM).toBeGreaterThan(800);
    expect(ups(watchLine(jumpy, t))).toBe(0);
  });
});

describe('the threshold per source and almost flat', () => {
  it('has the fixed thresholds from the decision', () => {
    expect(ELEVATION_THRESHOLD_M).toEqual({ watch: 2, lidar: 2, model30: 5, mountain: 10 });
    expect(NEARLY_FLAT_M).toBe(40);
  });

  it('picks 5 m for a 30 m model, and 10 m in the mountains', () => {
    expect(modelThresholdM([10, 60, 120])).toBe(5);
    expect(modelThresholdM([900, 1100, 1200])).toBe(10);
    expect(modelThresholdM([null, undefined])).toBe(5);
  });

  it('calls everything under 40 m almost flat, a number that is not a number too', () => {
    expect(isNearlyFlat(0)).toBe(true);
    expect(isNearlyFlat(39.9)).toBe(true);
    expect(isNearlyFlat(40)).toBe(false);
    expect(isNearlyFlat(Number.NaN)).toBe(true);
  });

  it('puts no number in the line of a loop under 40 m', () => {
    const p = (ascentM: number): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [], distanceM: 7000, ascentM, repeatedShare: 0 });
    expect(proposalFacts(p(36))).toBe('7 km · vrijwel vlak');
    expect(proposalFacts(p(40))).toBe('7 km · 40 hoogtemeters');
    expect(proposalFacts(p(238))).toBe('7 km · 240 hoogtemeters');
  });

  it('never calls a loop almost flat when the training asks for elevation gain', () => {
    const p = (ascentM: number): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [], distanceM: 7000, ascentM, repeatedShare: 0, targetAscentM: 30 });
    expect(proposalFacts(p(36))).toBe('7 km · 40 hoogtemeters');
    expect(proposalFacts(p(12))).toBe('7 km · 10 hoogtemeters');
    expect(proposalFacts(p(0))).toBe('7 km · 0 hoogtemeters');
  });

  it('passes the elevation gain target to every loop, and not for a flat training', async () => {
    // A straight out and back over flat ground, as a route planner returns it.
    const route: RouteFn = async (waypoints) => ({ ok: true, line: { source: 'brouter', points: waypoints.map((w) => ({ ...w, ele: 10 })) } });
    const start = { lat: 52, lon: 5 };
    const asked = await proposeRoutes({ start, target: { distanceKm: 6, ascentM: 30 } }, route);
    for (const o of [asked.simple, asked.adventure]) {
      if (!o.ok) continue;
      expect(o.proposal.targetAscentM).toBe(30);
      expect(proposalFacts(o.proposal)).not.toContain('vrijwel vlak');
    }
    expect(asked.simple.ok || asked.adventure.ok).toBe(true);
    const flat = await proposeRoutes({ start, target: { distanceKm: 6, ascentM: 0 } }, route);
    for (const o of [flat.simple, flat.adventure]) {
      if (!o.ok) continue;
      expect(o.proposal.targetAscentM).toBeUndefined();
      expect(proposalFacts(o.proposal)).toContain('vrijwel vlak');
    }
    expect(flat.simple.ok || flat.adventure.ok).toBe(true);
  });
});

describe('the plan counts with the same counter', () => {
  const line = (...e: (number | undefined)[]): RoutePoint[] => e.map((ele, i) => (ele === undefined ? { lat: 1, lon: 1 + i * 0.001 } : { lat: 1, lon: 1 + i * 0.001, ele }));

  it('gives for a line what the counter gives, with 5 m for a 30 m model', () => {
    const e = [100, 97, 110, 108, 131, 100];
    expect(ascentOf(line(...e))).toBe(climbAndDescent(e, 5).ascentM);
    expect(ascentOf(line(...e))).toBe(34);
    expect(ascentOf(line(100, undefined, 97, 110))).toBe(13);
  });

  it('counts with 10 m in the mountains: noise of 6 m on a slope does not count', () => {
    const e = [1000, 1100, 1094, 1200, 1194, 1320];
    expect(ascentOf(line(...e))).toBe(320);
    expect(ascentOf(line(...e), 5)).toBe(332);
  });
});

describe('six made-up runs, before and after', () => {
  // Per run: the old count (5 m dead band) against the new (30 s smoothing, 2 m hysteresis),
  // whole metres.
  const rows = SIX_RUNS.map(({ name, spec }) => {
    const { altitudeM, timeSec } = makeAltitude(spec);
    return {
      name,
      rangeM: Math.max(...altitudeM) - Math.min(...altitudeM),
      before: Math.round(oldLogGain(altitudeM)),
      after: Math.round(ups(watchLine(altitudeM, timeSec))),
      rawThreshold2: Math.round(climbAndDescent(altitudeM, 2).ascentM),
    };
  });

  it('gives these numbers per run', () => {
    expect(rows.map((r) => [r.name, r.before, r.after])).toEqual([
      ['vlak 1', 0, 15],
      ['vlak 2', 1, 19],
      ['vlak 3', 2, 25],
      ['vlak 4', 7, 29],
      ['vlak 5', 3, 26],
      ['heuvellus', 85, 135],
    ]);
  });

  it('counts almost everything on the hill loop, where the dead band lost ten metres per climb', () => {
    const hill = rows[5];
    expect(hill.after).toBeGreaterThan(hill.before + 40);
    // Smoothing costs a few metres at most against the raw count.
    for (const r of rows) expect(r.rawThreshold2 - r.after).toBeLessThanOrEqual(6);
  });

  it('keeps the flat runs below almost flat', () => {
    for (const r of rows.slice(0, 5)) {
      expect(r.rangeM).toBeLessThan(20);
      expect(isNearlyFlat(r.after)).toBe(true);
    }
  });
});

describe('the profile of a log counts with the same counter', () => {
  // Six times a hill up and down: 5 minutes up at 6 percent, 5 down.
  const grade = (m: number) => (m < 10 ? 0 : m < 70 ? (Math.floor((m - 10) / 5) % 2 === 0 ? 0.06 : -0.06) : 0);
  const streams = makeStreams({ minutes: 80, pace: 400, grade, hr: 150, baroNoise: 0.3, startAltitude: 40 });
  // 45 m
  const perClimb = 0.06 * (300 / 400) * 1000;
  const real = 6 * perClimb;

  it('puts its own ascent within a few percent of the real one', () => {
    const detail = buildActivityDetail(streams, { source: 'garmin', reportedGainM: real })!;
    const own = detail.slices.reduce((s, x) => s + x.gainM, 0);
    expect(own).toBeGreaterThan(real * 0.95);
    expect(own).toBeLessThan(real * 1.03);
    expect(detail.quality.gainAgreementPct).toBeGreaterThanOrEqual(95);
    expect(detail.quality.gainAgreementPct).toBeLessThanOrEqual(103);
    // The dead band lost ten metres per climb.
    expect(oldLogGain(streams.altitudeM as number[])).toBeLessThan(real - 50);
  });
});

describe('measurement: the own ascent per kilometre against the limits of other rules', () => {
  // A recorded measurement, not a requirement: what the new count does per kilometre to the flat
  // limit for zone 2 (zone2Rules.flatMetresPerKm) and the climb limit (PACING.climbM). A
  // kilometre is six minutes here.
  const perKm = (line: number[]) => {
    const kms: { gain: number; loss: number }[] = [];
    for (let a = 0; a + 360 < line.length; a += 360) kms.push({ gain: ups(line.slice(a, a + 361)), loss: downs(line.slice(a, a + 361)) });
    return kms;
  };
  const count = (line: number[]) => {
    const kms = perKm(line);
    return [kms.length, kms.filter((k) => k.gain >= 5 || k.loss >= 5).length, kms.filter((k) => k.gain >= 10).length];
  };
  const rows = SIX_RUNS.map(({ name, spec }) => {
    const { altitudeM, timeSec } = makeAltitude(spec);
    return { name, before: count(deadBand(altitudeM, 5)), after: count(watchLine(altitudeM, timeSec)) };
  });

  it('on the flat runs tips the limit for flat, and not the limit for a climb', () => {
    // [kilometres, not flat for zone 2, with a climb of 10 m or more]
    expect(rows.map((r) => [r.name, r.before, r.after])).toEqual([
      ['vlak 1', [5, 0, 0], [5, 2, 0]],
      ['vlak 2', [6, 0, 0], [6, 3, 0]],
      ['vlak 3', [7, 0, 0], [7, 3, 0]],
      ['vlak 4', [8, 0, 0], [8, 5, 0]],
      ['vlak 5', [9, 0, 0], [9, 4, 0]],
      ['heuvellus', [8, 8, 4], [8, 8, 6]],
    ]);
  });

  it('with the limit of 10 m for the new counter keeps every flat kilometre flat', () => {
    for (const { spec } of SIX_RUNS.slice(0, 5)) {
      const { altitudeM, timeSec } = makeAltitude(spec);
      for (const k of perKm(watchLine(altitudeM, timeSec))) {
        expect(k.gain).toBeLessThan(10);
        expect(k.loss).toBeLessThan(10);
      }
    }
  });
});

describe('a slope with repeats in the mountains: the sum of the parts is the whole', () => {
  // A line north, a point per 50 m: 1 km flat, then 2 km up with model noise dips.
  const points: RoutePoint[] = [];
  for (let i = 0; i <= 60; i++) {
    const climb = i <= 20 ? 0 : ((i - 20) / 40) * 350;
    const dip = i > 22 && i < 60 && i % 2 === 1 ? -15 : 0;
    points.push({ lat: 46 + (i * 50) / 111_195, lon: 7, ele: 800 + climb + dip });
  }
  const p = composeSimple({ source: 'brouter', points }, { distanceKm: 14, ascentM: 700 })!;

  it('counts the pieces with the threshold of the whole line', () => {
    expect(modelThresholdM(points.map((q) => q.ele))).toBe(10);
    expect(p.repeats).toBe(2);
    // With 10 m the dip does not count; with 5 m it would.
    expect(p.ascentM).toBe(700);
    expect(p.ascentM).toBe(ascentOf(p.points, 10));
    expect(p.ascentM).toBe(ascentOf(p.points));
    expect(ascentOf(p.points, 5)).toBeGreaterThan(p.ascentM);
  });
});

describe('comparable runs: an old and a new log of the same route', () => {
  const date = (d: number) => `2026-10-${String(d).padStart(2, '0')}`;
  const spec = { minutes: 40, pace: 330, hr: 145, seed: 1 } as unknown as Parameters<typeof runLog>[0]['spec'];
  const base = buildRunDetail(segmentRun(Array.from({ length: 6 }, () => ({ m: 1000, pace: 330, hr: 150 }))), { logKm: 6, logMinutes: 33, builtAt: '2026-10-27T10:00:00.000Z' }) as RunDetail;
  // The same kilometres with their own climb per km: the old and the new count.
  const counted = (gainM: number): RunDetail => ({ ...base, kms: base.kms.map((k) => ({ ...k, gainM, lossM: gainM })) });
  const mk = (id: string, d: number, ownGainPerKm: number, watchGainM?: number): SessionLog => {
    const log = runLog({ id, date: date(d), spec, strap: true });
    return {
      ...log,
      templateId: 'tpl_easy_run',
      runDetail: counted(ownGainPerKm),
      cardioData: log.cardioData ? { ...log.cardioData, ...(watchGainM !== undefined ? { elevationGainM: watchGainM } : {}) } : log.cardioData,
    };
  };

  it('keeps the old logs when the watch reports the same on both', () => {
    const subject = mk('s', 18, 8, 50);
    const history = [mk('a', 15, 1, 50), mk('b', 12, 1, 48), mk('c', 9, 1, 52)];
    const c = similarRuns(subject, context([...history, subject]));
    expect(c.logs.map((l) => l.id)).toEqual(['a', 'b', 'c']);
    expect(c.enough).toBe(true);
  });

  it('leaves out a route with truly different ascent according to the watch', () => {
    const subject = mk('s', 18, 8, 50);
    const history = [mk('a', 15, 8, 50), mk('b', 12, 8, 50), mk('c', 9, 8, 50), mk('hill', 6, 8, 200)];
    const c = similarRuns(subject, context([...history, subject]));
    expect(c.logs.map((l) => l.id)).toEqual(['a', 'b', 'c']);
  });

  it('without a number from the watch falls back to the own count of both', () => {
    const subject = mk('s', 18, 8);
    const history = [mk('a', 15, 8), mk('b', 12, 7), mk('c', 9, 9), mk('old', 6, 1)];
    const c = similarRuns(subject, context([...history, subject]));
    expect(c.logs.map((l) => l.id)).toEqual(['a', 'b', 'c']);
  });
});
