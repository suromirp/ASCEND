import { afterEach, describe, expect, it } from 'vitest';
import forgeScreenSource from '../../../components/forge/session/forgeWorkout/ForgeWorkout.tsx?raw';
import forgeContentSource from '../../../components/forge/session/forgeWorkout/useSessionContent.ts?raw';
import forgeShownSource from './forgeShown.ts?raw';
import type { ExercisePrescription, SessionLog, SessionTemplate } from '../../../models/training';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { learnedMinutesPerSet } from '../../history/durationLearning';
import { estimatedRest } from './forgeWorkout/workoutRest';
import { exerciseKey } from '../program/strengthHistory';
import { setCalmStart } from '../../today/calmStart';
import { capForTemplate, referenceMinutes, capLineFor, capRemovedFor, capRemovedLine, capSlots, prescribedSets, resolveTimeCap, servesMountainMuscle, timeCapLine } from './forgeTimeCap';

// Made-up trainings and no built-in template, so that a leg day only shows from its load.
const slot = (id: string, priority: ExercisePrescription['priority'], sets: number): ExercisePrescription => ({ id, exerciseName: id, sets, reps: '8-10', priority });

const upper: ExercisePrescription[] = [
  slot('Bankdrukken', 'core', 4),
  slot('Roeien', 'core', 4),
  slot('Schouderdrukken', 'accessory', 3),
  slot('Biceps curl', 'accessory', 3),
  slot('Triceps pushdown', 'optional', 3),
];

function template(id: string, lowerBodyLoad: 'heavy' | 'light', exercises = upper): SessionTemplate {
  return {
    id,
    name: id,
    type: 'strength',
    durationVariants: { full: 60 },
    exercises,
    baseStressProfile: { lowerBodyLoad, impact: 'none', eccentricLoad: 'light', intensity: 'moderate' },
  } as SessionTemplate;
}

describe('the setting Hoogstens per krachttraining', () => {
  // The advice is to show and not to shorten (0); off and showing are one choice.
  it('has no shortening as advice, and reads only the fixed choices; an old back-up with 0, 60 or without the field', () => {
    expect(resolveTimeCap(undefined)).toEqual({ strength: 0, legs: 0 });
    expect(resolveTimeCap({})).toEqual({ strength: 0, legs: 0 });
    expect(resolveTimeCap({ forgeCapStrength: 0, forgeCapLegs: 90 })).toEqual({ strength: 0, legs: 90 });
    expect(resolveTimeCap({ forgeCapStrength: 60 })).toEqual({ strength: 60, legs: 0 });
    expect(resolveTimeCap({ forgeCapStrength: 61, forgeCapLegs: 'veel' })).toEqual({ strength: 0, legs: 0 });
  });

  it('recognises a leg day by the load on the legs, not by the id', () => {
    const setting = resolveTimeCap({ forgeCapStrength: 60, forgeCapLegs: 75 });
    expect(capForTemplate(template('tpl_eigen_benen', 'heavy'), setting)).toBe(75);
    expect(capForTemplate(template('tpl_eigen_boven', 'light'), setting)).toBe(60);
    // An id that is a leg day by name, with a light load: counts as an ordinary strength training.
    expect(capForTemplate(template('tpl_lower_a', 'light'), setting)).toBe(60);
    expect(capForTemplate({ ...template('tpl_loop', 'heavy'), type: 'cardio' } as SessionTemplate, setting)).toBe(0);
  });
});

describe('shortening to the limit', () => {
  // 17 sets in 85 minutes: 5 minutes per set.
  it('a normal training of 85 minutes goes to 60: first the extra, then accessory work, the core stays', () => {
    const r = capSlots({ slots: upper, fullMinutes: 85, cap: 60 });
    expect(r.minutes).toBeLessThanOrEqual(60);
    const sets = Object.fromEntries(r.slots.map((s) => [s.id, prescribedSets(s)]));
    expect(sets['Bankdrukken']).toBe(4);
    expect(sets['Roeien']).toBe(4);
    expect(r.dropped).toEqual(['Triceps pushdown']);
    expect(sets['Schouderdrukken'] + sets['Biceps curl']).toBe(4);
    expect(r.setsRemoved).toBe(2);
    expect(timeCapLine(r)).toBe('Ingekort tot ongeveer 60 minuten: Triceps pushdown valt weg, net als 2 sets.');
  });

  it('a leg day of 85 minutes goes to 75 with only sets removed', () => {
    const r = capSlots({ slots: upper, fullMinutes: 85, cap: 75 });
    expect(r.minutes).toBeLessThanOrEqual(75);
    expect(r.dropped).toEqual([]);
    expect(r.setsRemoved).toBe(2);
    // The extra exercise gives up sets first, then the last accessory one.
    expect(r.slots.find((s) => s.id === 'Triceps pushdown')!.sets).toBe(2);
    expect(timeCapLine(r)).toBe('Ingekort tot ongeveer 75 minuten: 2 sets vallen weg.');
  });

  it('with Slim the line says the sets are spread over the rest', () => {
    const base = { cap: 45, fromMinutes: 60, minutes: 45, coreOver: false, from: [], slots: [], perSet: 2.5, byBudget: true as const };
    expect(timeCapLine({ ...base, setsRemoved: 4, dropped: ['Curl'] })).toBe('Ingekort tot ongeveer 45 minuten: Curl valt weg, en 4 sets verdeeld over de rest.');
    expect(timeCapLine({ ...base, setsRemoved: 1, dropped: ['Curl'] })).toBe('Ingekort tot ongeveer 45 minuten: Curl valt weg, en 1 set van een andere oefening.');
    expect(timeCapLine({ ...base, setsRemoved: 4, dropped: [] })).toBe('Ingekort tot ongeveer 45 minuten: 4 sets vallen weg, verdeeld over de oefeningen.');
    expect(timeCapLine({ ...base, setsRemoved: 0, dropped: ['Curl', 'Plank'] })).toBe('Ingekort tot ongeveer 45 minuten: Curl en Plank vallen weg.');
  });

  it('if the training is already shorter, nothing changes', () => {
    const r = capSlots({ slots: upper, fullMinutes: 55, cap: 60 });
    expect(r.slots).toBe(upper);
    expect(timeCapLine(r)).toBeUndefined();
    expect(capSlots({ slots: upper, fullMinutes: 120, cap: 0 }).slots).toBe(upper);
  });

  it('a shorter variant counts with the duration per set of the whole training', () => {
    const short = upper.filter((s) => s.priority !== 'optional');
    // 17 sets in 85 minutes; without the extra 14 sets, 70 minutes: fits below 75.
    expect(capSlots({ slots: short, fullSlots: upper, fullMinutes: 85, cap: 75 }).slots).toBe(short);
  });

  it('counts with the learned time per set, also when the learned duration got shorter by the shortening', () => {
    // The training itself learned 60 minutes (shortened), but it costs 5 minutes per set, so 17 sets stay 85.
    const r = capSlots({ slots: upper, fullMinutes: 60, minutesPerSet: 5, cap: 60 });
    expect(r.fromMinutes).toBe(85);
    expect(r.minutes).toBeLessThanOrEqual(60);
    expect(r.slots).not.toBe(upper);
  });

  it('the core always stays, also above the limit', () => {
    const r = capSlots({ slots: upper, fullMinutes: 170, cap: 45 });
    expect(r.slots.map((s) => s.id)).toEqual(['Bankdrukken', 'Roeien']);
    expect(r.coreOver).toBe(true);
    expect(timeCapLine(r)).toContain('Je zwaarste oefeningen houden al hun sets');
  });

  it('removes the last set of a set-by-set prescription', () => {
    const targets = [{ repsLow: 8, repsHigh: 10, rir: 2 }, { repsLow: 8, repsHigh: 10, rir: 2 }, { repsLow: 8, repsHigh: 10, rir: 1 }];
    const list = [slot('Kern', 'core', 3), { ...slot('Bij', 'accessory', 3), setTargets: targets }];
    const r = capSlots({ slots: list, fullMinutes: 60, cap: 50 });
    const accessory = r.slots.find((s) => s.id === 'Bij')!;
    expect(accessory.setTargets).toEqual(targets.slice(0, 2));
    expect(accessory.sets).toBe(2);
  });
});

describe('the line after reopening', () => {
  const rows = (n: number, done = false) => [{ kind: 'warmup' }, ...Array.from({ length: n }, () => ({ kind: 'work', done }))];
  const r = capSlots({ slots: upper, fullMinutes: 85, cap: 60 });

  it('a freshly opened session says the same as the shortening', () => {
    const fresh = r.slots.map((s) => ({ slot: s.id, rows: rows(prescribedSets(s)) }));
    expect(capLineFor(r, fresh)).toBe(timeCapLine(r));
  });

  it('a draft that kept the full sets and a dropped exercise with ticked sets: then nothing was dropped', () => {
    const draft = upper.map((s) => ({ slot: s.id, rows: rows(s.sets, s.id === 'Triceps pushdown') }));
    expect(capLineFor(r, draft)).toBeUndefined();
  });

  it('only the dropped exercise is still there: the accessory sets stay in the line', () => {
    const draft = [...r.slots.map((s) => ({ slot: s.id, rows: rows(prescribedSets(s)) })), { slot: 'Triceps pushdown', rows: rows(3, true) }];
    expect(capLineFor(r, draft)).toBe('Ingekort tot ongeveer 75 minuten: 2 sets vallen weg.');
  });
});

describe('with the time per set from your own logs', () => {
  // Made-up logs: 11, 20, 11 and 20 work sets in 45, 70, 49 and 110 minutes.
  const upperB = buildDefaultProgramData().templates.find((t) => t.id === 'tpl_upper_b')!;
  const log = (i: number, minutes: number, work: number): SessionLog => ({
    id: `b${i}`, templateId: 'tpl_upper_b', type: 'strength', completedDate: `2026-10-0${i}`, completedAt: `2026-10-0${i}T18:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual',
    strengthData: [{ exerciseId: 'x', exerciseName: 'X', sets: [{ reps: 5, kind: 'warmup' }, ...Array.from({ length: work }, () => ({ reps: 8 }))] }],
  });
  const logs = [log(1, 45, 11), log(2, 70, 20), log(3, 49, 11), log(4, 110, 20)];

  it('Bovenlichaam B comes out under 60 with shortened sets, the core stays', () => {
    const perSet = learnedMinutesPerSet(upperB, logs);
    expect(perSet).toBeGreaterThan(4);
    expect(perSet).toBeLessThan(4.5);
    const slots = upperB.exercises!;
    const r = capSlots({ slots, fullMinutes: upperB.durationVariants.full, minutesPerSet: perSet, cap: 60 });
    expect(r.fromMinutes).toBeGreaterThan(90);
    expect(r.minutes).toBeLessThanOrEqual(60);
    expect(r.setsRemoved + r.dropped.length).toBeGreaterThan(0);
    for (const core of slots.filter((s) => s.priority === 'core')) expect(r.slots.find((s) => s.id === core.id)?.sets).toBe(core.sets);
    expect(timeCapLine(r)).toMatch(/^Ingekort tot ongeveer (55|60) minuten/);
  });

  it('also with the pull-up as accessory, as in a saved template from before this change', () => {
    const slots = upperB.exercises!.map((s) => (s.id === 'ex17' ? { ...s, priority: 'accessory' as const } : s));
    const r = capSlots({ slots, fullMinutes: 75, minutesPerSet: learnedMinutesPerSet(upperB, logs), cap: 60 });
    expect(r.minutes).toBeLessThanOrEqual(60);
    expect(r.slots.find((s) => s.id === 'ex17')?.sets).toBe(2);
  });
});

describe('with a mountain goal the mountain muscles drop last', () => {
  // Made up, like a leg day: core, accessory work with a calf exercise and a step-down, extra with a plank.
  const named = (id: string, exerciseName: string, priority: ExercisePrescription['priority'], sets: number): ExercisePrescription => ({ id, exerciseName, sets, reps: '10-12', priority });
  const legs: ExercisePrescription[] = [
    named('k1', 'Barbell Back Squat', 'core', 4),
    named('k2', 'Romanian Deadlift', 'core', 3),
    named('b1', 'Pin-Loaded Leg Press Calf Raise', 'accessory', 3),
    named('b2', 'Leg Extension', 'accessory', 3),
    named('b3', 'Lying Leg Curl', 'accessory', 3),
    named('b4', 'Step-Down', 'accessory', 3),
    named('o1', 'Plank', 'optional', 3),
  ];
  // 22 sets in 132 minutes: 6 per set, so 12 sets fit below 75.
  const args = { slots: legs, fullMinutes: 132, cap: 75 };

  it('recognises calf and step-down as mountain muscle, not leg extension and plank', () => {
    expect(legs.filter((s) => s.priority !== 'core' && servesMountainMuscle(s)).map((s) => s.id)).toEqual(['b1', 'b4']);
  });

  it('without a mountain goal the calf and the step-down drop too', () => {
    const r = capSlots(args);
    expect(r.minutes).toBeLessThanOrEqual(75);
    expect(r.dropped).toEqual(expect.arrayContaining(['Plank', 'Step-Down']));
  });

  it('with a mountain goal the other exercises drop first, and calf and step-down keep at least one set', () => {
    const r = capSlots({ ...args, keep: servesMountainMuscle });
    expect(r.minutes).toBeLessThanOrEqual(75);
    const ids = r.slots.map((s) => s.id);
    expect(ids).toContain('b1');
    expect(ids).toContain('b4');
    expect(ids).not.toContain('o1');
    expect(r.slots.find((s) => s.id === 'k1')!.sets).toBe(4);
    expect(r.slots.find((s) => s.id === 'k2')!.sets).toBe(3);
    // The calf raise and the step-down lose a set before they go away completely.
    expect(r.slots.find((s) => s.id === 'b1')!.sets).toBeGreaterThanOrEqual(1);
  });
});

describe('round with real names from the built-in leg day', () => {
  it('recognises the calf raise on the leg press as calf, also with the id of the template', () => {
    expect(servesMountainMuscle({ id: 'ex12', exerciseName: 'Pin-Loaded Leg Press Calf Raise' })).toBe(true);
    expect(servesMountainMuscle({ id: 'ex24', exerciseName: 'Seated Pin-Loaded Machine Calf Raise' })).toBe(true);
    expect(servesMountainMuscle({ id: 'ex10', exerciseName: 'Seated Hamstring Curl' })).toBe(false);
  });

  it('a calf raise as extra stays while a normal accessory exercise can go', () => {
    const named = (id: string, exerciseName: string, priority: ExercisePrescription['priority'], sets: number): ExercisePrescription => ({ id, exerciseName, sets, reps: '10-12', priority });
    // Made up in the shape of legs A: the calf raise is extra, the hamstring curl is accessory work.
    const legs = [
      named('ex7', 'Barbell Back Squat', 'core', 4),
      named('ex8', 'Romanian Deadlift', 'core', 3),
      named('ex9', 'Bulgarian Split Squat', 'accessory', 3),
      named('ex10', 'Seated Hamstring Curl', 'accessory', 3),
      named('ex11', 'Step-Down', 'accessory', 3),
      named('ex12', 'Pin-Loaded Leg Press Calf Raise', 'optional', 3),
      named('ex13', 'Plank', 'optional', 3),
    ];
    // 22 sets, 6 minutes per set: 132 minutes, so 12 sets fit below 75.
    const r = capSlots({ slots: legs, fullMinutes: 132, cap: 75, keep: servesMountainMuscle });
    expect(r.minutes).toBeLessThanOrEqual(75);
    const ids = r.slots.map((s) => s.id);
    expect(ids).toContain('ex12');
    expect(ids).toContain('ex11');
    expect(ids).not.toContain('ex10');
    expect(ids).not.toContain('ex13');
  });

  it('when the core alone already exceeds the limit, the line says that honestly', () => {
    // Upper body B with the pull-up as core: 14 core sets at over 4.6 minutes per set is above the 60.
    const upperB = buildDefaultProgramData().templates.find((t) => t.id === 'tpl_upper_b')!;
    const r = capSlots({ slots: upperB.exercises!, fullMinutes: 75, minutesPerSet: 4.65, cap: 60 });
    expect(r.coreOver).toBe(true);
    expect(r.slots.every((s) => s.priority === 'core')).toBe(true);
    expect(timeCapLine(r)).toMatch(/^Ingekort tot ongeveer 65 minuten: .* Je zwaarste oefeningen houden al hun sets, ook al kom je dan boven de 60\.$/);
  });
});

describe('Cable Rope High Row with 3 sets in the program', () => {
  // Four exercises of 3 to 4 sets, as a program of MacroFactor gives them; the high row is accessory work.
  const named = (id: string, exerciseName: string, priority: ExercisePrescription['priority'], sets: number, reps = '8-10'): ExercisePrescription => ({ id, exerciseName, sets, reps, priority });
  const program = [
    named('a', 'Barbell Bench Press', 'core', 4, '6-8'),
    named('b', 'Chest-Supported Dumbbell Row', 'core', 4),
    named('c', 'Cable Rope High Row', 'accessory', 3, '10-12'),
    named('d', 'Standing Dumbbell Lateral Raise', 'accessory', 3, '12-15'),
  ];

  it('the time limit takes one set off: 3 becomes 2, and the exercise says so', () => {
    // 14 sets in a planned training of 66 minutes: 4.7 minutes per set, above the 60.
    const r = capSlots({ slots: program, fullMinutes: 66, cap: 60 });
    const row = r.slots.find((s) => s.id === 'c')!;
    expect(prescribedSets(row)).toBe(2);
    expect(r.setsRemoved).toBe(2);
    const fresh = (s: ExercisePrescription) => ({ slot: s.id, rows: Array.from({ length: prescribedSets(s) }, () => ({ kind: 'work' })) });
    expect(capRemovedFor(r, fresh(row))).toBe(1);
    expect(capRemovedLine(1)).toBe('1 set weg door je tijdsgrens');
    expect(capRemovedLine(2)).toBe('2 sets weg door je tijdsgrens');
    // The core and an exercise that was not shortened say nothing.
    expect(capRemovedFor(r, fresh(r.slots[0]))).toBe(0);
    expect(capRemovedFor(r, { slot: 'bestaat-niet', rows: [] })).toBe(0);
  });

  it('putting a set back (Set toevoegen) counts down, and a set you removed does not count as time limit', () => {
    const r = capSlots({ slots: program, fullMinutes: 66, cap: 60 });
    const work = (n: number) => Array.from({ length: n }, () => ({ kind: 'work' }));
    expect(capRemovedFor(r, { slot: 'c', rows: [{ kind: 'warmup' }, ...work(2)] })).toBe(1);
    expect(capRemovedFor(r, { slot: 'c', rows: work(3) })).toBe(0);
    // You removed a set from what was there: that belongs to your own "Terugzetten", not to the time limit.
    expect(capRemovedFor(r, { slot: 'c', rows: work(1), dropped: [{}] })).toBe(1);
  });

  describe('Lichter with fewer sets does not count as removed by your time limit', () => {
    const work = (n: number) => Array.from({ length: n }, () => ({ kind: 'work' }));
    // "Lichter" took one set from every exercise with 2 sets or more; the time limit only where it shortened.
    const eased = (slots: ExercisePrescription[]) => slots.map((s) => ({ ...s, sets: prescribedSets(s) - 1, setTargets: undefined }));

    it('Lichter without a time limit: nothing was dropped by the limit', () => {
      const r = capSlots({ slots: program, fullMinutes: 40, cap: 60 });
      expect(r.setsRemoved).toBe(0);
      expect(capRemovedFor(r, { slot: 'c', rows: work(2) }, eased(r.slots))).toBe(0);
    });

    it('time limit without Lichter: the set the limit took counts', () => {
      const r = capSlots({ slots: program, fullMinutes: 66, cap: 60 });
      expect(capRemovedFor(r, { slot: 'c', rows: work(2) }, r.slots)).toBe(1);
      expect(capRemovedFor(r, { slot: 'c', rows: work(2) })).toBe(1);
    });

    it('both together: only the set of the limit counts, and Set toevoegen counts down', () => {
      const r = capSlots({ slots: program, fullMinutes: 66, cap: 60 });
      const eff = eased(r.slots);
      expect(capRemovedFor(r, { slot: 'c', rows: work(1) }, eff)).toBe(1);
      expect(capRemovedFor(r, { slot: 'c', rows: work(2) }, eff)).toBe(0);
    });

    it('no sets left: the exercise keeps the set of the limit, not that of Lichter on top', () => {
      const r = capSlots({ slots: program, fullMinutes: 66, cap: 60 });
      expect(capRemovedFor(r, { slot: 'c', rows: [] }, eased(r.slots))).toBe(1);
      expect(capRemovedFor(r, { slot: 'c', rows: [], dropped: [{}] }, eased(r.slots))).toBe(1);
    });
  });

  it('60 minutes just fits counted from the bottom up: 2:00 rest and three warm-up sets at 14 sets', () => {
    // Per work set about 45 seconds of work plus the rest of Forge (`estimatedRest`). The first heavy exercise gets
    // three warm-up sets of half a minute with 90 seconds of rest, the others one warm-up set (already warm).
    const SET_SEC = 45;
    const seconds = program.reduce((sum, s, i) => {
      const ex = exerciseKey(s.id, s.exerciseName).exercise;
      const high = Number(s.reps.split('-').at(-1));
      const warm = i === 0 ? 3 : 1;
      return sum + prescribedSets(s) * (SET_SEC + estimatedRest(ex, high)) + warm * (30 + 90);
    }, 0);
    const minutes = seconds / 60;
    // About 53 minutes: it fits, but with little room, because a fourth set at every exercise would go over it.
    expect(minutes).toBeGreaterThan(45);
    expect(minutes).toBeLessThan(60);
    // So the limit does not act because of the rest, but because of the time per set from the planned duration or
    // your logs: 14 sets in 60 minutes is 4.3 minutes per set, above the 3.8 or so that rest and warm-up sets take.
    expect(minutes / 14).toBeLessThan(4);
  });
});

// A mountain muscle for the time limit is one with a weight of at least 0.5 (primary or secondary), and the balance
// exercises count too. When this list changes, that needs a decision of its own.
describe('which exercises the time limit protects with a mountain goal', () => {
  it('after I-240 step 1 seven more than before, and none fewer', async () => {
    const { EXERCISES } = await import('../../../data/exercises');
    const kept = EXERCISES.filter((e) => servesMountainMuscle({ id: e.id, exerciseName: e.name })).map((e) => e.id);
    const added = ['front-squat', 'hack-squat', 'leg-press-quad-biased', 'hip-abduction-band', 'cable-hip-abduction', 'hip-abduction-machine', 'side-lying-hip-abduction'];
    for (const id of added) expect(kept, id).toContain(id);
    for (const id of ['single-leg-stance', 'single-leg-stance-eyes-closed', 'single-leg-stance-cushion', 'star-excursion-reach', 'seated-calf-raise', 'split-squat', 'step-down']) expect(kept, id).toContain(id);
    // 46 exercises with a mountain muscle as main muscle: the four balance exercises, and the calf raise with plates that
    // came later.
    expect(kept).toContain('calf-raise-plates');
    expect(kept).toHaveLength(46 + added.length);
  });
});

// In the calm start "Week" shows strength as 35 and 45 minutes (`calmStrengthCap`). Forge uses the same limit, or
// "Week" would say 35 minutes while Forge shows the full training.
describe('the gentle step-in limits Forge like Week', () => {
  afterEach(() => setCalmStart(undefined));
  const none = resolveTimeCap(undefined);

  it('gentle week 1: the Forge plan fits in 35 minutes, the core stays', () => {
    setCalmStart('2026-11-30');
    const t = template('tpl_eigen_boven', 'light');
    const cap = capForTemplate(t, none, 0, '2026-12-02');
    expect(cap).toBe(35);
    const r = capSlots({ slots: upper, fullMinutes: 60, cap });
    expect(r.minutes).toBeLessThanOrEqual(35);
    expect(r.coreOver).toBe(false);
    expect(r.slots.filter((s) => s.priority === 'core').map(prescribedSets)).toEqual([4, 4]);
  });

  it('week 2 is 45, after that no limit anymore; the lowest limit wins, a test is not shortened', () => {
    setCalmStart('2026-11-30');
    const t = template('tpl_eigen_boven', 'light');
    expect(capForTemplate(t, none, 0, '2026-12-09')).toBe(45);
    expect(capForTemplate(t, none, 0, '2026-12-16')).toBe(0);
    expect(capForTemplate(t, resolveTimeCap({ forgeCapStrength: 60 }), 0, '2026-12-02')).toBe(35);
    expect(capForTemplate(t, none, 30, '2026-12-09')).toBe(30);
    expect(capForTemplate({ ...t, roles: ['test'] } as SessionTemplate, none, 0, '2026-12-02')).toBe(0);
    setCalmStart(undefined);
    expect(capForTemplate(t, none, 0, '2026-12-02')).toBe(0);
  });

  it('Forge reads the limit on the day of the session, not today (also the reference)', () => {
    setCalmStart('2026-11-30');
    const t = template('tpl_eigen_boven', 'light');
    expect(referenceMinutes(t, none, '2026-12-09')).toBe(45);
    const src = `${forgeScreenSource}\n${forgeContentSource}`;
    expect(src).toContain('referenceMinutes(template, capSetting, date)');
    expect(src).toContain('forgeShown({ template, date,');
    expect(forgeShownSource).toContain('capForTemplate(template, capSetting, undefined, date)');
  });
});

describe('the whole body training beside three runs', () => {
  it('keeps legs, push and pull within 45 minutes, and gives chest and back their week with all the time', () => {
    const t = buildDefaultProgramData().templates.find((x) => x.id === 'tpl_full_body')!;
    const slots = t.exercises!;
    const r = capSlots({ slots, fullMinutes: t.durationVariants.full, cap: 45 });
    expect(r.coreOver).toBe(false);
    expect(r.minutes).toBeLessThanOrEqual(45);
    expect(r.slots.slice(0, 4).map((s) => [s.id, s.sets])).toEqual([['fb1', 3], ['fb2', 3], ['fb3', 3], ['fb4', 3]]);
    const sets = (ids: string[]) => slots.filter((s) => ids.includes(s.id)).reduce((n, s) => n + s.sets, 0);
    expect(sets(['fb3', 'fb8'])).toBeGreaterThanOrEqual(4);
    expect(sets(['fb4', 'fb6'])).toBeGreaterThanOrEqual(4);
  });
});
