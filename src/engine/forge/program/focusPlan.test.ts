import { describe, expect, it } from 'vitest';
import { regionDays } from './blockLayout';
import { PHASE_MOUNTAIN } from '../../planning/programLayout';
import { FOCUS_ORDER } from './focusAdvice';
import { focusDayKinds, focusPlaces, focusPlan, focusVerdict, ownTargets, regionCapacity, UPPER_HEAVY_FOUR, type FocusPlanInput } from './focusPlan';
import { slimTargets } from '../session/forgeSlim';
import { FOCUS_LEVEL_GROUPS } from './strengthSettings/focusLevels';
import type { BudgetChange } from './strengthSettings/budgetChange';

const plan = (input: Partial<FocusPlanInput> & Pick<FocusPlanInput, 'days' | 'minutes'>) => focusPlan({ aim: 'hypertrofie', levels: {}, ...input });
const sum = (groups: Partial<Record<string, number>>) => Object.values(groups).reduce<number>((n, v) => n + (v ?? 0), 0);

describe('the groups', () => {
  it('the focus follows FOCUS_ORDER, with the trunk behind it', () => {
    expect([...FOCUS_LEVEL_GROUPS]).toEqual([...FOCUS_ORDER, 'romp']);
  });
});

describe('the four examples from 3.7', () => {
  it('3 times 60 minutes, chest on Meer: 47 of 48', () => {
    const p = plan({ days: 3, minutes: 60, levels: { borst: 'meer' } });
    expect(p.groups).toEqual({ rug: 9, borst: 15, schouders: 5, armen: 3, benen: 9, bil: 3, kuit: 3 });
    expect(p.total).toBe(47);
    expect(p.capacity).toBe(48);
    expect(p.places).toBe(1);
    expect(p.used).toBe(1);
    expect(p.refused).toEqual([]);
    expect(p.lowered).toEqual(['rug', 'schouders', 'armen', 'benen', 'bil', 'kuit']);
  });
  it('4 times 60 minutes, back, chest and arms on Meer: 60 of 64, nothing drops', () => {
    const p = plan({ days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', armen: 'meer' } });
    expect(p.groups).toEqual({ rug: 15, borst: 15, schouders: 6, armen: 6, benen: 10, bil: 4, kuit: 4 });
    expect(p.total).toBe(60);
    expect(p.capacity).toBe(64);
    expect(p.places).toBe(3);
    expect(p.lowered).toEqual([]);
  });
  it('5 trainings, chest, back and legs on Meer: 63 of 80 (the 17 left are not filled up)', () => {
    const p = plan({ days: 5, minutes: 60, levels: { borst: 'meer', rug: 'meer', benen: 'meer' } });
    expect(p.groups).toEqual({ rug: 15, borst: 15, schouders: 6, armen: 4, benen: 15, bil: 4, kuit: 4 });
    expect(p.total).toBe(63);
    expect(p.capacity - p.total).toBe(17);
  });
  it('4 trainings, Sterk voor de berg, two leg-heavy running days, back on Meer: 51 of 64', () => {
    const p = plan({ aim: 'lopen_bergen', days: 4, minutes: 60, legHeavyDays: 2, levels: { rug: 'meer' } });
    expect(p.groups).toEqual({ rug: 15, borst: 6, schouders: 6, armen: 4, benen: 8, bil: 4, kuit: 6, romp: 2 });
    expect(p.total).toBe(51);
    // Legs on Meer is off.
    expect(plan({ aim: 'lopen_bergen', days: 4, minutes: 60, legHeavyDays: 2, levels: { rug: 'meer', benen: 'meer' } }).refused.map((r) => [r.group, r.reason])).toEqual([['benen', 'lopen']]);
  });
});

// The room per region from the kinds of day.
describe('with day kinds: the four examples with the setup the week chooses', () => {
  const withKinds = (input: Partial<FocusPlanInput> & Pick<FocusPlanInput, 'days' | 'minutes'>) => {
    const full: FocusPlanInput = { aim: 'hypertrofie', levels: {}, ...input };
    return focusPlan({ ...full, dayKinds: focusDayKinds(full) });
  };

  it('examples 1, 3 and 4 are equal to 3.7, with and without day kinds', () => {
    const cases: (Partial<FocusPlanInput> & Pick<FocusPlanInput, 'days' | 'minutes'>)[] = [
      { days: 3, minutes: 60, levels: { borst: 'meer' } },
      { days: 5, minutes: 60, levels: { borst: 'meer', rug: 'meer', benen: 'meer' } },
      { aim: 'lopen_bergen', days: 4, minutes: 60, legHeavyDays: 2, levels: { rug: 'meer' } },
    ];
    for (const input of cases) {
      const a = withKinds(input);
      const b = plan(input);
      expect(a.groups, JSON.stringify(input)).toEqual(b.groups);
      expect(a.refused).toEqual(b.refused);
    }
    expect(focusDayKinds({ aim: 'lopen_bergen', days: 4, minutes: 60, legHeavyDays: 2, levels: { rug: 'meer' } })).toEqual(['boven', 'onder', 'boven', 'onder_licht']);
  });

  it('example 2: Automatisch picks upper, lower, upper, without legs, and then the values of 3.7 apply', () => {
    const input: FocusPlanInput = { aim: 'hypertrofie', days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', armen: 'meer' } };
    expect(focusDayKinds(input)).toEqual([...UPPER_HEAVY_FOUR]);
    const p = withKinds(input);
    expect(p.groups).toEqual({ rug: 15, borst: 15, schouders: 6, armen: 6, benen: 10, bil: 4, kuit: 4 });
    expect(p.regions).toEqual({ upper: 48, lower: 16 });
    expect(p.refused).toEqual([]);
    expect(p.lowered).toEqual([]);
  });

  it('example 2 with upper and lower chosen: back and chest drop to 12, arms on Meer drops out with the reason', () => {
    const p = plan({ days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', armen: 'meer' }, dayKinds: ['boven', 'onder', 'boven', 'onder'] });
    expect(p.regions).toEqual({ upper: 32, lower: 32 });
    expect(p.groups).toEqual({ rug: 12, borst: 12, schouders: 4, armen: 3, benen: 10, bil: 4, kuit: 4 });
    expect(p.levels.armen).toBe('normaal');
    expect(p.used).toBe(2);
    expect(p.refused).toEqual([{ group: 'armen', reason: 'past_niet', text: 'Geen plek meer: armen op Meer past niet in 2 trainingen voor je bovenlichaam.' }]);
    expect(p.fits).toBe(true);
    expect(focusDayKinds({ aim: 'hypertrofie', days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', armen: 'meer' }, layout: 'upper_lower' })).toEqual(['boven', 'onder', 'boven', 'onder']);
  });

  it('only the upper body drops; legs, glutes and calf stay', () => {
    const p = plan({ days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer' }, dayKinds: ['boven', 'onder', 'boven', 'onder'] });
    expect(p.groups).toMatchObject({ benen: 10, bil: 4, kuit: 4 });
    expect(p.lowered.every((g) => ['rug', 'borst', 'schouders', 'armen'].includes(g))).toBe(true);
  });

  it('Automatisch does not switch when legs and glutes do not fit on one day, and never without levels', () => {
    expect(focusDayKinds({ aim: 'hypertrofie', days: 4, minutes: 60, levels: { rug: 'meer', borst: 'meer', benen: 'meer' } })).toEqual(['boven', 'onder', 'boven', 'onder']);
    expect(focusDayKinds({ aim: 'hypertrofie', days: 4, minutes: 60, levels: {} })).toEqual(['boven', 'onder', 'boven', 'onder']);
    expect(focusDayKinds({ aim: 'hypertrofie', days: 3, minutes: 60, levels: { rug: 'meer' } })).toEqual(['heel_zwaar', 'heel_zwaar', 'heel_zwaar']);
  });

  it('full body: the regions have the room of the week, so nothing changes', () => {
    const input = { days: 3, minutes: 45, levels: { rug: 'meer' as const } };
    const a = plan({ ...input, dayKinds: ['heel_zwaar', 'heel_zwaar', 'heel_zwaar'] });
    expect(a.regions).toEqual({ upper: 36, lower: 36 });
    expect(a.groups).toEqual(plan(input).groups);
  });

  it('regionCapacity counts the days per region times the sets per training', () => {
    expect(regionCapacity(['boven', 'onder', 'boven', 'onder_licht', 'zonder_benen'], 75)).toEqual({ upper: 60, lower: 40 });
    expect(regionCapacity(['heel_zwaar', 'heel_zonder_benen'], 60)).toEqual({ upper: 32, lower: 16 });
  });
});

describe('places, everything on Normaal (3.3)', () => {
  const cases: [number, number, number][] = [[2, 45, 0], [2, 60, 0], [2, 75, 1], [3, 45, 0], [3, 60, 1], [3, 75, 2], [4, 45, 1], [4, 60, 3], [4, 75, 3], [5, 45, 3], [5, 60, 3]];
  for (const [days, minutes, places] of cases) {
    it(`${days} times ${minutes} minutes: ${places}`, () => {
      expect(focusPlaces({ aim: 'hypertrofie', days, minutes, levels: {} })).toBe(places);
    });
  }
  it('a large group on Onderhouden can give one place more', () => {
    expect(focusPlaces({ aim: 'hypertrofie', days: 3, minutes: 60, levels: {} })).toBe(1);
    expect(focusPlaces({ aim: 'hypertrofie', days: 3, minutes: 60, levels: { benen: 'onderhouden' } })).toBe(2);
  });
  it('adjustable: a fixed number, and one place less with much running if you turn that on', () => {
    expect(focusPlaces({ aim: 'hypertrofie', days: 2, minutes: 45, levels: {}, places: 2 })).toBe(2);
    expect(focusPlaces({ aim: 'hypertrofie', days: 4, minutes: 60, levels: {}, legHeavyDays: 3 })).toBe(3);
    expect(focusPlaces({ aim: 'hypertrofie', days: 4, minutes: 60, levels: {}, legHeavyDays: 3, fewerPlacesWhenRunning: true })).toBe(2);
  });
  it('sets per training is adjustable: 45 and 75 minutes calculate proportionally', () => {
    expect(plan({ days: 3, minutes: 45 }).capacity).toBe(36);
    expect(plan({ days: 3, minutes: 75 }).capacity).toBe(60);
    expect(plan({ days: 3, minutes: 60, setsPerSession: 20 }).capacity).toBe(60);
  });
});

describe('when it does not fit', () => {
  it('step 1: Normaal drops per round to the floor (large 6, shoulders 4, the rest 3)', () => {
    const p = plan({ days: 2, minutes: 75, levels: { rug: 'meer' } });
    expect(p.capacity).toBe(40);
    expect(p.groups).toEqual({ rug: 15, borst: 6, schouders: 4, armen: 3, benen: 6, bil: 3, kuit: 3 });
    expect(p.refused).toEqual([]);
  });
  it('step 2: then Meer drops to 12 (small groups proportionally)', () => {
    // 3 times 60 with two places (a setting): 31 minus 12 plus 30 is 49, one too many; back and chest at 12 fits.
    const p = plan({ days: 3, minutes: 60, places: 2, levels: { rug: 'meer', borst: 'meer' } });
    expect(p.groups.rug).toBeLessThan(15);
    expect(p.groups.rug).toBeGreaterThanOrEqual(12);
    expect(p.total).toBeLessThanOrEqual(48);
    expect(p.refused).toEqual([]);
    expect(p.groups.benen).toBe(6);
  });
  it('step 3: if it still does not fit, then a refusal with a reason', () => {
    const p = plan({ days: 2, minutes: 60, places: 1, levels: { rug: 'meer' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['rug', 'past_niet']]);
    expect(p.refused[0].text).toBe('Geen plek meer: rug op Meer past niet in 2 trainingen van 60 minuten.');
    expect(p.levels.rug).toBe('normaal');
    expect(p.fits).toBe(true);
  });
  it('step 4: without Meer everything drops to Onderhouden, at 2 times 45 minutes (24 against 31)', () => {
    const p = plan({ days: 2, minutes: 45 });
    expect(p.capacity).toBe(24);
    expect(p.holding).toBe(true);
    expect(p.total).toBeLessThanOrEqual(24);
    expect(p.groups).toEqual({ rug: 4, borst: 4, schouders: 4, armen: 2, benen: 4, bil: 2, kuit: 3 });
    expect(p.holdingText).toBe('In deze week houd je vast wat je hebt. Groeien vraagt meer tijd.');
  });
  it('what you set to Onderhouden yourself never drops further', () => {
    const p = plan({ days: 2, minutes: 45, levels: { schouders: 'onderhouden' } });
    expect(p.groups.schouders).toBe(4);
    const q = plan({ days: 3, minutes: 60, levels: { borst: 'meer', armen: 'onderhouden' } });
    expect(q.groups.armen).toBe(2);
    expect(q.lowered).not.toContain('armen');
  });
});

describe('weigeren', () => {
  it('the engine refuses a fourth group on Meer', () => {
    const p = plan({ days: 5, minutes: 75, places: 3, levels: { rug: 'meer', borst: 'meer', schouders: 'meer', armen: 'meer' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['armen', 'te_veel']]);
    expect(p.refused[0].text).toBe('Hoogstens drie groepen op Meer.');
    expect(p.used).toBe(3);
    expect(p.groups.armen).toBe(4);
  });
  it('R1: legs and glutes together on Meer cost one place', () => {
    const p = plan({ days: 3, minutes: 75, levels: { benen: 'meer', bil: 'meer' } });
    expect(p.used).toBe(1);
    expect(p.refused).toEqual([]);
    expect(p.levels.bil).toBe('meer');
  });
  it('R3: legs on Meer in a phase in which that is not allowed', () => {
    const p = plan({ days: 4, minutes: 60, phaseId: PHASE_MOUNTAIN, levels: { benen: 'meer', rug: 'meer' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['benen', 'fase']]);
    expect(p.refused[0].text).toBe('Benen op Meer past niet in deze fase van je doel.');
    expect(p.groups.rug).toBe(15);
  });
  it('R4: two leg-heavy running days refuse legs and glutes on Meer; three put the legs at most 6', () => {
    const two = plan({ days: 4, minutes: 60, legHeavyDays: 2, levels: { benen: 'meer', bil: 'meer' } });
    expect(two.refused.map((r) => [r.group, r.reason])).toEqual([['benen', 'lopen'], ['bil', 'lopen']]);
    // The rule that spares the legs with a lot of running can be turned off.
    expect(plan({ days: 4, minutes: 60, legHeavyDays: 2, spareLegs: false, levels: { benen: 'meer' } }).refused).toEqual([]);
    const three = plan({ days: 4, minutes: 60, legHeavyDays: 3 });
    expect(three.groups.benen).toBe(6);
    expect(three.targets.quadriceps).toBe(6);
    expect(three.targets.glutes).toBe(6);
  });
  it('Meer that yields nothing on one leg day is refused, with the reason, and costs no place', () => {
    // Upper, lower, upper: one leg day, so at most 10 sets per muscle. Legs on Normaal are already 10, so Meer gives
    // nothing.
    const kinds = ['boven', 'onder', 'boven'] as const;
    const base = { days: 3, minutes: 75, legHeavyDays: 2, spareLegs: false, dayKinds: kinds } as const;
    const p = plan({ ...base, levels: { benen: 'meer', rug: 'meer' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['benen', 'een_dag']]);
    expect(p.refused[0].text).toBe('Benen op Meer past niet op één beendag. Meer vraagt een tweede beenmoment.');
    expect(p.levels.benen).toBe('normaal');
    expect(p.groups.benen).toBe(10);
    expect(p.groups.rug).toBe(15);
    // The place of the legs is not spent: back and chest can still go to Meer.
    expect(plan({ ...base, levels: { benen: 'meer', rug: 'meer', borst: 'meer' } }).used).toBe(2);
    // With a second day for the legs it does not hold.
    expect(plan({ days: 4, minutes: 60, dayKinds: ['onder', 'boven', 'onder', 'boven'], levels: { benen: 'meer' } }).refused).toEqual([]);
    // For "Maximale kracht" (Normaal 8, Meer 10) Meer still gives 2 sets on one leg day, and that is allowed.
    expect(plan({ aim: 'kracht', days: 3, minutes: 75, dayKinds: kinds, levels: { benen: 'meer' } }).refused).toEqual([]);
    // Without the kinds of day focusPlan counts with the week and nothing changes.
    expect(plan({ ...base, dayKinds: undefined, levels: { benen: 'meer' } }).refused).toEqual([]);
  });
  it('R6: calf on Onderhouden is not possible; glutes on Meer for the mountain neither, chest does hold', () => {
    const p = plan({ days: 3, minutes: 60, levels: { kuit: 'onderhouden' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['kuit', 'geen_onderhouden']]);
    expect(p.levels.kuit).toBe('normaal');
    const b = plan({ aim: 'lopen_bergen', days: 4, minutes: 60, levels: { bil: 'meer' } });
    expect(b.refused.map((r) => [r.group, r.reason])).toEqual([['bil', 'geen_meer']]);
    // More chest while the goal stays the mountain: 9 instead of 6, for one place; the legs keep what they had.
    const normal = plan({ aim: 'lopen_bergen', days: 4, minutes: 75 });
    const chest = plan({ aim: 'lopen_bergen', days: 4, minutes: 75, levels: { borst: 'meer' } });
    expect(chest).toMatchObject({ refused: [], used: 1 });
    expect([normal.targets.chest, chest.targets.chest]).toEqual([6, 9]);
    expect(chest.targets.quadriceps).toBe(normal.targets.quadriceps);
  });
  it('more on Meer than there are places: the last in the order drops out', () => {
    const p = plan({ days: 3, minutes: 60, levels: { borst: 'meer', kuit: 'meer' } });
    expect(p.refused.map((r) => [r.group, r.reason])).toEqual([['kuit', 'geen_plek']]);
    expect(p.refused[0].text).toBe('Geen plek meer: 1 plek bij 3 trainingen van 60 minuten.');
  });
  it('R10: fewer trainings with three groups on Meer: the outcome says which no longer fits', () => {
    const levels = { rug: 'meer', borst: 'meer', armen: 'meer' } as const;
    expect(plan({ days: 4, minutes: 60, levels }).refused).toEqual([]);
    const p = plan({ days: 3, minutes: 60, levels });
    expect(p.refused.map((r) => r.group)).toEqual(['borst', 'armen']);
    expect(p.used).toBe(1);
  });
});

describe('from group to muscle', () => {
  it('R2: back on Meer and shoulders on Onderhouden: rear shoulders get the highest', () => {
    const p = plan({ days: 4, minutes: 60, levels: { rug: 'meer', schouders: 'onderhouden' } });
    expect(p.targets.rear_delts).toBe(15);
    expect(p.targets.side_delts).toBe(4);
  });
  it('the arms get half of the sets of rowing and pressing added', () => {
    const p = plan({ days: 4, minutes: 60 });
    expect(p.targets.biceps).toBe(4 + 10 / 2);
    expect(p.targets.triceps).toBe(4 + 10 / 2);
    expect(p.targets.glutes).toBe(10);
    expect(p.targets.calves).toBe(4);
    expect(p.targets.core).toBe(0);
  });
  it('R5: Onderhouden for shoulders, arms and glutes, and the small groups on the floor: at least 4 with the half sets added', () => {
    const low = plan({ days: 2, minutes: 45, levels: { schouders: 'onderhouden', armen: 'onderhouden', bil: 'onderhouden' } });
    for (const m of ['side_delts', 'rear_delts', 'biceps', 'triceps', 'glutes'] as const) expect(low.targets[m], m).toBeGreaterThanOrEqual(4);
    const floor = plan({ days: 2, minutes: 75, levels: { rug: 'meer' } });
    for (const m of ['side_delts', 'rear_delts', 'biceps', 'triceps', 'glutes'] as const) expect(floor.targets[m], m).toBeGreaterThanOrEqual(4);
  });
  it('R5 does not apply to the calf: on the floor it stays 3 and example 1 from 3.7 stays 47 of 48', () => {
    // No big exercise adds anything to the calves; raising them would put example 1 at 48 of 48.
    const floor = plan({ days: 2, minutes: 75, levels: { rug: 'meer' } });
    expect(floor.groups.kuit).toBe(3);
    expect(floor.targets.calves).toBe(3);
    const first = plan({ days: 3, minutes: 60, levels: { borst: 'meer' } });
    expect(first.groups.kuit).toBe(3);
    expect(first.total).toBe(47);
  });
  it('Sterk voor de berg, back on Meer 15 for lats and upper back, shoulders on Meer 9', () => {
    const p = plan({ aim: 'lopen_bergen', days: 4, minutes: 75, levels: { rug: 'meer', schouders: 'meer' } });
    expect(p.targets.lats).toBe(15);
    expect(p.targets.upper_back).toBe(15);
    expect(p.targets.side_delts).toBe(9);
    // The upper limit for the mountain: rear delts 9.
    expect(p.targets.rear_delts).toBe(9);
    expect(p.targets.core).toBe(2);
    expect(p.targets.tibialis).toBe(2);
  });
  it('maxima per goal apply here too', () => {
    const p = plan({ aim: 'kracht', days: 5, minutes: 75, levels: { rug: 'meer', armen: 'meer' } });
    for (const m of ['lats', 'biceps', 'triceps'] as const) expect(p.targets[m], m).toBeLessThanOrEqual(10);
  });
  it('everything on Normaal for the mountain is close to the fixed mountain values', () => {
    const p = plan({ aim: 'lopen_bergen', days: 4, minutes: 60 });
    const fixed = slimTargets('lopen_bergen');
    for (const m of ['quadriceps', 'hamstrings', 'glutes', 'calves', 'chest', 'lats', 'upper_back', 'side_delts', 'core', 'tibialis'] as const) expect(p.targets[m], m).toBe(fixed[m]);
  });
  it('fitness: Normaal 6 and Meer 9 for the large groups', () => {
    const p = plan({ aim: 'fitheid', days: 3, minutes: 60, levels: { rug: 'meer' } });
    expect(p.groups.rug).toBe(9);
    expect(p.groups.borst).toBe(6);
  });
});

describe('an own goal from Week per spier goes before the level', () => {
  const row = (date: string, muscle: BudgetChange['muscle'], to: number, reason = 'zelf ingesteld'): BudgetChange => ({ date, muscle, from: 10, to, reason });
  it('the last line per muscle from the start of the block counts; back to the level does not count', () => {
    const rows = [row('2026-11-01', 'chest', 18), row('2026-12-02', 'chest', 12), row('2026-12-03', 'biceps', 8), row('2026-12-04', 'biceps', 8, 'terug naar het niveau')];
    expect(ownTargets(rows, '2026-12-01')).toEqual({ chest: 12 });
    const p = plan({ days: 4, minutes: 60, own: ownTargets(rows, '2026-12-01') });
    expect(p.targets.chest).toBe(12);
    expect(p.groups.borst).toBe(10);
  });
  it('R9: budgetChanges stays in order and unchanged', () => {
    const rows = [row('2026-12-02', 'chest', 12), row('2026-12-03', 'chest', 14)];
    const copy = JSON.parse(JSON.stringify(rows));
    ownTargets(rows, '2026-12-01');
    expect(rows).toEqual(copy);
  });
});

describe('the verdict in words', () => {
  const cases: [number, string][] = [[3, 'te weinig'], [4, 'vasthouden'], [5, 'vasthouden'], [6, 'genoeg om vooruit te gaan'], [9, 'genoeg om vooruit te gaan'], [10, 'genoeg om te groeien'], [12, 'genoeg om te groeien'], [13, 'ruim'], [20, 'ruim']];
  for (const [sets, text] of cases) it(`${sets}: ${text}`, () => expect(focusVerdict(sets).text).toBe(text));
  it('only too little is let op', () => {
    expect(focusVerdict(3).warn).toBe(true);
    expect(focusVerdict(4).warn).toBe(false);
  });
});

describe('deterministisch', () => {
  it('same input, same outcome', () => {
    const input: FocusPlanInput = { aim: 'hypertrofie', days: 3, minutes: 60, levels: { borst: 'meer' } };
    expect(focusPlan(input)).toEqual(focusPlan(input));
    expect(sum(focusPlan(input).groups)).toBe(focusPlan(input).total);
  });
});

// focusPlan never promises more sets per week than the days of the region times the ceiling of 10 per muscle per
// training can carry. Otherwise the plan promises sets the week does not plan, and spends a place on them.
describe('focusPlan never promises more than the ceiling per training allows', () => {
  const AIMS = ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const;
  const LEVELS: FocusPlanInput['levels'][] = [{}, { benen: 'meer' }, { rug: 'meer', benen: 'meer' }, { rug: 'meer', borst: 'meer', bil: 'meer' }, { benen: 'meer', bil: 'meer', kuit: 'meer' }];
  it('no group above the days of the region times 10 sets per week', () => {
    let checked = 0;
    for (const aim of AIMS) for (const days of [2, 3, 4, 5]) for (const minutes of [30, 60, 90]) for (const levels of LEVELS) for (const legHeavyDays of [0, 2, 3]) for (const spareLegs of [true, false]) {
      const full: FocusPlanInput = { aim, days, minutes, levels, legHeavyDays, spareLegs };
      const kinds = focusDayKinds(full);
      const p = focusPlan({ ...full, dayKinds: kinds });
      const region = regionDays(kinds);
      const rooms = { benen: region.lower, bil: region.lower, rug: region.upper, borst: region.upper, schouders: region.upper, armen: region.upper } as const;
      for (const [g, n] of Object.entries(rooms) as [keyof typeof rooms, number][]) {
        if (n > 0 && p.groups[g] !== undefined) expect(p.groups[g], `${aim} ${days}d ${minutes}m ${g} ${JSON.stringify(levels)} ${kinds.join(',')}`).toBeLessThanOrEqual(n * 10);
      }
      checked++;
      // Meer gives at least one set more than Normaal, or is refused.
      const normal = focusPlan({ ...full, levels: {}, dayKinds: kinds });
      for (const g of FOCUS_LEVEL_GROUPS) {
        if (p.levels[g] === 'meer' && p.groups[g] !== undefined && normal.groups[g] !== undefined) expect(p.groups[g], `Meer ${aim} ${days}d ${minutes}m ${g} ${JSON.stringify(levels)} ${kinds.join(',')}`).toBeGreaterThan(normal.groups[g]!);
      }
    }
    expect(checked).toBe(AIMS.length * 4 * 3 * LEVELS.length * 3 * 2);
  });
});
