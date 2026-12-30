import { describe, expect, it } from 'vitest';
import { zoneSeconds } from '../history/hrTime';
import { heartBand, zoneBar } from './liveZone';

const HR = { lthr: 170, maxHr: 190 };

describe('zoneBar', () => {
  it('is the same zone as a finished run counts, at every beat from zone 1 up', () => {
    for (const hr of [HR, { maxHr: 185 }, { lthr: 168 }, { lthr: 170, lt1Hr: 146, maxHr: 191 }]) {
      for (let bpm = 40; bpm <= 230; bpm++) {
        const live = zoneBar(bpm, hr)!;
        const counted = zoneSeconds({ bins: [[bpm, 1]] }, hr)!.indexOf(1) + 1;
        if (bpm < live.parts[0].from) expect([live.zone, counted]).toEqual([0, 1]);
        else expect(live.zone, `${bpm}`).toBe(counted);
      }
    }
  });

  it('five parts fill the bar, and the mark stands in the part of its zone', () => {
    for (let bpm = 115; bpm <= 190; bpm++) {
      const { zone, at, parts } = zoneBar(bpm, HR)!;
      expect(parts.reduce((sum, p) => sum + p.share, 0)).toBeCloseTo(1);
      const before = parts.slice(0, zone - 1).reduce((sum, p) => sum + p.share, 0);
      expect(at).toBeGreaterThanOrEqual(before - 1e-9);
      expect(at).toBeLessThanOrEqual(before + parts[zone - 1].share + 1e-9);
    }
  });

  it('stays on the bar at rest and above the maximum, and zone 5 has room without a maximum', () => {
    expect(zoneBar(55, HR)).toMatchObject({ zone: 0, at: 0 });
    expect(zoneBar(205, HR)).toMatchObject({ zone: 5, at: 1 });
    expect(zoneBar(180, { lthr: 170 })!.parts[4].share).toBeGreaterThan(0.1);
  });

  it('on parts of one width the mark stands in the part of its zone too', () => {
    for (let bpm = 115; bpm <= 205; bpm++) {
      const { zone, evenAt } = zoneBar(bpm, HR)!;
      expect(evenAt).toBeGreaterThanOrEqual((zone - 1) / 5 - 1e-9);
      expect(evenAt).toBeLessThanOrEqual(zone / 5 + 1e-9);
    }
    expect(zoneBar(55, HR)!.evenAt).toBe(0);
  });

  it('no zones without a threshold or maximum', () => {
    expect(zoneBar(140, undefined)).toBeUndefined();
    expect(zoneBar(140, { restingHr: 50 })).toBeUndefined();
  });
});

describe('heartBand', () => {
  it('stands in the band exactly when the beat counts in that zone, and never off the bar', () => {
    for (const zone of [1, 2, 3, 4] as const) {
      let last = 0;
      for (let bpm = 40; bpm <= 230; bpm++) {
        const { from, to, at } = heartBand(zone, bpm, HR)!;
        const live = zoneBar(bpm, HR)!.zone;
        expect(at).toBeGreaterThanOrEqual(last);
        expect(at).toBeLessThanOrEqual(0.97);
        if (live > zone) expect(at).toBeGreaterThan(to);
        else expect(at).toBeLessThanOrEqual(to + 1e-9);
        if (live < zone && zone > 1) expect(at).toBeLessThanOrEqual(from + 1e-9);
        if (live === zone && zone > 1) expect(at).toBeGreaterThan(from);
        last = at!;
      }
    }
  });

  it('has no mark without a heart rate, no too easy in zone 1, and nothing without zones', () => {
    expect(heartBand(2, undefined, HR)).toEqual({ from: 0.3, to: 0.7 });
    expect(heartBand(1, 60, HR)).toMatchObject({ from: 0, at: 0.03 });
    expect(heartBand(2, 140, undefined)).toBeUndefined();
  });
});
