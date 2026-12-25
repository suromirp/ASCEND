import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { SetLog } from '../../models/sessionMeasures';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { baseSlotsFor, forgeSlotsFor } from '../forge/session/forgeSlots';
import { muscleVolumeForWeek } from '../forge/muscles/muscleVolume';
import { planPass, type PlanPassContext } from './planPass';
import { isLegHeavyTemplate } from './scheduler';
import { stepProposals, withStepAccepted } from '../goals/skillStepProposal';
import { normalizeStepSwaps, stepSwapAt, type StepSwaps } from '../goals/stepSwaps';
import { normalizeStrengthSettings } from '../forge/program/strengthSettings/strengthSettings';
import {
  calisthenicsTrainings,
  styleChange,
  styleChangeText,
  styleSlots,
  stylesOffered,
  styleTrainings,
  trainingStyleOf,
  withStyleAccepted,
  withStyleUndone,
  type StyleChange,
  type TrainingStyle,
} from './trainingStyle';

// Made-up logs, with only what the engine reads.
let n = 0;
function log(date: string, sets: Record<string, SetLog[]>): SessionLog {
  n += 1;
  return {
    id: `log_${n}`,
    templateId: 'tpl_test',
    type: 'strength',
    completedDate: date,
    completedAt: `${date}T10:00:00.000Z`,
    variant: 'full',
    durationMinutes: 40,
    source: 'manual',
    strengthData: Object.entries(sets).map(([exerciseId, s]) => ({ exerciseId, exerciseName: exerciseId, sets: s })),
  };
}
const reps = (...r: number[]): SetLog[] => r.map((x) => ({ reps: x }));

const { templates } = buildDefaultProgramData();
const byId = (id: string) => templates.find((t) => t.id === id)!;
const UPPER_A = byId('tpl_upper_a');
const UPPER_B = byId('tpl_upper_b');
const LOWER_A = byId('tpl_lower_a');
const BODYWEIGHT = byId('tpl_bodyweight');
const TODAY = '2026-11-20';

interface Model { stepSwaps?: StepSwaps }

function change(template: SessionTemplate, style: TrainingStyle, model: Model | undefined = {}, logs: SessionLog[] = [], today = TODAY): StyleChange | null {
  return styleChange({ template, slots: baseSlotsFor(template, model, today), model, style, logs, today });
}
function accept(template: SessionTemplate, style: TrainingStyle, model: Model = {}, logs: SessionLog[] = []): Model {
  const c = change(template, style, model, logs);
  if (!c) throw new Error('geen voorstel');
  const next = withStyleAccepted(model, c);
  if (!next) throw new Error('past niet');
  return next;
}
const names = (template: SessionTemplate, model: Model | undefined) => forgeSlotsFor(template, model, TODAY).map((s) => s.exerciseName);

describe('which slots can become a ladder', () => {
  it('Bovenlichaam A: bench press, shoulder press, lat pulldown and triceps pushdown; not rowing, lateral raise and curl', () => {
    expect(styleSlots(UPPER_A.exercises!).map((s) => [s.slot, s.ladderId])).toEqual([['ex1', 'push-up'], ['ex3', 'handstand-push-up'], ['ex4', 'pull-up'], ['ex6', 'dip']]);
  });

  it('Bovenlichaam B: pushing twice gives push-up and dip; the dip is already there then, so the triceps stays', () => {
    expect(styleSlots(UPPER_B.exercises!).map((s) => [s.slot, s.ladderId])).toEqual([['ex14', 'push-up'], ['ex15', 'dip'], ['ex17', 'pull-up']]);
  });

  it('a leg training and Eigen gewicht get no choice: calisthenics does not replace the leg day, and Push-Up is already on a ladder', () => {
    expect(styleSlots(LOWER_A.exercises!)).toEqual([]);
    expect(stylesOffered(LOWER_A.exercises!)).toEqual([]);
    expect(styleSlots(BODYWEIGHT.exercises!)).toEqual([]);
    expect(change(LOWER_A, 'calisthenics')).toBeNull();
  });

  it('Samen only with at least two slots', () => {
    expect(stylesOffered(UPPER_A.exercises!)).toEqual(['strength', 'calisthenics', 'mixed']);
    const one = { ...UPPER_A, id: 'tpl_een', exercises: [UPPER_A.exercises![0]] } as SessionTemplate;
    expect(stylesOffered(one.exercises!)).toEqual(['strength', 'calisthenics']);
    expect(change(one, 'mixed')).toBeNull();
  });

  it('a slot with an exercise id as id, or an added slot, gets no ladder', () => {
    const t = { ...UPPER_A, id: 'tpl_ids', exercises: [{ id: 'bench-press', exerciseName: 'Bench Press', sets: 3, reps: '6-8', priority: 'core' }, { id: 'plus:lat', exerciseName: 'Lat Pulldown', sets: 3, reps: '8', priority: 'accessory' }] } as SessionTemplate;
    expect(styleSlots(t.exercises!)).toEqual([]);
  });
});

describe('the list in the settings', () => {
  it('only the strength trainings in the gym with a slot for a ladder, by name', () => {
    const list = styleTrainings(templates, undefined, TODAY);
    expect(list.map((t) => [t.template.id, t.style])).toEqual([['tpl_upper_a', 'strength'], ['tpl_upper_b', 'strength'], ['tpl_full_body', 'strength']]);
    const model = accept(UPPER_B, 'mixed');
    expect(styleTrainings(templates, model, TODAY).map((t) => t.style)).toEqual(['strength', 'mixed', 'strength']);
  });
});

describe('without a choice everything is as it was', () => {
  it('no stepSwaps: every training is strength, Forge plans the template', () => {
    for (const t of [UPPER_A, UPPER_B, LOWER_A, BODYWEIGHT]) {
      expect(trainingStyleOf(baseSlotsFor(t, undefined, TODAY), undefined, t.id)).toBe('strength');
      expect(forgeSlotsFor(t, undefined, TODAY)).toEqual(t.exercises);
    }
    expect(calisthenicsTrainings(undefined)).toBe(0);
  });

  it('choosing strength when it already is strength is no proposal', () => {
    expect(change(UPPER_A, 'strength')).toBeNull();
  });

  it('an old back-up without the field, or with only one step from the step proposal, reads the same', () => {
    const old = normalizeStrengthSettings(JSON.parse(JSON.stringify({ enabled: true })));
    expect(old?.stepSwaps).toBeUndefined();
    expect(trainingStyleOf(baseSlotsFor(UPPER_A, old, TODAY), old, UPPER_A.id)).toBe('strength');
    const f4d = normalizeStrengthSettings({ stepSwaps: { tpl_bodyweight: { bw3: { from: 'push-up', to: 'decline-push-up' } } } });
    expect(trainingStyleOf(baseSlotsFor(UPPER_A, f4d, TODAY), f4d, UPPER_A.id)).toBe('strength');
    expect(calisthenicsTrainings(f4d)).toBe(0);
  });
});

describe('Calisthenics per training counts only what still applies', () => {
  it('a step with an outdated slot (the template changed) or a training that no longer exists does not count', () => {
    const model = accept(UPPER_A, 'calisthenics');
    expect(calisthenicsTrainings(model)).toBe(1);
    expect(calisthenicsTrainings(model, templates, TODAY)).toBe(1);
    // The slot got another exercise than the one the step came from.
    const changed = { ...UPPER_A, exercises: UPPER_A.exercises!.map((e) => ({ ...e, exerciseName: 'Goblet Squat' })) };
    expect(calisthenicsTrainings(model, [changed], TODAY)).toBe(0);
    // The training no longer exists.
    expect(calisthenicsTrainings(model, [], TODAY)).toBe(0);
  });
});

describe('the proposal', () => {
  it('calisthenics without training on the ladder: every slot starts at step 1', () => {
    const c = change(UPPER_A, 'calisthenics')!;
    expect(c.steps.map((s) => [s.slot, s.swap?.to])).toEqual([['ex1', 'incline-push-up-high'], ['ex3', 'pike-push-up'], ['ex4', 'dead-hang'], ['ex6', 'support-hold']]);
    // A hold begins at its lower bound; repetitions keep the sets and repetitions of the template.
    expect(c.steps[0].swap).toEqual({ from: 'bench-press', to: 'incline-push-up-high' });
    expect(c.steps[2].swap).toEqual({ from: 'lat-pulldown', to: 'dead-hang', sets: 3, reps: '10s' });
    const text = styleChangeText(c);
    expect(text.lines[0]).toBe('Barbell Bench Press wordt High Incline Push-Up (stap 1 van 7).');
    expect(text.lines).toContain('Een houding begint op 3 keer 10 seconden.');
    expect(text.always).toBe('Eerst een voorstel, pas na Akkoord verandert er iets.');
    expect(text.done).toBe('Bovenlichaam A is nu calisthenics. Je ziet het de volgende keer dat je deze training opent.');
  });

  it('with logs: the step you are on, from the same rules as Forge', () => {
    const logs = [log(addDays(TODAY, -3), { 'push-up': reps(6, 6, 5), 'pull-up': reps(5, 5, 5) })];
    const c = change(UPPER_B, 'calisthenics', {}, logs)!;
    expect(c.steps.map((s) => s.swap?.to)).toEqual(['push-up', 'support-hold', 'pull-up']);
  });

  it('the day itself: a training of today counts (it is done), a log of tomorrow does not', () => {
    const today = [log(TODAY, { 'push-up': reps(6, 6, 6) })];
    expect(change(UPPER_A, 'calisthenics', {}, today)!.steps[0].swap?.to).toBe('push-up');
    const tomorrow = [log(addDays(TODAY, 1), { 'push-up': reps(6, 6, 6) })];
    expect(change(UPPER_A, 'calisthenics', {}, tomorrow)!.steps[0].swap?.to).toBe('incline-push-up-high');
  });

  it('samen: the first half stays with weight, the rest goes on a ladder', () => {
    const c = change(UPPER_A, 'mixed')!;
    expect(c.steps.map((s) => s.slot)).toEqual(['ex4', 'ex6']);
    const model = withStyleAccepted({}, c)!;
    expect(names(UPPER_A, model)).toEqual(['Barbell Bench Press', 'Bent-Over Underhand Grip Barbell Row', 'Barbell Overhead Press', 'Dead Hang', 'Standing Dumbbell Lateral Raise', 'Parallel Bar Support Hold', 'Dumbbell Preacher Curl']);
    expect(trainingStyleOf(baseSlotsFor(UPPER_A, model, TODAY), model, UPPER_A.id)).toBe('mixed');
    // Upper B has three slots, of which two keep their weight.
    expect(change(UPPER_B, 'mixed')!.steps.map((s) => s.slot)).toEqual(['ex17']);
  });

  it('from calisthenics to samen or strength: only what changes, a step you already took stays', () => {
    let model = accept(UPPER_A, 'calisthenics');
    expect(trainingStyleOf(baseSlotsFor(UPPER_A, model, TODAY), model, UPPER_A.id)).toBe('calisthenics');
    // Meanwhile the pull-up moved up one step. That slot falls in the second half and stays.
    model = { stepSwaps: { ...model.stepSwaps, tpl_upper_a: { ...model.stepSwaps!.tpl_upper_a, ex4: { from: 'lat-pulldown', to: 'scapular-pull-up', sets: 3, reps: '5' } } } };
    const toMixed = change(UPPER_A, 'mixed', model)!;
    expect(toMixed.steps.map((s) => [s.slot, s.swap])).toEqual([['ex1', undefined], ['ex3', undefined]]);
    expect(styleChangeText(toMixed).lines[0]).toBe('High Incline Push-Up wordt weer Barbell Bench Press.');
    model = withStyleAccepted(model, toMixed)!;
    expect(stepSwapAt(model, 'tpl_upper_a', 'ex4')?.to).toBe('scapular-pull-up');
    const back = change(UPPER_A, 'strength', model)!;
    model = withStyleAccepted(model, back)!;
    expect(model.stepSwaps).toBeUndefined();
    expect(names(UPPER_A, model)).toEqual(UPPER_A.exercises!.map((e) => e.exerciseName));
  });

  it('a step from the step proposal on another training stays', () => {
    const bw = { stepSwaps: { tpl_bodyweight: { bw3: { from: 'push-up', to: 'decline-push-up' } } } };
    const model = accept(UPPER_A, 'calisthenics', bw);
    expect(stepSwapAt(model, 'tpl_bodyweight', 'bw3')?.to).toBe('decline-push-up');
    const back = withStyleAccepted(model, change(UPPER_A, 'strength', model)!)!;
    expect(back.stepSwaps).toEqual(bw.stepSwaps);
    expect(calisthenicsTrainings(model)).toBe(1);
    expect(calisthenicsTrainings(back)).toBe(0);
  });

  it('after that the step proposal takes over: passing the test at step 1 gives step 2 in this training', () => {
    const model = accept(UPPER_A, 'calisthenics');
    const logs = [log(addDays(TODAY, -1), { 'incline-push-up-high': reps(8, 8, 8) })];
    const [p] = stepProposals({ on: true, logs, today: TODAY, templates, exercisesOf: (t) => forgeSlotsFor(t, model, TODAY) });
    expect(p).toMatchObject({ ladderId: 'push-up', toExerciseId: 'knee-push-up', targets: [{ templateId: 'tpl_upper_a', slot: 'ex1' }] });
    const next = withStepAccepted(model, p);
    expect(stepSwapAt(next, 'tpl_upper_a', 'ex1')).toEqual({ from: 'bench-press', to: 'knee-push-up' });
    expect(trainingStyleOf(baseSlotsFor(UPPER_A, next, TODAY), next, UPPER_A.id)).toBe('calisthenics');
  });
});

describe('all or nothing, with Ongedaan maken', () => {
  it('Akkoord writes all slots in one go and leaves the old model untouched', () => {
    const before: Model = {};
    const frozen = JSON.stringify(before);
    const c = change(UPPER_A, 'calisthenics', before)!;
    const next = withStyleAccepted(before, c)!;
    expect(JSON.stringify(before)).toBe(frozen);
    expect(Object.keys(next.stepSwaps!.tpl_upper_a)).toEqual(['ex1', 'ex3', 'ex4', 'ex6']);
  });

  it('if one slot does not fit (the maximum of 20 trainings), nothing changes', () => {
    const full: StepSwaps = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`tpl_vol_${i}`, { s1: { from: 'push-up', to: 'decline-push-up' } }]));
    const model = { stepSwaps: full };
    const c = change(UPPER_A, 'calisthenics', model)!;
    expect(withStyleAccepted(model, c)).toBeNull();
    expect(model.stepSwaps).toBe(full);
  });

  it('Ongedaan maken puts back exactly what was there, also after a step on another training in between', () => {
    const before: Model = { stepSwaps: { tpl_upper_a: { ex4: { from: 'lat-pulldown', to: 'scapular-pull-up' } } } };
    const c = change(UPPER_A, 'calisthenics', before)!;
    // The slot that was already on the ladder stays, and only the other three are added.
    expect(c.steps.map((s) => s.slot)).toEqual(['ex1', 'ex3', 'ex6']);
    let model = withStyleAccepted(before, c)!;
    model = { stepSwaps: { ...model.stepSwaps, tpl_bodyweight: { bw3: { from: 'push-up', to: 'decline-push-up' } } } };
    const undone = withStyleUndone(model, c, before);
    expect(normalizeStepSwaps(undone.stepSwaps)).toEqual({ ...before.stepSwaps, tpl_bodyweight: { bw3: { from: 'push-up', to: 'decline-push-up' } } });
    expect(styleChangeText(c).undone).toBe('Bovenlichaam A staat weer zoals het was.');
  });

  it('a back-up with the choice goes back and forth without loss', () => {
    const model = accept(UPPER_B, 'mixed', accept(UPPER_A, 'calisthenics'));
    const read = normalizeStrengthSettings(JSON.parse(JSON.stringify(model)));
    expect(read?.stepSwaps).toEqual(model.stepSwaps);
    expect(trainingStyleOf(baseSlotsFor(UPPER_B, read, TODAY), read, UPPER_B.id)).toBe('mixed');
    expect(calisthenicsTrainings(read)).toBe(2);
  });
});

describe('the planner reads calisthenics correctly', () => {
  it('load and leg day come from the template: calisthenics does not turn upper body into a leg day', () => {
    expect(isLegHeavyTemplate(UPPER_A)).toBe(false);
    expect(UPPER_A.baseStressProfile?.lowerBodyLoad).toBe('none');
    expect(UPPER_A.baseStressProfile?.upperBodyLoad).toBe('heavy');
  });

  // Holds do not count for the weekly volume.
  it('muscle groups: sets on a ladder count for chest, back and shoulders, not holds, not legs', () => {
    const day = addDays(TODAY, -2);
    const logs = [log(day, {
      'incline-push-up-high': reps(8, 8, 8),
      'dead-hang': [{ reps: 1, seconds: 20 }, { reps: 1, seconds: 20 }, { reps: 1, seconds: 15 }],
      'pike-push-up': reps(6, 6, 6),
      'support-hold': [{ reps: 1, seconds: 15, band: 'licht' }],
    })];
    const v = muscleVolumeForWeek(logs, mondayOfWeek(day));
    expect(v.sets.chest).toBeGreaterThanOrEqual(3);
    expect(v.sets.forearms).toBe(0);
    expect(v.sets.front_delts).toBeGreaterThanOrEqual(3);
    expect(v.sets.triceps).toBeGreaterThan(0);
    expect(v.sets.quadriceps).toBe(0);
    expect(v.sets.glutes).toBe(0);
    expect(v.unknownSets).toBe(0);
  });

  describe('in a week with a vacation or trek', () => {
    const monday = '2026-11-16';
    const DAYS = ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_bodyweight', 'tpl_upper_b', 'tpl_long_run'];
    const sessions: PlannedSession[] = DAYS.map((templateId, i) => ({ id: `s${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }) as PlannedSession);
    let k = 0;
    const ctx = (kind: 'trek' | 'no_training' | 'no_gym'): PlanPassContext => ({ today: monday, logs: [], templates, program: null, blocks: [], restDay: 3, goalDay: '2027-08-01', newId: () => `n${++k}`, leave: [{ id: 'l', kind, startDate: addDays(monday, 1), endDate: addDays(monday, 2) }] }) as unknown as PlanPassContext;

    it('the choice touches no template and no planned session; the planning run gives the same twice', () => {
      const frozen = JSON.stringify(templates);
      const model = accept(UPPER_B, 'calisthenics', accept(UPPER_A, 'mixed'));
      expect(JSON.stringify(templates)).toBe(frozen);
      expect(Object.keys(model.stepSwaps!).sort()).toEqual(['tpl_upper_a', 'tpl_upper_b']);
      for (const kind of ['trek', 'no_training', 'no_gym'] as const) {
        const first = planPass(sessions, ctx(kind));
        const second = planPass(first.sessions, ctx(kind));
        expect(JSON.stringify(second.sessions)).toBe(JSON.stringify(first.sessions));
      }
    });

    it('Eigen gewicht in a week without a gym keeps its own step', () => {
      const bw = { stepSwaps: { tpl_bodyweight: { bw3: { from: 'push-up', to: 'knee-push-up' } } } };
      const model = accept(UPPER_A, 'calisthenics', bw);
      expect(forgeSlotsFor(BODYWEIGHT, model, TODAY)[2].exerciseName).toBe(forgeSlotsFor(BODYWEIGHT, bw, TODAY)[2].exerciseName);
    });
  });
});
