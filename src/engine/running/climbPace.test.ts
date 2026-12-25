import { describe, it, expect } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { ActivityDetail, TerrainStretch } from '../../models/activityDetail';
import { CLIMB_PACE_MIN, climbPace, climbPaceBasisLine, climbPaceWaitLine, goalDayOwnLine, hoursBandText, ownHikingBand, stageOwnLine, stageTimeEstimate } from './climbPace';
import { estimatedHikingMinutes } from '../goals/goalRoute';

// Made up treks: only the climb and descent stretches their profile would give.
function stretch(kind: 'climb' | 'descent', metres: number, metresPerHour: number, gradientPct = 10): TerrainStretch {
  const sec = Math.round((metres / metresPerHour) * 3600);
  return { kind, startSec: 0, sec, distanceM: Math.round(metres / (gradientPct / 100)), metres, gradientPct };
}

function detail(stretches: TerrainStretch[], gainAgreementPct?: number): ActivityDetail {
  return { version: 1, source: 'garmin', sliceCount: 0, slices: [], stretches, movingSec: 3600, quality: { heartRateCoveragePct: 100, ...(gainAgreementPct !== undefined ? { gainAgreementPct } : {}) } };
}

let n = 0;
function hike(date: string, stretches: TerrainStretch[], extra: { packKg?: number; indoor?: boolean; run?: boolean; gainAgreementPct?: number } = {}): SessionLog {
  n++;
  return {
    id: `log_${n}`, templateId: extra.run ? 'tpl_easy_run' : 'tpl_mountain_hike', type: extra.run ? 'cardio' : 'hiking', sport: extra.run ? 'running' : 'hiking',
    completedDate: date, completedAt: `${date}T12:00:00.000Z`, variant: 'full', durationMinutes: 240, source: 'garmin',
    outdoorData: { durationMinutes: 240, distanceKm: 14, elevationGainM: 800, elevationLossM: 800, ...(extra.packKg !== undefined ? { backpackWeightKg: extra.packKg } : {}), ...(extra.indoor ? { environment: 'treadmill' } : {}) },
    detail: detail(stretches, extra.gainAgreementPct),
  } as SessionLog;
}

const TODAY = '2026-10-30';

// Three trips with two climbs of at least 100 metres and one descent each: just enough.
function enoughHikes(packKg?: number | (number | undefined)[]): SessionLog[] {
  const pack = (i: number) => (Array.isArray(packKg) ? packKg[i] : packKg);
  return [
    hike('2026-09-05', [stretch('climb', 200, 400), stretch('climb', 120, 450), stretch('descent', 300, 700)], { packKg: pack(0) }),
    hike('2026-09-20', [stretch('climb', 180, 500), stretch('climb', 110, 420), stretch('descent', 250, 800)], { packKg: pack(1) }),
    hike('2026-10-11', [stretch('climb', 250, 480), stretch('climb', 100, 520), stretch('descent', 280, 750)], { packKg: pack(2) }),
  ];
}

describe('climbPace: your own climbing pace from your treks', () => {
  it('counts nothing without climbing', () => {
    expect(climbPace([], TODAY)).toBeUndefined();
  });

  it('waits until there are six climbs from three treks, and says how many there already are', () => {
    const two = enoughHikes().slice(0, 2);
    expect(climbPace(two, TODAY)).toEqual({ state: 'notYet', climbs: 4, trips: 2 });
    // Six climbs but from two trips: not yet.
    const crowded = [
      hike('2026-09-05', [stretch('climb', 200, 400), stretch('climb', 120, 450), stretch('climb', 100, 470)]),
      hike('2026-09-20', [stretch('climb', 180, 500), stretch('climb', 110, 420), stretch('climb', 130, 430)]),
    ];
    expect(climbPace(crowded, TODAY)).toMatchObject({ state: 'notYet', climbs: 6, trips: 2 });
    expect(CLIMB_PACE_MIN).toEqual({ climbs: 6, trips: 3 });
  });

  it('after enough climbs gives the median up and down, with the band of the middle part', () => {
    const r = climbPace(enoughHikes(), TODAY);
    expect(r?.state).toBe('enough');
    if (r?.state !== 'enough') return;
    // In order 400 (200 m), 420 (110), 450 (120), 480 (250), 500 (180), 520 (100). Weighted by metres half of
    // 960 m lies at 480; the plain median would be 465.
    expect(r.pace.upMph).toBe(480);
    expect(r.pace.upSlow).toBe(420);
    expect(r.pace.upFast).toBe(500);
    expect(r.pace.upSlow).toBeLessThan(r.pace.upMph);
    expect(r.pace.upFast).toBeGreaterThan(r.pace.upMph);
    expect(r.pace.downMph).toBe(750);
    expect(r.pace).toMatchObject({ climbs: 6, trips: 3, descents: 3, lastDate: '2026-10-11' });
    expect(r.pace.packKg).toBeUndefined();
  });

  it('names the backpack weight only if it is known for at least three quarters of the climbs', () => {
    const r = climbPace(enoughHikes(9), TODAY);
    expect(r?.state === 'enough' && r.pace.packKg).toBe(9);
    // Known for four of six climbs: too few, so no weight.
    const some = climbPace(enoughHikes([9, 9, undefined]), TODAY);
    expect(some?.state === 'enough' && some.pace.packKg).toBeUndefined();
  });

  it('leaves out running, the treadmill, an unreliable elevation, the future and the old year', () => {
    const noise = [
      hike('2026-09-01', [stretch('climb', 200, 900)], { run: true }),
      hike('2026-09-02', [stretch('climb', 200, 900)], { indoor: true }),
      hike('2026-09-03', [stretch('climb', 200, 900)], { gainAgreementPct: 200 }),
      hike('2026-11-02', [stretch('climb', 200, 900)]),
      hike('2025-09-01', [stretch('climb', 200, 900)]),
      // Below 100 metres or 8 percent does not count, up and down.
      hike('2026-09-04', [stretch('climb', 90, 900), stretch('climb', 300, 900, 6), stretch('descent', 90, 2000), stretch('descent', 300, 2000, 5)]),
    ];
    const r = climbPace([...enoughHikes(), ...noise], TODAY);
    expect(r?.state === 'enough' && r.pace).toMatchObject({ upMph: 480, climbs: 6, descents: 3, downMph: 750 });
  });

  it('weighs by metres climbed: a long slow climb counts heavier than short fast ones', () => {
    const r = climbPace([
      hike('2026-09-05', [stretch('climb', 800, 350), stretch('climb', 100, 600)]),
      hike('2026-09-20', [stretch('climb', 100, 620), stretch('climb', 100, 610)]),
      hike('2026-10-11', [stretch('climb', 100, 630), stretch('climb', 100, 640)]),
    ], TODAY);
    // Five of six climbs are fast, but 800 of the 1300 metres went at 350 per hour.
    expect(r?.state === 'enough' && r.pace.upMph).toBe(350);
  });

  it('counts today, tomorrow does not', () => {
    const today = hike(TODAY, [stretch('climb', 200, 470)]);
    const r = climbPace([...enoughHikes().slice(0, 2), today], TODAY);
    expect(r).toMatchObject({ state: 'notYet', climbs: 5, trips: 3 });
  });
});

describe('ownHikingBand and stageTimeEstimate: a stage at your own pace', () => {
  const pace = (() => {
    const r = climbPace(enoughHikes(), TODAY);
    if (r?.state !== 'enough') throw new Error('test vraagt genoeg klimmen');
    return r.pace;
  })();

  it('calculates with the norm for flat and your own pace for up and down, as a band of at least an hour', () => {
    const band = ownHikingBand(pace, { km: 20, up: 1100, down: 1100 });
    expect(band.high - band.low).toBeGreaterThanOrEqual(60);
    expect(band.low % 30).toBe(0);
    expect(band.high % 30).toBe(0);
    // Faster than 300 m per hour up: shorter than the norm.
    expect(band.mid).toBeLessThan(estimatedHikingMinutes(20, 1100, 1100));
    expect(band.low).toBeLessThanOrEqual(band.mid);
    expect(band.high).toBeGreaterThanOrEqual(band.mid);
  });

  it('makes it slower with a heavier backpack than on your climbs, never faster with a lighter one', () => {
    const light = climbPace(enoughHikes(5), TODAY);
    if (light?.state !== 'enough') throw new Error('genoeg');
    const same = ownHikingBand(light.pace, { km: 20, up: 1100, down: 1100 });
    const heavy = ownHikingBand(light.pace, { km: 20, up: 1100, down: 1100 }, { packKg: 15, bodyKg: 75 });
    const lighter = ownHikingBand(light.pace, { km: 20, up: 1100, down: 1100 }, { packKg: 2, bodyKg: 75 });
    expect(heavy.mid).toBeGreaterThan(same.mid);
    expect(lighter.mid).toBe(same.mid);
    // Without a known weight on the climbs no conversion: unknown does not count as 0.
    const unknown = climbPace(enoughHikes([5, 5, undefined]), TODAY);
    if (unknown?.state !== 'enough') throw new Error('genoeg');
    expect(ownHikingBand(unknown.pace, { km: 20, up: 1100, down: 1100 }, { packKg: 15, bodyKg: 75 }).mid).toBe(ownHikingBand(unknown.pace, { km: 20, up: 1100, down: 1100 }).mid);
    // Without body weight no conversion.
    expect(ownHikingBand(light.pace, { km: 20, up: 1100, down: 1100 }, { packKg: 15 }).mid).toBe(same.mid);
  });

  it('falls back on the old estimate without enough climbs, and if the setting is off', () => {
    const stage = { km: 15.4, up: 663, down: 713 };
    expect(stageTimeEstimate(undefined, stage)).toEqual({ kind: 'norm', minutes: estimatedHikingMinutes(15.4, 663, 713) });
    expect(stageTimeEstimate({ state: 'notYet', climbs: 2, trips: 1 }, stage).kind).toBe('norm');
    expect(stageTimeEstimate({ state: 'enough', pace }, stage, { on: false }).kind).toBe('norm');
    const own = stageTimeEstimate({ state: 'enough', pace }, stage);
    expect(own.kind).toBe('own');
  });

  it('says the stage time and the day of your main goal only at your own pace', () => {
    const own = stageTimeEstimate({ state: 'enough', pace }, { km: 20, up: 1100, down: 1100 });
    expect(stageOwnLine(own)).toMatch(/^Op je eigen tempo \d+(,5)? tot \d+(,5)? uur lopen, zonder pauzes\.$/);
    expect(goalDayOwnLine(own, { km: 20, up: 1100, down: 1100 })).toContain('20 km met 1.100 m omhoog en 1.100 m omlaag');
    expect(goalDayOwnLine(own, { km: 20, up: 1100, down: 1100 })).toContain('De wandelnorm zegt 8 uur 20 min.');
    const norm = stageTimeEstimate(undefined, { km: 20, up: 1100, down: 1100 });
    expect(stageOwnLine(norm)).toBeUndefined();
    expect(goalDayOwnLine(norm, { km: 20, up: 1100, down: 1100 })).toBeUndefined();
  });

  it('says the band in whole and half hours', () => {
    expect(hoursBandText({ low: 390, high: 450 })).toBe('6,5 tot 7,5 uur');
    expect(hoursBandText({ low: 360, high: 420 })).toBe('6 tot 7 uur');
  });
});

describe('the words with your climbing pace', () => {
  it('says what the number rests on and how many more are needed', () => {
    const r = climbPace(enoughHikes(9), TODAY);
    if (r?.state !== 'enough') throw new Error('genoeg');
    expect(climbPaceBasisLine(r.pace)).toBe('Uit 6 klimmen in 3 tochten van het laatste jaar, op hellingen van ongeveer 10 procent, met gemiddeld 9 kg rugzak.');
    const none = climbPace(enoughHikes(), TODAY);
    if (none?.state !== 'enough') throw new Error('genoeg');
    expect(climbPaceBasisLine(none.pace)).toContain('zonder bekend rugzakgewicht');
    expect(climbPaceWaitLine({ state: 'notYet', climbs: 1, trips: 1 })).toBe('Je eigen klimtempo zie je na 6 klimmen van minstens 100 meter uit 3 tochten. Nu zijn het er 1 uit 1 tocht.');
  });
});
