import { describe, expect, it } from 'vitest';
import { buildHrTime, hrSecondsOf, isStaleHrTime, readHrTime, resolveHrGapSec, zoneResult, zoneSeconds } from './hrTime';

// Nagemaakt: een punt per seconde, 600 s op 140 en 300 s op 165.
const set = () => {
  const timeSec: number[] = [];
  const heartRate: (number | null)[] = [];
  for (let t = 0; t <= 900; t++) {
    timeSec.push(t);
    heartRate.push(t < 600 ? 140 : 165);
  }
  return { timeSec, heartRate };
};

describe('seconden per hartslag', () => {
  it('telt de tijd tot het volgende punt per hele slag', () => {
    expect(hrSecondsOf(set())).toEqual([[140, 600], [165, 300]]);
  });

  it('telt een pauze zonder punten hoogstens 10 seconden, en punten zonder hartslag niet', () => {
    expect(hrSecondsOf({ timeSec: [0, 1, 301, 302], heartRate: [150, 150, null, 150] })).toEqual([[150, 11]]);
  });

  it('negeert onzin buiten 30 tot 240 bpm en geeft niets zonder reeks', () => {
    expect(hrSecondsOf({ timeSec: [0, 1, 2], heartRate: [0, 300, 120] })).toEqual([]);
    expect(hrSecondsOf({ timeSec: [0, 1] })).toEqual([]);
    expect(buildHrTime({ timeSec: [0, 1] }, 5, 30)).toBeUndefined();
  });

  it('bewaart de totalen als vingerafdruk', () => {
    const h = buildHrTime(set(), 5, 15, new Date('2026-11-29T10:00:00Z'))!;
    expect(h).toMatchObject({ version: 1, wholeKm: 5, wholeMinutes: 15, builtAt: '2026-11-29T10:00:00.000Z' });
    expect(isStaleHrTime(h, 5, 15)).toBe(false);
    expect(isStaleHrTime(h, 5.1, 15)).toBe(true);
  });
});

describe('seconden per zone bij het lezen', () => {
  // Drempel 170: zone 1 tot 138, zone 2 tot 151, zone 3 tot 163, zone 4 tot 172.
  it('verdeelt met je huidige zones; onder zone 1 is zone 1, boven zone 4 is zone 5', () => {
    const bins: [number, number][] = [[100, 5], [138, 10], [139, 20], [151, 30], [160, 40], [170, 50], [180, 60]];
    expect(zoneSeconds({ bins }, { lthr: 170 })).toEqual([15, 50, 40, 50, 60]);
  });

  it('een andere drempel geeft een andere verdeling zonder nieuwe berekening', () => {
    const h = buildHrTime(set(), 5, 15)!;
    expect(zoneSeconds(h, { lthr: 170 })).toEqual([0, 600, 0, 300, 0]);
    expect(zoneSeconds(h, { lthr: 190 })).toEqual([600, 300, 0, 0, 0]);
  });

  it('geeft niets zonder hartslaginstelling', () => {
    expect(zoneSeconds({ bins: [[140, 1]] }, undefined)).toBeUndefined();
  });
});

describe('readHrTime', () => {
  const ok = { version: 1, wholeKm: 5, wholeMinutes: 30, builtAt: '2026-11-29T10:00:00.000Z', bins: [[140, 600], [150, 20.5]] };
  it('laat een heel veld door en laat onbekende velden vallen', () => {
    expect(readHrTime({ ...ok, extra: 1 })).toEqual(ok);
  });
  it('weigert een beschadigd veld in zijn geheel', () => {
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
  it('houdt een eigen gat (Gat in je hartslag) en mist het zonder', () => {
    expect(readHrTime({ ...ok, maxStepSec: 30 })?.maxStepSec).toBe(30);
    expect(readHrTime(ok)).not.toHaveProperty('maxStepSec');
  });
});

describe('Gat in je hartslag', () => {
  const set = { timeSec: [0, 60, 61], heartRate: [140, 140, 140] };
  it('telt een meetpunt hoogstens zo lang als de instelling', () => {
    expect(hrSecondsOf(set)).toEqual([[140, 11]]);
    expect(hrSecondsOf(set, 30)).toEqual([[140, 31]]);
    expect(hrSecondsOf(set, 5)).toEqual([[140, 6]]);
  });
  it('een veld met de standaard heeft geen eigen waarde; een ander gat maakt het oud', () => {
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
  it('een onbekende instelling leest als het advies', () => {
    expect(resolveHrGapSec({ hrTimeMaxGapSec: 7 })).toBe(10);
    expect(resolveHrGapSec({ hrTimeMaxGapSec: 30 })).toBe(30);
    expect(resolveHrGapSec(undefined)).toBe(10);
  });
});

// De zin met gewone spaties, om te lezen; de echte zin heeft harde spaties tussen getal en woord.
const plain = (line: string | undefined) => line?.replace(/\u00a0/g, ' ');

describe('zoneResult', () => {
  it('langste zone eerst, hele minuten, met en voor de laatste; een zone onder een minuut apart', () => {
    const bins: [number, number][] = [[140, 1920], [160, 360], [120, 60], [180, 20]];
    expect(plain(zoneResult({ bins }, { lthr: 170 })?.line)).toBe('32 min in zone 2, 6 min in zone 3 en 1 min in zone 1. Minder dan een minuut in zone 5.');
    expect(plain(zoneResult({ bins: [[140, 600]] }, { lthr: 170 })?.line)).toBe('10 min in zone 2.');
    expect(plain(zoneResult({ bins: [[140, 600], [168, 40], [200, 5]] }, { lthr: 170 })?.line)).toBe('10 min in zone 2. Minder dan een minuut in zone 4 en 5.');
    expect(plain(zoneResult({ bins: [[120, 40], [140, 40]] }, { lthr: 170 })?.line)).toBe('Minder dan een minuut in zone 1 en 2.');
  });
  it('breekt nooit tussen zone en getal (360 en 390 px)', () => {
    const line = zoneResult({ bins: [[140, 1920], [160, 360], [180, 20]] }, { lthr: 170 })!.line;
    expect(line).not.toMatch(/zone \d|\d min/);
    expect(line).toMatch(/zone\u00a03\./);
  });
  it('niets zonder instelling, zonder veld of met minder dan een minuut', () => {
    expect(zoneResult({ bins: [[140, 600]] }, undefined)).toBeUndefined();
    expect(zoneResult(undefined, { lthr: 170 })).toBeUndefined();
    expect(zoneResult({ bins: [[140, 30]] }, { lthr: 170 })).toBeUndefined();
  });
});
