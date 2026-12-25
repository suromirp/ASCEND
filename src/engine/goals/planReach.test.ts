import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { enoughMinutes, kmShare } from './goalRunway';
import { reachLine, reachLostLine } from './planReach';

const goal = (kind: string, name: string, details: object = {}): TrainingGoal => ({ id: 'g', name, kind, details, status: 'active', targetDate: '2027-05-16', requirements: [] }) as unknown as TrainingGoal;
const marathon = goal('run_race', 'Hele marathon', { distanceKm: 42.195 });
const reach = (longest: number) => ({ longest, enough: 150 });

describe('whether the plan gets you there', () => {
  it('asks the same share of the day as the lines of the ladder', () => {
    expect(enoughMinutes('run_race', { distanceKm: 10 })).toBe(36);
    // The longest hike of the written plan, while the route is not filled in.
    expect(enoughMinutes('trek_hut', {})).toBe(180);
    expect(enoughMinutes('bike' as never, {})).toBeUndefined();
  });

  it('says it in the proposal of the goal itself, and nothing when the plan does get there', () => {
    expect(reachLine(marathon, reach(110))[0]).toBe('Je langste training voor je wedstrijd is ongeveer 110 minuten. Dat is weinig voor deze afstand: kies een latere datum, of reken op veel wandelen.');
    expect(reachLine(marathon, reach(150))).toEqual([]);
    expect(reachLine(marathon, undefined)).toEqual([]);
    expect(reachLine(goal('trek_tent', 'Tocht'), reach(110))[0]).toContain('voor vertrek');
    expect(reachLine(goal('day_hike', 'Top'), reach(110))[0]).toContain('voor je tocht');
  });

  it('counts a long run in kilometres too', () => {
    expect(kmShare({ distanceKm: 42 }, { minutes: 135, km: 30 })).toBeGreaterThan(1);
    expect(kmShare({ distanceKm: 42 }, { minutes: 135 })).toBe(0);
  });

  it('names the goal when another change costs it, and only then', () => {
    expect(reachLostLine(marathon, reach(180), reach(110))[0]).toMatch(/^Hele marathon: je langste training voor je wedstrijd is ongeveer 110 minuten\./);
    expect(reachLostLine(marathon, reach(180), reach(155))).toEqual([]);
    expect(reachLostLine(marathon, undefined, reach(110))).toEqual([]);
  });

  it('does not repeat it for a few minutes less toward a goal that was out of reach already', () => {
    expect(reachLostLine(marathon, reach(110), reach(105))).toEqual([]);
    expect(reachLostLine(marathon, reach(110), reach(80))).toHaveLength(1);
  });
});
