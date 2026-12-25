import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../../../data/exercises';
import { MUSCLE_GROUPS } from '../../../models/exercise';
import { FOCUS_GROUPS } from './focusAdvice';
import { sessionValue } from '../muscles/muscleBudget';
import { weightOf } from '../muscles/muscleVolume';
import { RULE_EXERCISE_IDS, WEEK_RULES_EVIDENCE, breaksHardRule, dayKindsFor, legHeavyRunDays, placeDays, weekFromRules, type RunDay, type WeekRulesInput } from './weekFromRules';

const AIMS = ['hypertrofie', 'kracht', 'lopen_bergen'] as const;
const heavy = (k: string) => k === 'heel_zwaar' || k === 'onder';
const leggy = (r: RunDay) => r.kind !== 'rustig';

// Running weeks: none, one long run, the mountain week of a runner, four days heavy for the legs, every day.
const RUN_WEEKS: RunDay[][] = [
  [],
  [{ weekday: 6, kind: 'lang' }],
  [{ weekday: 1, kind: 'interval' }, { weekday: 3, kind: 'rustig' }, { weekday: 5, kind: 'lang' }],
  [{ weekday: 0, kind: 'heuvel' }, { weekday: 2, kind: 'interval' }, { weekday: 5, kind: 'tocht' }, { weekday: 6, kind: 'afdalen' }],
  [{ weekday: 1, kind: 'lang' }, { weekday: 4, kind: 'tocht' }, { weekday: 6, kind: 'interval' }],
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, kind: 'lang' as const })),
];
const ALL: WeekRulesInput[] = [];
for (const days of [2, 3, 4, 5]) for (const minutes of [30, 45, 60, 75]) for (const aim of AIMS) for (const runs of RUN_WEEKS) ALL.push({ days, minutes, aim, runs });

describe('the layout per number of days (paragraph 6)', () => {
  it('2 days: A heavy legs, B light legs; with R of 3 or more B without heavy legs', () => {
    expect(dayKindsFor(2, 0, 'hypertrofie')).toEqual(['heel_zwaar', 'heel_licht']);
    expect(dayKindsFor(2, 3, 'hypertrofie')).toEqual(['heel_zwaar', 'heel_zonder_benen']);
  });
  it('3 days: upper, lower, upper with R of 2 or more; full body with little running and a strength or mass goal', () => {
    expect(dayKindsFor(3, 2, 'hypertrofie')).toEqual(['boven', 'onder', 'boven']);
    expect(dayKindsFor(3, 1, 'kracht')).toEqual(['heel_zwaar', 'heel_zwaar', 'heel_zwaar']);
    expect(dayKindsFor(3, 0, 'lopen_bergen')).toEqual(['boven', 'onder', 'boven']);
  });
  it('4 days: upper and lower twice, lower B light with R of 1 or more; 5 or more: plus a day without legs', () => {
    expect(dayKindsFor(4, 0, 'hypertrofie')).toEqual(['boven', 'onder', 'boven', 'onder']);
    expect(dayKindsFor(4, 1, 'hypertrofie')).toEqual(['boven', 'onder', 'boven', 'onder_licht']);
    expect(dayKindsFor(5, 0, 'hypertrofie')).toEqual(['boven', 'onder', 'boven', 'onder', 'zonder_benen']);
    expect(dayKindsFor(7, 2, 'hypertrofie')).toEqual(['boven', 'onder', 'boven', 'onder_licht', 'zonder_benen']);
  });
  it('R counts different days with a leg-heavy run or trek; an easy run does not count', () => {
    expect(legHeavyRunDays(RUN_WEEKS[2])).toBe(2);
    expect(legHeavyRunDays([{ weekday: 2, kind: 'lang' }, { weekday: 2, kind: 'tocht' }])).toBe(1);
  });
});

describe('hard rules, over all combinations', () => {
  it('never a heavy leg day on the day before a leg-heavy run or trek, and not on the same day', () => {
    for (const input of ALL) {
      const w = weekFromRules(input);
      for (const d of w.days.filter((x) => heavy(x.kind))) {
        for (const r of (input.runs ?? []).filter(leggy)) {
          expect(r.weekday, JSON.stringify(input)).not.toBe((d.weekday + 1) % 7);
          expect(r.weekday, JSON.stringify(input)).not.toBe(d.weekday);
        }
      }
    }
  });

  it('never more than 10 sets per muscle per session, never more than the time, 2 to 5 sets per exercise', () => {
    for (const input of ALL) {
      const w = weekFromRules(input);
      for (const d of w.days) {
        const v = sessionValue(d.slots);
        // The count knows the exercises, otherwise the ceiling tests nothing.
        if (d.slots.length > 0) expect(MUSCLE_GROUPS.reduce((n, m) => n + v[m], 0)).toBeGreaterThan(0);
        for (const m of MUSCLE_GROUPS) expect(v[m], `${JSON.stringify(input)} ${d.weekday} ${m}`).toBeLessThanOrEqual(10 + 1e-9);
        expect(d.minutes).toBeLessThanOrEqual(input.minutes);
        for (const s of d.slots) {
          expect(s.sets).toBeGreaterThanOrEqual(2);
          expect(s.sets).toBeLessThanOrEqual(5);
        }
      }
    }
  });

  it('also with focus on every group', () => {
    for (const focus of Object.keys(FOCUS_GROUPS) as (keyof typeof FOCUS_GROUPS)[]) {
      for (const input of [{ days: 2, minutes: 45, aim: 'hypertrofie' as const }, { days: 4, minutes: 60, aim: 'lopen_bergen' as const, runs: RUN_WEEKS[2] }]) {
        const w = weekFromRules({ ...input, focus });
        for (const d of w.days) for (const m of MUSCLE_GROUPS) expect(sessionValue(d.slots)[m]).toBeLessThanOrEqual(10 + 1e-9);
      }
    }
  });

  it('every exercise in the preference exists and counts as a full set for a muscle (the trunk: pallof press and plank half)', () => {
    const half = new Set(['pallof-press', 'plank']);
    for (const id of RULE_EXERCISE_IDS) {
      const e = EXERCISES.find((x) => x.id === id);
      expect(e, id).toBeDefined();
      if (half.has(id)) expect(weightOf(e!, 'core'), id).toBe(0.5);
      else expect(MUSCLE_GROUPS.some((m) => weightOf(e!, m) >= 1), id).toBe(true);
    }
  });
});

describe('deterministisch', () => {
  it('the same input gives the same week, even if the runs are in another order', () => {
    for (const input of ALL.slice(0, 60)) expect(weekFromRules(input)).toEqual(weekFromRules(input));
    const runs = RUN_WEEKS[3];
    expect(weekFromRules({ days: 4, minutes: 60, aim: 'hypertrofie', runs: [...runs].reverse() })).toEqual(weekFromRules({ days: 4, minutes: 60, aim: 'hypertrofie', runs }));
  });
  it('without running: strength days not back to back, the earliest days on a tie', () => {
    expect(weekFromRules({ days: 3, minutes: 60, aim: 'hypertrofie' }).days.map((d) => d.weekday)).toEqual([0, 2, 4]);
    expect(weekFromRules({ days: 2, minutes: 60, aim: 'hypertrofie' }).days.map((d) => d.kind)).toEqual(['heel_zwaar', 'heel_licht']);
  });
});

describe('plaatsen', () => {
  it('the hard rule is cyclic: Sunday is the day before Monday', () => {
    expect(breaksHardRule(6, 'onder', [{ weekday: 0, kind: 'interval' }])).toBe(true);
    expect(breaksHardRule(6, 'boven', [{ weekday: 0, kind: 'interval' }])).toBe(false);
    expect(breaksHardRule(6, 'onder', [{ weekday: 0, kind: 'rustig' }])).toBe(false);
  });
  it('fixed days stay fixed; if it does not fit, the heavy leg day becomes light with a note', () => {
    const fixed = weekFromRules({ days: 3, minutes: 60, aim: 'lopen_bergen', weekdays: [1, 3, 5], runs: [{ weekday: 6, kind: 'lang' }] });
    expect(fixed.days.map((d) => d.weekday)).toEqual([1, 3, 5]);
    expect(fixed.days.find((d) => d.weekday === 5)!.kind).not.toBe('onder');
    const everyDay = weekFromRules({ days: 4, minutes: 60, aim: 'hypertrofie', runs: RUN_WEEKS[5] });
    expect(everyDay.days.some((d) => heavy(d.kind))).toBe(false);
    expect(everyDay.notes).toContain('Geen plek voor nog een zware beendag in deze week: die dag wordt licht.');
  });
  it('placeDays gives nothing if no placement meets the hard rule', () => {
    expect(placeDays(['onder'], RUN_WEEKS[5])).toBeUndefined();
  });
});

describe('vullen', () => {
  it('per muscle done against goal as "7/10", the proof sentence and the goal from your strength training goal', () => {
    const w = weekFromRules({ days: 4, minutes: 60, aim: 'lopen_bergen', runs: RUN_WEEKS[2] });
    expect(w.evidence).toBe(WEEK_RULES_EVIDENCE);
    expect(WEEK_RULES_EVIDENCE).toBe('Bij gelijk volume werken alle indelingen even goed.');
    expect(w.targets.upper_back).toBe(6);
    const quads = w.lines.find((l) => l.muscle === 'quadriceps')!;
    expect(quads.text).toMatch(/^[\d,]+\/8$/);
    expect(quads.minimum).toBe(4);
  });
  it('three or more heavy running days put the legs on 6, with a note', () => {
    const w = weekFromRules({ days: 4, minutes: 60, aim: 'lopen_bergen', runs: RUN_WEEKS[4] });
    expect(w.r).toBe(3);
    expect([w.targets.quadriceps, w.targets.hamstrings, w.targets.glutes]).toEqual([6, 6, 6]);
    expect(w.notes).toContain('Drie of meer zware loopdagen: je benen staan deze week op onderhoud.');
  });
  it('only patterns of the day kind: no squat or hinge on an upper, light or legless day', () => {
    for (const input of ALL.slice(0, 200)) {
      for (const d of weekFromRules(input).days) {
        if (heavy(d.kind)) continue;
        for (const s of d.slots) {
          const e = EXERCISES.find((x) => x.name === s.exerciseName)!;
          expect(['squat', 'hinge', 'lunge_step']).not.toContain(e.pattern);
        }
      }
    }
  });
  it('the first compound exercise is the core; focus exercises are at the front', () => {
    const w = weekFromRules({ days: 3, minutes: 60, aim: 'hypertrofie', focus: 'schouders', runs: RUN_WEEKS[2] });
    for (const d of w.days) {
      expect(d.slots.filter((s) => s.priority === 'core').length).toBeLessThanOrEqual(1);
      const shoulder = d.slots.findIndex((s) => s.exerciseName === 'Standing Dumbbell Lateral Raise');
      if (shoulder >= 0) expect(shoulder).toBe(0);
    }
  });
  it('focus raises the focus muscle, limited to the maximum with running and mountains', () => {
    const w = weekFromRules({ days: 4, minutes: 75, aim: 'lopen_bergen', focus: 'armen' });
    expect(w.targets.biceps).toBe(6);
    expect(w.targets.triceps).toBe(6);
    const u = weekFromRules({ days: 4, minutes: 75, aim: 'hypertrofie', focus: 'kuit' });
    expect(u.targets.calves).toBe(15);
  });
});
