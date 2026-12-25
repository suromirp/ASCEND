import { describe, expect, it } from 'vitest';
import { buildHrTime, hrSecondsOf, isStaleHrTime, readHrTime, resolveHrGapSec, zoneResult, zoneSeconds } from './hrTime';

// One reading per second: 600 s at 140 and 300 s at 165.
const set = () => {
  const timeSec: number[] = [];
  const heartRate: (number | null)[] = [];
  for (let t = 0; t <= 900; t++) {
    timeSec.push(t);
    heartRate.push(t < 600 ? 140 : 165);
  }
  return { timeSec, heartRate };
};

describe('seconds per heart rate', () => {
  it('counts the time to the next point per whole beat', () => {
    expect(hrSecondsOf(set())).toEqual([[140, 600], [165, 300]]);
  });

  it('counts a pause without points for at most 10 seconds, and points without heart rate not', () => {
    expect(hrSecondsOf({ timeSec: [0, 1, 301, 302], heartRate: [150, 150, null, 150] })).toEqual([[150, 11]]);
  });

  it('ignores nonsense outside 30 to 240 bpm and gives nothing without a series', () => {
    expect(hrSecondsOf({ timeSec: [0, 1, 2], heartRate: [0, 300, 120] })).toEqual([]);
    expect(hrSecondsOf({ timeSec: [0, 1] })).toEqual([]);
    expect(buildHrTime({ timeSec: [0, 1] }, 5, 30)).toBeUndefined();
  });

  it('stores the totals as a fingerprint', () => {
    const h = buildHrTime(set(), 5, 15, new Date('2026-11-29T10:00:00Z'))!;
    expect(h).toMatchObject({ version: 1, wholeKm: 5, wholeMinutes: 15, builtAt: '2026-11-29T10:00:00.000Z' });
    expect(isStaleHrTime(h, 5, 15)).toBe(false);
    expect(isStaleHrTime(h, 5.1, 15)).toBe(true);
  });
});

describe('seconds per zone on reading', () => {
  // Threshold 170: zone 1 up to 138, zone 2 up to 151, zone 3 up to 163, zone 4 up to 172.
  it('divides with your current zones; below zone 1 is zone 1, above zone 4 is zone 5', () => {
    const bins: [number, number][] = [[100, 5], [138, 10], [139, 20], [151, 30], [160, 40], [170, 50], [180, 60]];
    expect(zoneSeconds({ bins }, { lthr: 170 })).toEqual([15, 50, 40, 50, 60]);
  });

  it('a different threshold gives a different split without a new calculation', () => {
    const h = buildHrTime(set(), 5, 15)!;
    expect(zoneSeconds(h, { lthr: 170 })).toEqual([0, 600, 0, 300, 0]);
    expect(zoneSeconds(h, { lthr: 190 })).toEqual([600, 300, 0, 0, 0]);
  });

  it('gives nothing without a heart rate setting', () => {
    expect(zoneSeconds({ bins: [[140, 1]] }, undefined)).toBeUndefined();
  });
});

describe('readHrTime', () => {
  const ok = { version: 1, wholeKm: 5, wholeMinutes: 30, builtAt: '2026-11-29T10:00:00.000Z', bins: [[140, 600], [150, 20.5]] };
  it('lets a whole field through and drops unknown fields', () => {
    expect(readHrTime({ ...ok, extra: 1 })).toEqual(ok);
  });
  it('refuses a damaged field entirely', () => {
    expect(readHrTime({ ...ok, version: 2 })).toBeUndefined();
    expect(readHrTime({ ...ok, bins: [] })).toBeUndefined();
    expect(readHrTime({ ...ok, bins: [[150, 1], [140, 1]] })).toBeUndefined();
    expect(readHrTime({ ...ok, bins: [[140.5, 1]] })).toBeUndefined();
    expect(readHrTime({ ...ok, bins: [[140, -1]] })).toBeUndefined();
    expect(readHrTime({ ...ok, bins: [[140]] })).toBeUndefined();
    expect(readHrTime('x')).toBeUndefined();
    expect(readHrTime({ ...ok, maxStepSec: 0 })).toBeUndefined();
    expect(readHrTime({ ...ok, maxStepSec: 'x' })).toBeUndefined();
  });
  it('keeps its own gap (Gat in je hartslag) and misses without it', () => {
    expect(readHrTime({ ...ok, maxStepSec: 30 })?.maxStepSec).toBe(30);
    expect(readHrTime(ok)).not.toHaveProperty('maxStepSec');
  });
});

describe('Gat in je hartslag', () => {
  const set = { timeSec: [0, 60, 61], heartRate: [140, 140, 140] };
  it('counts a measuring point for at most as long as the setting', () => {
    expect(hrSecondsOf(set)).toEqual([[140, 11]]);
    expect(hrSecondsOf(set, 30)).toEqual([[140, 31]]);
    expect(hrSecondsOf(set, 5)).toEqual([[140, 6]]);
  });
  it('a field with the default has no own value; another gap makes it stale', () => {
    const now = new Date('2026-11-29T10:00:00Z');
    const std = buildHrTime(set, 5, 30, now)!;
    expect(std).not.toHaveProperty('maxStepSec');
    expect(isStaleHrTime(std, 5, 30, 10)).toBe(false);
    expect(isStaleHrTime(std, 5, 30, 30)).toBe(true);
    const wide = buildHrTime(set, 5, 30, now, 30)!;
    expect(wide.maxStepSec).toBe(30);
    expect(isStaleHrTime(wide, 5, 30, 30)).toBe(false);
    expect(isStaleHrTime(wide, 5, 30)).toBe(false);
  });
  it('an unknown setting reads as the advice', () => {
    expect(resolveHrGapSec({ hrTimeMaxGapSec: 7 })).toBe(10);
    expect(resolveHrGapSec({ hrTimeMaxGapSec: 30 })).toBe(30);
    expect(resolveHrGapSec(undefined)).toBe(10);
  });
});

// Plain spaces make the expected line readable; the real one has hard spaces between number and word.
const plain = (line: string | undefined) => line?.replace(/\u00a0/g, ' ');

describe('zoneResult', () => {
  it('longest zone first, whole minutes, with and before the last; a zone under a minute apart', () => {
    const bins: [number, number][] = [[140, 1920], [160, 360], [120, 60], [180, 20]];
    expect(plain(zoneResult({ bins }, { lthr: 170 })?.line)).toBe('32 min in zone 2, 6 min in zone 3 en 1 min in zone 1. Minder dan een minuut in zone 5.');
    expect(plain(zoneResult({ bins: [[140, 600]] }, { lthr: 170 })?.line)).toBe('10 min in zone 2.');
    expect(plain(zoneResult({ bins: [[140, 600], [168, 40], [200, 5]] }, { lthr: 170 })?.line)).toBe('10 min in zone 2. Minder dan een minuut in zone 4 en 5.');
    expect(plain(zoneResult({ bins: [[120, 40], [140, 40]] }, { lthr: 170 })?.line)).toBe('Minder dan een minuut in zone 1 en 2.');
  });
  it('never breaks between zone and number (360 and 390 px)', () => {
    const line = zoneResult({ bins: [[140, 1920], [160, 360], [180, 20]] }, { lthr: 170 })!.line;
    expect(line).not.toMatch(/zone \d|\d min/);
    expect(line).toMatch(/zone\u00a03\./);
  });
  it('nothing without a setting, without a field or with less than a minute', () => {
    expect(zoneResult({ bins: [[140, 600]] }, undefined)).toBeUndefined();
    expect(zoneResult(undefined, { lthr: 170 })).toBeUndefined();
    expect(zoneResult({ bins: [[140, 30]] }, { lthr: 170 })).toBeUndefined();
  });
});
