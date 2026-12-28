import { describe, expect, it } from 'vitest';
import { blocksAdvice, comparableLaps, driftAdvice, nextTime, NEXT_TIME, type NextTimeInput } from './nextTime';
import type { RunLap, RunLine } from '../../models/runDetail';

// Made up: 110 points of 100 m, the heart rate per point from `hr`, the pace from `pace`.
const line = (hr: (i: number) => number | null, pace: (i: number) => number | null = () => 480, alt: (i: number) => number | null = () => 10, n = 110): RunLine => ({
  n,
  distM: Array.from({ length: n }, (_, i) => i * 100),
  timeSec: Array.from({ length: n }, (_, i) => i * 48),
  paceSecKm: Array.from({ length: n }, (_, i) => pace(i)),
  hr: Array.from({ length: n }, (_, i) => hr(i)),
  altitudeM: Array.from({ length: n }, (_, i) => alt(i)),
});
const rd = (l: RunLine, laps?: RunLap[]) => ({ line: l, totalM: l.distM[l.n - 1], ...(laps ? { laps } : {}) });
const TOP = 150;
const risesAt = (at: number) => (i: number) => (i >= at ? 156 : 144);
const drift = (l: RunLine, over: Partial<NextTimeInput> = {}) => driftAdvice({ rd: rd(l), paceSecKm: 480, zoneTop: TOP, ...over });

describe('an easy or long run', () => {
  it('above the zone at the same pace for the last stretch: start three percent slower, on five seconds', () => {
    const a = drift(line(risesAt(80)));
    // 480 plus 3 percent is 494.4.
    expect(a).toMatchObject({ kind: 'drift', startPace: 495, fromM: 8000, toM: 10900 });
  });

  it('a short dip under the limit does not end the stretch', () => {
    expect(drift(line((i) => (i === 95 ? 149 : risesAt(80)(i))))?.fromM).toBe(8000);
  });

  it('a reading that is missing does not end it either', () => {
    expect(drift(line((i) => (i > 90 && i < 94 ? null : risesAt(80)(i))))?.fromM).toBe(8000);
  });

  it('a strap that stops halfway gives no advice', () => {
    // Above the zone from 30 percent, nothing known after 55 percent.
    expect(drift(line((i) => (i > 60 ? null : risesAt(33)(i))))).toBeUndefined();
    // Too many holes inside the stretch, or before it.
    expect(drift(line((i) => (i >= 80 && i % 3 === 0 && i < 105 ? null : risesAt(80)(i))))).toBeUndefined();
    expect(drift(line((i) => (i < 40 ? null : risesAt(80)(i))))).toBeUndefined();
    // The last hundred metres may be missing.
    expect(drift(line((i) => (i > 107 ? null : risesAt(80)(i))))).toBeDefined();
  });

  it('the same pace on the whole is not the same pace when you sped up or slowed down inside a part', () => {
    // The stretch: first slow, then a fast last kilometre and a half.
    expect(drift(line(risesAt(80), (i) => (i < 80 ? 480 : i < 95 ? 508 : 452)))).toBeUndefined();
    // The run before it: a quick start that kept slowing down.
    expect(drift(line(risesAt(80), (i) => (i < 40 ? 452 : i < 80 ? 508 : 480)))).toBeUndefined();
  });

  it('says nothing under fifteen percent of the distance', () => {
    expect(drift(line(risesAt(94)))).toBeUndefined();
    expect(drift(line(risesAt(92)))).toBeDefined();
  });

  it('says nothing under eight minutes', () => {
    // 20 points of 100 m at 480 per km: the last 9 are about 7 minutes and 40 percent of the run.
    expect(drift(line(risesAt(11), undefined, undefined, 20))).toBeUndefined();
    expect(drift(line(risesAt(8), undefined, undefined, 20))).toBeDefined();
  });

  it('says nothing when the pace went up or down more than three percent', () => {
    expect(drift(line(risesAt(80), (i) => (i >= 80 ? 460 : 480)))).toBeUndefined();
    expect(drift(line(risesAt(80), (i) => (i >= 80 ? 500 : 480)))).toBeUndefined();
    expect(drift(line(risesAt(80), (i) => (i >= 80 ? 470 : 480)))).toBeDefined();
  });

  it('says nothing when the whole run was above, or when it came back down', () => {
    expect(drift(line(() => 160))).toBeUndefined();
    expect(drift(line(risesAt(5)))).toBeUndefined();
    expect(drift(line((i) => (i >= 50 && i < 90 ? 156 : 144)))).toBeUndefined();
  });

  it('says nothing when the stretch goes uphill', () => {
    expect(drift(line(risesAt(80), undefined, (i) => (i > 80 ? (i - 80) * 2 : 0)))).toBeUndefined();
  });

  it('stays inside the easy pace of the plan', () => {
    expect(drift(line(risesAt(80)), { band: { fast: 450, slow: 491 } })?.startPace).toBe(490);
    expect(drift(line(risesAt(80)), { band: { fast: 502, slow: 540 } })?.startPace).toBe(505);
    // Already as slow as the plan goes.
    expect(drift(line(risesAt(80)), { band: { fast: 420, slow: 480 } })).toBeUndefined();
  });

  it('needs a line, a zone and a pace', () => {
    const l = line(risesAt(80));
    expect(drift(l, { rd: undefined })).toBeUndefined();
    expect(drift(l, { zoneTop: undefined })).toBeUndefined();
    expect(drift(l, { paceSecKm: undefined })).toBeUndefined();
    expect(drift(line(() => null))).toBeUndefined();
  });
});

const laps = (paces: number[], metres = 800): RunLap[] => paces.flatMap((p, i) => {
  const startM = 1000 + i * 1000;
  const work: RunLap = { index: i * 2 + 1, kind: 'work', startSec: 0, endSec: 0, startM, endM: startM + metres, distanceM: metres, sec: (p * metres) / 1000, paceSecKm: p };
  const rest: RunLap = { index: i * 2 + 2, kind: 'recovery', startSec: 0, endSec: 0, startM: startM + metres, endM: startM + 1000, distanceM: 1000 - metres, sec: 90, paceSecKm: 700 };
  return [work, rest];
});

describe('blocks', () => {
  it('begun too fast and the last one the slowest: start at the mean of the middle ones', () => {
    // Mean 299; the first is 4 percent faster, the last 5 percent slower. The middle ones average 297.
    expect(blocksAdvice(laps([285, 292, 299, 300, 315]))).toEqual({ kind: 'fastStart', startPace: 295, fromM: 5000, toM: 5800, firstPace: 285, lastPace: 315 });
  });

  it('says nothing with fewer than four', () => {
    expect(blocksAdvice(laps([285, 299, 315]))).toBeUndefined();
    expect(NEXT_TIME.minLaps).toBe(4);
  });

  it('says nothing when the first was not faster, or the last not the slowest or only a little slower', () => {
    expect(blocksAdvice(laps([298, 296, 297, 312]))).toBeUndefined();
    expect(blocksAdvice(laps([285, 300, 316, 312]))).toBeUndefined();
    expect(blocksAdvice(laps([285, 299, 300, 303]))).toBeUndefined();
  });

  it('a last block that was broken off is no ending', () => {
    const work = laps([285, 292, 299, 300, 315]);
    work[8] = { ...work[8], distanceM: 450, endM: work[8].startM + 450 };
    expect(blocksAdvice(work)).toBeUndefined();
  });

  it('leaves out repeats too short for a pace of their own', () => {
    expect(comparableLaps(laps([285, 292, 299, 315], 200))).toEqual([]);
    expect(blocksAdvice(laps([285, 292, 299, 315], 200))).toBeUndefined();
    expect(comparableLaps(undefined)).toEqual([]);
  });
});

describe('when it stays silent', () => {
  const input: NextTimeInput = { kind: 'long', rd: rd(line(risesAt(80)), laps([285, 292, 299, 300, 315])), paceSecKm: 480, zoneTop: TOP, pain: false };
  it('speaks on a long, an easy and a block run', () => {
    expect(nextTime(input)?.kind).toBe('drift');
    expect(nextTime({ ...input, kind: 'easy' })?.kind).toBe('drift');
    expect(nextTime({ ...input, kind: 'blocks' })?.kind).toBe('fastStart');
  });
  it('never with pain, a test, a race or another run', () => {
    expect(nextTime({ ...input, pain: true })).toBeUndefined();
    expect(nextTime({ ...input, kind: 'blocks', pain: true })).toBeUndefined();
    for (const kind of ['test', 'race', 'other'] as const) expect(nextTime({ ...input, kind })).toBeUndefined();
  });
});
