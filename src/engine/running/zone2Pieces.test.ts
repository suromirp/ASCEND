import { describe, it, expect } from 'vitest';
import type { StreamSet } from '../../models/activityDetail';
import { stablePieces, kmPieces, readZone2Pieces, buildZone2Pieces, isStaleZone2Pieces } from './zone2Pieces';
import { buildRunDetail } from './detail/buildRunDetail';

// Made up series, one point a second. Heart rate follows the target with a lag (time constant 40 s) and a
// small fixed wobble, so a pace change really takes time.
interface Part {
  min: number;
  speed: number; // m/s, 0 is standing still
  hr: number;
  grade?: number; // fraction, positive is uphill
}

function stream(parts: Part[], opts: { noHr?: boolean; noAlt?: boolean } = {}): StreamSet {
  const timeSec: number[] = [];
  const distanceM: number[] = [];
  const heartRate: number[] = [];
  const altitudeM: number[] = [];
  let d = 0;
  let alt = 50;
  let hr = 100;
  let t = 0;
  for (const part of parts) {
    for (let s = 0; s < part.min * 60; s++) {
      hr += (part.hr - hr) / 40;
      d += part.speed;
      alt += part.speed * (part.grade ?? 0);
      timeSec.push(t);
      distanceM.push(d);
      heartRate.push(Math.round(hr + 1.5 * Math.sin(t / 7)));
      altitudeM.push(alt);
      t++;
    }
  }
  return { timeSec, distanceM, ...(opts.noHr ? {} : { heartRate }), ...(opts.noAlt ? {} : { altitudeM }) };
}

const flatRun = (min: number, speed = 3, hr = 140): Part[] => [{ min, speed, hr }];

describe('stablePieces', () => {
  it('gives one piece for a flat, easy run, from minute 10', () => {
    const pieces = stablePieces(stream(flatRun(40)));
    expect(pieces).toHaveLength(1);
    expect(pieces[0].startSec).toBe(600);
    expect(pieces[0].endSec).toBeGreaterThan(2300);
    expect(pieces[0].hr).toBeCloseTo(140, 0);
    expect(pieces[0].paceSecKm).toBeCloseTo(1000 / 3, 0);
    expect(pieces[0].flat).toBe(true);
    expect(pieces[0].from).toBe('stream');
  });

  it('never counts the first 10 minutes: a run of 14 minutes gives nothing', () => {
    expect(stablePieces(stream(flatRun(14)))).toEqual([]);
  });

  it('cuts at a surge and then waits 3 minutes', () => {
    const pieces = stablePieces(stream([{ min: 20, speed: 3, hr: 140 }, { min: 5, speed: 3.6, hr: 160 }, { min: 20, speed: 3, hr: 140 }]));
    // Before, during (5 minutes but too short without 3 minutes to recover) and after.
    expect(pieces).toHaveLength(2);
    expect(pieces[0].endSec).toBeLessThanOrEqual(20 * 60 + 30);
    expect(pieces[1].startSec).toBeGreaterThanOrEqual(25 * 60 + 180);
  });

  it('leaves out pieces that are too short: a different pace every 4 minutes', () => {
    const parts: Part[] = [];
    for (let k = 0; k < 10; k++) parts.push(k % 2 ? { min: 4, speed: 3.5, hr: 152 } : { min: 4, speed: 2.8, hr: 136 });
    expect(stablePieces(stream(parts))).toEqual([]);
  });

  it('cuts at a pause of 30 seconds in the middle', () => {
    const pieces = stablePieces(stream([{ min: 20, speed: 3, hr: 140 }, { min: 0.5, speed: 0, hr: 110 }, { min: 20, speed: 3, hr: 140 }]));
    expect(pieces).toHaveLength(2);
    expect(pieces[0].endSec).toBeLessThanOrEqual(20 * 60);
    expect(pieces[1].startSec).toBeGreaterThanOrEqual(20 * 60 + 30 + 180);
  });

  it('leaves out a hill of 5 percent and keeps the flat parts', () => {
    const pieces = stablePieces(stream([{ min: 20, speed: 3, hr: 140 }, { min: 6, speed: 2.5, hr: 150, grade: 0.05 }, { min: 20, speed: 3, hr: 140 }]));
    for (const p of pieces) expect(p.endSec <= 20 * 60 + 30 || p.startSec >= 26 * 60).toBe(true);
    expect(pieces.length).toBeGreaterThanOrEqual(1);
  });

  it('gives nothing for a run that is only hilly', () => {
    const parts: Part[] = [];
    for (let k = 0; k < 12; k++) parts.push({ min: 4, speed: 3, hr: 145, grade: k % 2 ? -0.05 : 0.05 });
    expect(stablePieces(stream(parts))).toEqual([]);
  });

  it('converts a lightly rolling piece to flat pace', () => {
    const parts: Part[] = [{ min: 12, speed: 3, hr: 140 }];
    // At equal effort uphill slightly slower and downhill slightly faster (as Minetti computes it).
    for (let k = 0; k < 6; k++) parts.push(k % 2 ? { min: 6, speed: 3.33, hr: 140, grade: -0.02 } : { min: 6, speed: 2.7, hr: 140, grade: 0.02 });
    const pieces = stablePieces(stream(parts));
    expect(pieces.length).toBeGreaterThanOrEqual(1);
    const hilly = pieces.filter((p) => !p.flat);
    expect(hilly.length).toBeGreaterThanOrEqual(1);
    // Converted, the flat pace is close to 5:33 per km; the real pace wobbles.
    for (const p of hilly) expect(Math.abs(p.paceSecKm / (1000 / 3) - 1)).toBeLessThan(0.03);
  });

  it('does not count after minute 60 if the heart rate rose at the same pace (drift)', () => {
    const drift = stablePieces(stream([{ min: 60, speed: 3, hr: 140 }, { min: 30, speed: 3, hr: 150 }]));
    expect(drift.every((p) => p.endSec <= 60 * 60 + 30)).toBe(true);
    const steady = stablePieces(stream(flatRun(90)));
    expect(steady.some((p) => p.endSec > 80 * 60)).toBe(true);
  });

  it('gives nothing without heart rate', () => {
    expect(stablePieces(stream(flatRun(40), { noHr: true }))).toEqual([]);
  });

  it('works without elevation: everything counts as flat', () => {
    const pieces = stablePieces(stream(flatRun(40), { noAlt: true }));
    expect(pieces).toHaveLength(1);
    expect(pieces[0].flat).toBe(true);
  });
});

describe('kmPieces', () => {
  const run = stream([{ min: 20, speed: 3, hr: 140 }, { min: 5, speed: 3.6, hr: 160 }, { min: 25, speed: 3, hr: 140 }]);
  const rd = buildRunDetail(run, { logKm: 9.1, logMinutes: 50, builtAt: '', bestKm: null })!;

  it('gives roughly the same pieces from the kilometres, with from km', () => {
    const pieces = kmPieces(rd);
    expect(pieces.length).toBeGreaterThanOrEqual(1);
    expect(pieces.every((p) => p.from === 'km' && p.startSec >= 600)).toBe(true);
  });

  it('same run via series and via kilometres: pace within 3 percent', () => {
    const fine = stablePieces(run);
    const rough = kmPieces(rd);
    const avg = (xs: { paceSecKm: number; distanceM: number }[]) => xs.reduce((s, x) => s + x.paceSecKm * x.distanceM, 0) / xs.reduce((s, x) => s + x.distanceM, 0);
    expect(Math.abs(avg(rough) / avg(fine) - 1)).toBeLessThan(0.03);
  });

  it('leaves out a km with a pause, without heart rate or with a slope', () => {
    const km = (i: number, over: object = {}) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: 330, paceSecKm: 330, hrAvg: 140, gainM: 0, lossM: 0, ...over });
    const kms = [0, 1, 2, 3, 4, 5].map((i) => km(i));
    expect(kmPieces({ kms })).toHaveLength(1);
    expect(kmPieces({ kms: kms.map((k, i) => (i === 3 ? { ...k, pauseSec: 40 } : k)) })).toHaveLength(0);
    expect(kmPieces({ kms: kms.map((k, i) => (i === 3 ? { ...k, hrAvg: undefined } : k)) })).toHaveLength(0);
    expect(kmPieces({ kms: kms.map((k, i) => (i === 3 ? { ...k, gainM: 40 } : k)) })).toHaveLength(0);
  });
});

describe('saving and reading', () => {
  it('reads an intact field and lets a damaged field drop', () => {
    const z = buildZone2Pieces(stream(flatRun(40)), 7.2, 40, new Date('2026-11-09T08:00:00Z'));
    expect(readZone2Pieces(JSON.parse(JSON.stringify(z)))).toEqual(z);
    expect(readZone2Pieces({ ...z, version: 2 })).toBeUndefined();
    expect(readZone2Pieces({ ...z, pieces: [{ ...z.pieces[0], hr: 'x' }] })).toBeUndefined();
    expect(isStaleZone2Pieces(z, 7.2, 40)).toBe(false);
    expect(isStaleZone2Pieces(z, 7.5, 40)).toBe(true);
  });
});
