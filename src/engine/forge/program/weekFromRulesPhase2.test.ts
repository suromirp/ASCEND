import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../../../data/exercises';
import type { MuscleGroup } from '../../../models/exercise';
import { parseReps } from '../session/forgeWorkout/workoutRow';
import { asBlockLayout, layoutOfKinds } from './blockLayout';
import { FOCUS_ORDER } from './focusAdvice';
import type { FocusLevelGroup } from './strengthSettings/focusLevels';
import { CORE_MIN_SETS_STRENGTH, dayKindsFor, layoutKinds, layoutsFor, repsKindOf, weekFromRules, type WeekRulesInput } from './weekFromRules';

const BY_ID = new Map(EXERCISES.map((e) => [e.id, e]));
const BY_NAME = new Map(EXERCISES.map((e) => [e.name, e]));
const nameOf = (id: string) => BY_ID.get(id)!.name;
const slotsOf = (input: WeekRulesInput) => weekFromRules(input).days.flatMap((d) => d.slots);

// The own muscles of every group. The glutes are shared with the legs, so their target is the higher of the two
// (focusPlan.ts). The rear delts count for both back and shoulders and are no measure of their own here.
const OWN: Record<FocusLevelGroup, readonly MuscleGroup[]> = {
  rug: ['lats', 'upper_back'], borst: ['chest'], schouders: ['side_delts'], armen: ['biceps', 'triceps'],
  benen: ['quadriceps', 'hamstrings'], bil: ['glutes'], kuit: ['calves'], romp: ['core'],
};

const EXAMPLES: Record<string, WeekRulesInput> = {
  'voorbeeld 1': { days: 3, minutes: 60, aim: 'hypertrofie', levels: { borst: 'meer' } },
  'voorbeeld 2': { days: 4, minutes: 60, aim: 'hypertrofie', levels: { rug: 'meer', borst: 'meer', armen: 'meer' } },
  'voorbeeld 3': { days: 5, minutes: 60, aim: 'hypertrofie', levels: { borst: 'meer', rug: 'meer', benen: 'meer' } },
  'voorbeeld 4': { days: 4, minutes: 60, aim: 'lopen_bergen', levels: { rug: 'meer' }, runs: [{ weekday: 1, kind: 'interval' }, { weekday: 5, kind: 'tocht' }] },
};

// The examples were made for about 20 sets in an hour, and there the week stays within 2 sets of the plan. With the
// advice (16 per hour) that plan does not fit completely any more; setsPerTraining.test.ts covers that.
const at20 = (k: string): WeekRulesInput => ({ ...EXAMPLES[k], setsPerSession: 20 });

// Per muscle what the week really plans (with the half sets of helpers) minus what the plan asks. Only differences
// above 2, rounded to half a set.
function beyondTwo(input: WeekRulesInput): string[] {
  const w = weekFromRules(input);
  const out: string[] = [];
  for (const g of Object.keys(w.plan!.groups) as FocusLevelGroup[]) {
    for (const m of OWN[g]) {
      const diff = Math.round((w.week[m] - w.targets[m]) * 2) / 2;
      if (Math.abs(diff) > 2) out.push(`${m} ${diff > 0 ? '+' : ''}${diff}`);
    }
  }
  return out;
}

describe('the planned sets against the four examples of 3.7', () => {
  it('the goal per muscle is the value of its group (the arms including the half sets of big exercises)', () => {
    for (const input of Object.values(EXAMPLES)) {
      const w = weekFromRules(input);
      const g = w.plan!.groups;
      for (const group of Object.keys(g) as FocusLevelGroup[]) {
        if (group === 'armen' || group === 'bil') continue;
        for (const m of OWN[group]) expect(w.targets[m], `${group} ${m}`).toBe(g[group]);
      }
      expect(w.targets.glutes).toBe(Math.max(g.benen ?? 0, g.bil ?? 0));
      for (const m of OWN.armen) expect(w.targets[m]).toBeGreaterThanOrEqual(g.armen!);
    }
  });

  it('example 3.7 in numbers: what the plan asks', () => {
    expect(weekFromRules(EXAMPLES['voorbeeld 1']).plan!.groups).toEqual({ rug: 9, borst: 15, schouders: 5, armen: 3, benen: 9, bil: 3, kuit: 3 });
    expect(weekFromRules(EXAMPLES['voorbeeld 2']).plan!.groups).toEqual({ rug: 15, borst: 15, schouders: 6, armen: 6, benen: 10, bil: 4, kuit: 4 });
    expect(weekFromRules(EXAMPLES['voorbeeld 3']).plan!.groups).toEqual({ rug: 15, borst: 15, schouders: 6, armen: 4, benen: 15, bil: 4, kuit: 4 });
    expect(weekFromRules(EXAMPLES['voorbeeld 4']).plan!.groups).toEqual({ rug: 15, borst: 6, schouders: 6, armen: 4, benen: 8, bil: 4, kuit: 6, romp: 2 });
  });

  it('examples 2 and 4 stay within 2 per muscle', () => {
    expect(beyondTwo(at20('voorbeeld 2'))).toEqual([]);
    expect(beyondTwo(at20('voorbeeld 4'))).toEqual([]);
  });

  // In examples 1 and 3 the glutes get more than their target, because the leg press and the Bulgarian split squat
  // have them as a main muscle; that is work the legs do anyway.
  it('the deviations above 2 are exactly these (if one changes, assess again)', () => {
    expect(beyondTwo(at20('voorbeeld 1'))).toEqual(['glutes +3.5']);
    expect(beyondTwo(at20('voorbeeld 3'))).toEqual(['glutes +5']);
    expect(beyondTwo(at20('voorbeeld 2'))).toEqual([]);
  });

  it('example 2: upper, lower, upper, without legs; back, chest and arms reach their goal', () => {
    const two = weekFromRules(at20('voorbeeld 2'));
    expect(two.days.map((d) => d.kind).sort()).toEqual(['boven', 'boven', 'onder', 'zonder_benen']);
    for (const m of ['lats', 'upper_back', 'chest', 'biceps', 'triceps', 'side_delts'] as const) expect(two.short, m).not.toContain(m);
    // Hamstrings at 9.3 of 10 are no real shortfall: no message, but they are in `short`.
    expect(two.notes.filter((n) => n.includes('meer past niet'))).toEqual([]);
    expect(two.short).toContain('hamstrings');
    expect(two.low).not.toContain('hamstrings');
    for (const d of two.days) expect(d.minutes).toBeLessThanOrEqual(60);
  });

  it('example 2 with upper and lower chosen: arms on Meer drops out in the plan, not only in the week', () => {
    const two = weekFromRules({ ...EXAMPLES['voorbeeld 2'], layout: 'upper_lower' });
    expect(two.days.map((d) => d.kind).sort()).toEqual(['boven', 'boven', 'onder', 'onder']);
    expect(two.plan!.groups).toEqual({ rug: 12, borst: 12, schouders: 4, armen: 3, benen: 10, bil: 4, kuit: 4 });
    expect(two.plan!.refused.map((r) => [r.group, r.reason])).toEqual([['armen', 'past_niet']]);
    // Two upper body days of 20 sets do not carry back, chest and arms at 12 completely, and that shortfall is in
    // `short`.
    const tight = weekFromRules({ ...at20('voorbeeld 2'), layout: 'upper_lower' });
    for (const x of beyondTwo({ ...at20('voorbeeld 2'), layout: 'upper_lower' }).filter((y) => y.includes('-'))) expect(tight.short, x).toContain(x.split(' ')[0]);
  });

  it('never a shortfall of more than 2 in the four examples', () => {
    for (const k of ['voorbeeld 1', 'voorbeeld 2', 'voorbeeld 3', 'voorbeeld 4']) expect(beyondTwo(at20(k)).filter((x) => x.includes('-')), k).toEqual([]);
  });

  it('levels make the focus redundant: with levels `focus` does not count', () => {
    const a = weekFromRules({ ...EXAMPLES['voorbeeld 1'], focus: 'benen' });
    const b = weekFromRules(EXAMPLES['voorbeeld 1']);
    expect(a.days).toEqual(b.days);
  });
});

describe('reps from your goal in slot.reps', () => {
  it('Maximale kracht: the core of each day 3 to 6, the other big exercises 5 to 8', () => {
    const w = weekFromRules({ days: 3, minutes: 60, aim: 'kracht', repsFollowAim: true });
    for (const d of w.days) {
      const core = d.slots.find((s) => s.priority === 'core')!;
      expect(core.reps).toBe('3-6');
      for (const s of d.slots.filter((x) => x !== core && repsKindOf(BY_NAME.get(x.exerciseName)!) === 'groot')) expect(s.reps).toBe('5-8');
    }
  });

  // The core first gets at least 3 sets.
  it('Maximale kracht with levels: the core of each day has at least 3 sets, also at 45 minutes', () => {
    for (const levels of [{}, { rug: 'meer' as const }, { benen: 'meer' as const, borst: 'meer' as const }]) {
      for (const days of [2, 3, 4, 5]) {
        for (const minutes of [45, 60, 75]) {
          const w = weekFromRules({ days, minutes, aim: 'kracht', repsFollowAim: true, levels });
          for (const d of w.days) {
            expect(d.slots.find((s) => s.priority === 'core')!.sets, `${JSON.stringify(levels)} ${days}x${minutes}`).toBeGreaterThanOrEqual(CORE_MIN_SETS_STRENGTH);
            expect(d.minutes).toBeLessThanOrEqual(minutes);
            for (const s of d.slots) expect(s.sets).toBeLessThanOrEqual(5);
          }
        }
      }
    }
  });

  it('the core first: at 2 times 45 the last small exercise drops before the third set of the core', () => {
    const w = weekFromRules({ days: 2, minutes: 45, aim: 'kracht', repsFollowAim: true, levels: {} });
    const heavy = w.days.find((d) => d.kind === 'heel_zwaar')!;
    expect(heavy.slots[0]).toMatchObject({ priority: 'core', sets: 3 });
    expect(heavy.slots.map((s) => s.exerciseName)).not.toContain(nameOf('overhead-triceps-extension'));
  });

  it('without levels (the week of phase 1) the core does not change', () => {
    const w = weekFromRules({ days: 2, minutes: 45, aim: 'kracht', repsFollowAim: true });
    expect(w.days.some((d) => d.slots.find((s) => s.priority === 'core')!.sets < CORE_MIN_SETS_STRENGTH)).toBe(true);
  });

  it('Hypertrofie: big exercises 6 to 10, small 10 to 15, calf 12 to 15', () => {
    const slots = slotsOf({ days: 4, minutes: 60, aim: 'hypertrofie', repsFollowAim: true });
    for (const s of slots) {
      const kind = repsKindOf(BY_NAME.get(s.exerciseName)!);
      expect(s.reps, s.exerciseName).toBe({ groot: '6-10', klein: '10-15', kuit: '12-15', scheen: '12-15', romp: '10-15', houding: '45s' }[kind]);
    }
  });

  it('Sterk voor de berg: calf 12 to 20', () => {
    const slots = slotsOf({ days: 3, minutes: 60, aim: 'lopen_bergen', repsFollowAim: true });
    expect(slots.find((s) => s.exerciseName === nameOf('standing-calf-raise'))?.reps).toBe('12-20');
  });

  it('Algemene fitheid: everything 8 to 12 and at most 3 sets per exercise', () => {
    for (const days of [2, 3, 4, 5]) {
      for (const s of slotsOf({ days, minutes: 75, aim: 'fitheid', repsFollowAim: true })) {
        expect(s.sets).toBeLessThanOrEqual(3);
        expect(s.reps).toBe('8-12');
      }
    }
  });

  it('with the setting off (or absent): the three texts of now, only the sets and exercises equal', () => {
    const on = weekFromRules({ days: 4, minutes: 60, aim: 'kracht', repsFollowAim: true });
    const off = weekFromRules({ days: 4, minutes: 60, aim: 'kracht', repsFollowAim: false });
    const none = weekFromRules({ days: 4, minutes: 60, aim: 'kracht' });
    expect(off.days).toEqual(none.days);
    expect(on.days.map((d) => d.slots.map((s) => [s.exerciseName, s.sets]))).toEqual(off.days.map((d) => d.slots.map((s) => [s.exerciseName, s.sets])));
    for (const s of off.days.flatMap((d) => d.slots)) expect(['6-10', '10-12', '12-15', '45s']).toContain(s.reps);
  });

  it('every slot has a text that Forge can read', () => {
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      for (const s of slotsOf({ days: 4, minutes: 75, aim, repsFollowAim: true })) expect(parseReps(s.reps), `${aim} ${s.reps}`).toBeDefined();
    }
  });
});

describe('a hold for the trunk is written as "45s"', () => {
  it('without cable and pull-up bar the trunk becomes the plank, on time', () => {
    const noCable = (id: string) => !['pallof-press', 'cable-crunch', 'hanging-leg-raise'].includes(id);
    for (const repsFollowAim of [true, false]) {
      const slots = slotsOf({ days: 3, minutes: 60, aim: 'lopen_bergen', allowed: (e) => noCable(e.id), repsFollowAim });
      const plank = slots.filter((s) => s.exerciseName === nameOf('plank'));
      expect(plank.length).toBeGreaterThan(0);
      for (const s of plank) {
        expect(s.reps).toBe('45s');
        expect(parseReps(s.reps)?.timedSec).toBe(45);
      }
    }
  });
});

describe('the layout of the week (2.3 and 5.3)', () => {
  it('which layouts fit which count', () => {
    expect(layoutsFor(2)).toEqual(['auto', 'full_body']);
    expect(layoutsFor(3)).toEqual(['auto', 'full_body', 'upper_lower_upper', 'push_pull_lower']);
    expect(layoutsFor(4)).toEqual(['auto', 'upper_lower']);
    expect(layoutsFor(5)).toEqual(['auto', 'upper_lower', 'push_pull_lower']);
  });

  it('a fixed layout at 3 days, and one that does not fit calculates as Automatisch', () => {
    expect(layoutKinds('full_body', 3, 2, 'lopen_bergen')).toEqual(['heel_zwaar', 'heel_zwaar', 'heel_zwaar']);
    expect(layoutKinds('upper_lower_upper', 3, 0, 'hypertrofie')).toEqual(['boven', 'onder', 'boven']);
    expect(layoutKinds('upper_lower_upper', 4, 0, 'hypertrofie')).toEqual(dayKindsFor(4, 0, 'hypertrofie'));
    expect(layoutKinds('auto', 3, 0, 'hypertrofie')).toEqual(dayKindsFor(3, 0, 'hypertrofie'));
    expect(layoutKinds(undefined, 5, 1, 'kracht')).toEqual(dayKindsFor(5, 1, 'kracht'));
  });

  it('push, pull, lower: the leg day stands between push and pull, and a second one is light next to heavy running', () => {
    expect(layoutKinds('push_pull_lower', 3, 0, 'hypertrofie')).toEqual(['duwen', 'onder', 'trekken']);
    expect(layoutKinds('push_pull_lower', 5, 0, 'hypertrofie')).toEqual(['boven', 'onder', 'duwen', 'onder', 'trekken']);
    expect(layoutKinds('push_pull_lower', 5, 1, 'hypertrofie')).toEqual(['boven', 'onder', 'duwen', 'onder_licht', 'trekken']);
    expect(layoutKinds('push_pull_lower', 4, 0, 'hypertrofie')).toEqual(dayKindsFor(4, 0, 'hypertrofie'));
    for (const days of [3, 5]) expect(layoutOfKinds(layoutKinds('push_pull_lower', days, 1, 'kracht'))).toBe('push_pull_lower');
  });

  // Curls and triceps share a movement pattern, so the muscles decide.
  it('a push day has no pulling exercise and a pull day no pressing one, and none is empty', () => {
    const PULL: readonly MuscleGroup[] = ['lats', 'upper_back', 'rear_delts', 'biceps', 'forearms'];
    const PUSH: readonly MuscleGroup[] = ['chest', 'front_delts', 'side_delts', 'triceps'];
    for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) {
      for (const days of [3, 5]) {
        for (const minutes of [30, 60, 90]) {
          const w = weekFromRules({ days, minutes, aim, layout: 'push_pull_lower', levels: {} });
          for (const d of w.days) {
            const at = `${aim} ${days}x${minutes} ${d.kind}`;
            expect(d.slots.length, at).toBeGreaterThan(0);
            const wrong = d.kind === 'duwen' ? PULL : d.kind === 'trekken' ? PUSH : [];
            for (const s of d.slots) expect(BY_NAME.get(s.exerciseName)!.primary.filter((m) => wrong.includes(m)), `${at} ${s.exerciseName}`).toEqual([]);
          }
        }
      }
    }
  });

  // Old blocks carry push_pull_legs as free text from another app; they keep the week they had.
  it('the free text push_pull_legs of an old block still is no layout', () => {
    expect(asBlockLayout('push_pull_legs')).toBeUndefined();
    expect(asBlockLayout('push_pull_lower')).toBe('push_pull_lower');
  });

  it('Automatisch equals no layout', () => {
    for (const days of [2, 3, 4, 5]) expect(weekFromRules({ days, minutes: 60, aim: 'hypertrofie', layout: 'auto' })).toEqual(weekFromRules({ days, minutes: 60, aim: 'hypertrofie' }));
  });

  it('Algemene fitheid always picks full body at 3 trainings, also with heavy running days', () => {
    expect(dayKindsFor(3, 2, 'fitheid')).toEqual(['heel_zwaar', 'heel_zwaar', 'heel_zwaar']);
    expect(dayKindsFor(3, 2, 'hypertrofie')).toEqual(['boven', 'onder', 'boven']);
  });
});

describe('randgevallen', () => {
  it('full body at 3 days next to three heavy running days: one day becomes light and the example says so', () => {
    const w = weekFromRules({ days: 3, minutes: 60, aim: 'hypertrofie', layout: 'full_body', runs: [{ weekday: 0, kind: 'interval' }, { weekday: 2, kind: 'heuvel' }, { weekday: 4, kind: 'tocht' }] });
    expect(w.days.some((d) => d.kind === 'heel_licht')).toBe(true);
    expect(w.notes).toContain('Geen plek voor nog een zware beendag in deze week: die dag wordt licht.');
    for (const d of w.days) expect(d.slots.length).toBeGreaterThan(0);
  });

  it('equipment rules out the preferred exercise: the next from the list, and no empty training', () => {
    const out = new Set(['leg-press', 'machine-chest-press', 'lat-pulldown']);
    const w = weekFromRules({ days: 4, minutes: 60, aim: 'hypertrofie', levels: {}, allowed: (e) => !out.has(e.id) });
    const names = w.days.flatMap((d) => d.slots.map((s) => s.exerciseName));
    for (const id of out) expect(names).not.toContain(nameOf(id));
    expect(names).toContain(nameOf('dumbbell-bench-press'));
    expect(names).toContain(nameOf('hack-squat'));
    expect(names).toContain(nameOf('seated-cable-row'));
    for (const d of w.days) expect(d.slots.length).toBeGreaterThan(0);
  });

  it('what does not fit in 2 times 45 minutes is in short and the overview says "meer past niet"', () => {
    const w = weekFromRules({ days: 2, minutes: 45, aim: 'lopen_bergen', levels: {} });
    expect(w.short.length).toBeGreaterThan(0);
    expect(w.short).toContain('quadriceps');
    const note = w.notes.find((n) => n.startsWith('Je bovenbeen komt op'));
    expect(note).toMatch(/meer past niet in deze week\.$/);
    expect(w.lines.find((l) => l.muscle === 'quadriceps')!.done).toBeLessThan(w.lines.find((l) => l.muscle === 'quadriceps')!.target);
  });

  it('the focus in a heavy running week: legs on Meer are off in the mountain phase, the rest stays', () => {
    const w = weekFromRules({ days: 4, minutes: 60, aim: 'lopen_bergen', phaseId: 'phase_3', levels: { benen: 'meer', rug: 'meer' } });
    expect(w.plan!.levels.benen).not.toBe('meer');
    expect(w.plan!.levels.rug).toBe('meer');
  });

  it('every group on Meer gives a valid week without an empty training', () => {
    for (const g of FOCUS_ORDER) {
      for (const days of [2, 3, 4, 5]) {
        const w = weekFromRules({ days, minutes: 60, aim: 'hypertrofie', levels: { [g]: 'meer' }, repsFollowAim: true });
        expect(w.days.length).toBe(days);
        for (const d of w.days) {
          expect(d.slots.length, `${g} ${days}`).toBeGreaterThan(0);
          expect(d.minutes).toBeLessThanOrEqual(60);
        }
      }
    }
  });
});
