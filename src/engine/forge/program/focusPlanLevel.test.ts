import { describe, expect, it } from 'vitest';
import { BEGINNER_SETS, focusPlaces, focusPlan, groupLevelsFor, normalBigSets, type FocusPlanInput } from './focusPlan';
import type { StrengthAim } from './strengthSettings/strengthChoices';
import type { StrengthLevel } from '../../../data/goalGrowth';

const plan = (input: Partial<FocusPlanInput> & Pick<FocusPlanInput, 'days' | 'minutes'>) => focusPlan({ aim: 'hypertrofie', levels: {}, ...input });
const all = (level: StrengthLevel) => groupLevelsFor({ boven: level, benen: level });

describe('Beginner gives Normaal 8 and Meer 12', () => {
  it('with Hypertrofie and enough room: back, chest and legs at 8, on Meer 12', () => {
    const p = plan({ days: 5, minutes: 75, levels: { borst: 'meer' }, groupLevels: all('beginner') });
    expect(p.groups.rug).toBe(BEGINNER_SETS.normaal);
    expect(p.groups.benen).toBe(BEGINNER_SETS.normaal);
    expect(p.groups.borst).toBe(BEGINNER_SETS.meer);
    // The small groups do not follow the level.
    expect(p.groups.schouders).toBe(6);
    expect(p.groups.armen).toBe(4);
  });

  it('with every goal at most 8 and 12; what is already lower stays', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as StrengthAim[]) {
      expect(normalBigSets(aim, 'beginner'), aim).toBeLessThanOrEqual(8);
      expect(normalBigSets(aim, 'beginner'), aim).toBe(Math.min(8, normalBigSets(aim, 'gevorderd')));
    }
    expect(normalBigSets('hypertrofie', 'gevorderd')).toBe(10);
    expect(normalBigSets('hypertrofie', 'ervaren')).toBe(10);
    expect(normalBigSets('fitheid', 'beginner')).toBe(6);
  });
});

describe('the level per group', () => {
  it('for every group Gevorderd or Ervaren: equal to without a level (phase 1)', () => {
    const cases: Partial<FocusPlanInput>[] = [
      { days: 3, minutes: 60, levels: { borst: 'meer' } },
      { days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', armen: 'meer' } },
      { aim: 'lopen_bergen', days: 4, minutes: 60, legHeavyDays: 2, levels: { rug: 'meer' } },
      { aim: 'kracht', days: 2, minutes: 45, levels: {} },
    ];
    for (const c of cases) {
      const base = plan(c as FocusPlanInput);
      expect(plan({ ...(c as FocusPlanInput), groupLevels: all('gevorderd') })).toEqual(base);
      expect(plan({ ...(c as FocusPlanInput), groupLevels: all('ervaren') })).toEqual(base);
      const full = { aim: 'hypertrofie', levels: {}, ...c } as FocusPlanInput;
      expect(focusPlaces({ ...full, groupLevels: all('ervaren') })).toBe(focusPlaces(full));
    }
  });

  it('legs Beginner, upper body Gevorderd, 3 times 60, chest on Meer', () => {
    const p = plan({ days: 3, minutes: 60, levels: { borst: 'meer' }, groupLevels: groupLevelsFor({ boven: 'gevorderd', benen: 'beginner' }) });
    expect(p.groups).toEqual({ borst: 15, rug: 9, schouders: 5, armen: 3, benen: 7, bil: 3, kuit: 3 });
    expect(p.total).toBe(45);
    expect(p.capacity).toBe(48);
  });

  it('the trunk follows no part', () => {
    expect(groupLevelsFor({ boven: 'beginner', benen: 'ervaren' })).not.toHaveProperty('romp');
    const a = plan({ aim: 'lopen_bergen', days: 4, minutes: 60, levels: {}, groupLevels: all('beginner') });
    const b = plan({ aim: 'lopen_bergen', days: 4, minutes: 60, levels: {} });
    expect(a.groups.romp).toBe(b.groups.romp);
  });
});

describe('the fixed rules go first, with every combination of levels', () => {
  const LEVELS: StrengthLevel[] = ['beginner', 'gevorderd', 'ervaren'];
  const combos = LEVELS.flatMap((upper) => LEVELS.map((legs) => groupLevelsFor({ boven: upper, benen: legs })));

  it('legs on Ervaren and two leg-heavy running days: legs on Meer stays off', () => {
    for (const upper of LEVELS) {
      const p = plan({ days: 4, minutes: 75, levels: { benen: 'meer' }, legHeavyDays: 2, spareLegs: true, groupLevels: groupLevelsFor({ boven: upper, benen: 'ervaren' }) });
      expect(p.levels.benen).toBe('normaal');
      expect(p.refused.some((r) => r.group === 'benen' && r.reason === 'lopen')).toBe(true);
    }
  });

  it('legs on Beginner and three leg-heavy running days: legs at most 6, as always', () => {
    for (const upper of LEVELS) {
      const p = plan({ days: 4, minutes: 75, levels: { benen: 'meer' }, legHeavyDays: 3, groupLevels: groupLevelsFor({ boven: upper, benen: 'beginner' }) });
      expect(p.groups.benen ?? 0).toBeLessThanOrEqual(6);
    }
  });

  it('the number of places is with no combination higher than three or than the number of trainings minus one', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as StrengthAim[]) {
      for (const days of [2, 3, 4, 5]) {
        for (const minutes of [30, 45, 60, 90]) {
          for (const groupLevels of combos) {
            const places = focusPlaces({ aim, days, minutes, levels: {}, groupLevels });
            expect(places).toBeLessThanOrEqual(3);
            expect(places).toBeLessThanOrEqual(days - 1);
          }
        }
      }
    }
  });
});
