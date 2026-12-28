import { describe, expect, it } from 'vitest';
import { zoneGuide, ZONE_GUIDE_TEXT } from './zoneGuide';
import { zoneBpm } from './heartRateZones';
import { racePaces } from '../running/racePaces';

// Made-up values: a threshold of 170 and a test run of 5 km in 27 minutes.
const paces = racePaces([{ date: '2026-11-01', km: 5, minutes: 27 }])!;

describe('zoneGuide', () => {
  it('five rows with the same heart rate as the rest of the app, zone 5 above zone 4', () => {
    const g = zoneGuide(2, { lthr: 170 }, paces);
    expect(g.rows.map((r) => r.zone)).toEqual([1, 2, 3, 4, 5]);
    const two = zoneBpm(2, { lthr: 170 })!;
    expect(g.rows[1].bpm).toBe(`${two[0]} tot ${two[1]} bpm`);
    expect(g.rows[4].bpm).toBe(`boven ${zoneBpm(4, { lthr: 170 })![1]} bpm`);
    expect(g.todayBpm).toBe(`mik op ${Math.round((two[0] + two[1]) / 2)}`);
    expect(zoneGuide(5, { lthr: 170 }, paces).todayBpm).toBe(g.rows[4].bpm);
    expect(g.rows.filter((r) => r.today).map((r) => r.zone)).toEqual([2]);
    expect(g.ownHr).toBe(true);
    expect(g.source[0]).toBe(ZONE_GUIDE_TEXT.lthr);
  });

  it('the pace as the trainings use it; zone 1 and 5 without a pace', () => {
    const g = zoneGuide(3, undefined, paces);
    expect(g.rows[0].pace).toBeUndefined();
    expect(g.rows[4].pace).toBeUndefined();
    expect(g.rows[1].pace).toMatch(/^\d:\d\d tot \d:\d\d \/km$/);
    expect(g.rows[2].pace).not.toBe(g.rows[1].pace);
    expect(g.source).toEqual([ZONE_GUIDE_TEXT.noHr, 'Tempo: geschat uit je testloop van 1 november.']);
    expect(g.ownHr).toBe(false);
    expect(g.todayBpm).toBeUndefined();
  });

  it('without heart rate and test run only the zones; for walking no pace and no pace source', () => {
    const none = zoneGuide(2, undefined, undefined);
    expect(none.rows.every((r) => !r.bpm && !r.pace)).toBe(true);
    const walk = zoneGuide(2, { maxHr: 190 }, paces, false);
    expect(walk.rows.every((r) => !r.pace)).toBe(true);
    expect(walk.source).toEqual([ZONE_GUIDE_TEXT.maxHr, ZONE_GUIDE_TEXT.five]);
  });
});
