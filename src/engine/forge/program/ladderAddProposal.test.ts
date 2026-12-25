import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { SessionLog, SessionTemplate } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { cleanSettings } from '../../../storage/integrations/backupClean/cleanSettings';
import { saveWithLimit } from '../../../components/forge/session/stepUndo';
import { addDays } from '../../../utils/dates';
import { addedPrescription, canAddExercise, MAX_ADDED_PER_TEMPLATE, type AddedExercises } from '../session/addedExercises';
import { exerciseById } from '../../../data/exercises';
import { forgeSlotsFor } from '../session/forgeSlots';
import { generalReadinessFor } from '../../goals/goalReadinessFor';
import { ladderAddProposals, ladderAddText, ladderInTrainings, withLadderAdded, withLadderAddUndone, type LadderAddProposal } from './ladderAddProposal';
import { GENERAL_LADDER_IDS, planStartSteps } from '../../goals/skillGoal';
import { normalizeStrengthSettings } from './strengthSettings/strengthSettings';
import type { SkillGoal } from '../../../models/skillGoals';

let n = 0;
function log(date: string, sets: Record<string, SetLog[]>): SessionLog {
  n += 1;
  return {
    id: `log_${n}`, templateId: 'tpl_test', type: 'strength', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
    strengthData: Object.entries(sets).map(([exerciseId, s]) => ({ exerciseId, exerciseName: exerciseId, sets: s })),
  };
}
const reps = (...r: number[]): SetLog[] => r.map((x) => ({ reps: x }));

function tpl(id: string, name: string, exercises: [string, string][], type: SessionTemplate['type'] = 'strength'): SessionTemplate {
  return { id, name, type, durationVariants: { full: 40, short: 25 }, exercises: exercises.map(([slot, exerciseName]) => ({ id: slot, exerciseName, sets: 3, reps: '8-10', priority: 'core' as const })) } as SessionTemplate;
}

const TODAY = '2026-11-26';
const LEGS = tpl('tpl_legs', 'Kracht benen', [['l1', 'Barbell Back Squat'], ['l2', 'Barbell Romanian Deadlift']]);
const UPPER = tpl('tpl_up', 'Kracht boven', [['u1', 'Barbell Bench Press'], ['u2', 'Pull-Up']]);
const RUN = tpl('tpl_run', 'Duurloop', [['r1', 'Walking Lunge']], 'cardio');
const IDS = (ts: SessionTemplate[]) => ts.map((t) => t.id);
interface Model { addedExercises?: AddedExercises }

function proposals(templates: SessionTemplate[], opts: { logs?: SessionLog[]; model?: Model; declined?: string[]; on?: boolean; today?: string; scheduled?: Set<string> } = {}): LadderAddProposal[] {
  const today = opts.today ?? TODAY;
  return ladderAddProposals({
    on: opts.on ?? true, ladderIds: GENERAL_LADDER_IDS, logs: opts.logs ?? [], today, templates,
    exercisesOf: (t) => forgeSlotsFor(t, opts.model, today),
    canAdd: (id) => canAddExercise(opts.model, id, IDS(templates)),
    declined: opts.declined, scheduled: opts.scheduled,
  });
}

describe('the proposal per ladder', () => {
  it('only the single-leg squat and the L-sit, and only when the ladder is nowhere in your trainings', () => {
    const ps = proposals([LEGS, UPPER]);
    expect(ps.map((p) => p.ladderId)).toEqual(['pistol', 'l-sit']);
    // When a step of the ladder is in a training (also another step), there is no proposal for that ladder.
    const withPistol = tpl('tpl_legs', 'Kracht benen', [['l1', 'Barbell Back Squat'], ['l2', 'Skater Squat']]);
    expect(proposals([withPistol, UPPER]).map((p) => p.ladderId)).toEqual(['l-sit']);
    expect(proposals([LEGS, UPPER], { on: false })).toEqual([]);
  });

  it('the single-leg squat goes on the leg day, the L-sit in the training with the least leg work', () => {
    const [pistol, lsit] = proposals([UPPER, LEGS, RUN]);
    expect(pistol).toMatchObject({ templateId: 'tpl_legs', exerciseId: 'assisted-pistol-squat', exerciseName: 'Assisted Pistol Squat', sets: 3, reps: '5' });
    expect(lsit).toMatchObject({ templateId: 'tpl_up', exerciseId: 'tuck-l-sit', sets: 3, reps: '10s' });
    // A run is no strength training, also not with leg work.
    expect(proposals([UPPER, RUN]).map((p) => p.ladderId)).toEqual(['l-sit']);
  });

  it('the words: the question and the lower limit in small, per leg for the single-leg squat', () => {
    const [pistol, lsit] = proposals([LEGS, UPPER]);
    expect(ladderAddText(pistol)).toEqual({
      short: 'Assisted Pistol Squat in Kracht benen',
      question: 'Zet Assisted Pistol Squat in Kracht benen?',
      dose: 'Sets en herhalingen: 3 keer 5 per been, als laatste oefening.',
      done: 'Assisted Pistol Squat staat in Kracht benen. Je ziet het de volgende keer dat je die training opent.',
      undone: 'Kracht benen is weer zoals hij was.',
    });
    expect(ladderAddText(lsit).dose).toBe('Sets en herhalingen: 3 keer 10 seconden, als laatste oefening.');
    for (const t of [...Object.values(ladderAddText(pistol)), ...Object.values(ladderAddText(lsit))]) expect(t).not.toMatch(/[–—]/);
  });

  it('the start step is where the ladder stands according to your logs (also through Ruilen), otherwise the first', () => {
    const logs = [log(addDays(TODAY, -3), { 'box-pistol-squat': reps(5, 5, 5) })];
    expect(proposals([LEGS, UPPER], { logs })[0]).toMatchObject({ exerciseId: 'box-pistol-squat', reps: '5' });
  });

  it('the day itself: a training of today counts for the start step, one of tomorrow does not', () => {
    const todayLog = [log(TODAY, { 'skater-squat': reps(6, 5, 5) })];
    expect(proposals([LEGS, UPPER], { logs: todayLog })[0].exerciseId).toBe('skater-squat');
    expect(proposals([LEGS, UPPER], { logs: todayLog, today: addDays(TODAY, -1) })[0].exerciseId).toBe('assisted-pistol-squat');
  });

  it('no room: no proposal, and the row stays "Staat nog niet in je trainingen."', () => {
    const full: Model = { addedExercises: { tpl_legs: ['tibialis-raise', 'glute-bridge', 'bodyweight-calf-raise'], tpl_up: ['face-pull', 'band-pull-apart', 'plank'].filter((id) => !!exerciseById(id)) } };
    expect(full.addedExercises!.tpl_legs).toHaveLength(MAX_ADDED_PER_TEMPLATE);
    // The legs are full: no pistol squat, also when another training has room (that one has no leg work).
    expect(proposals([LEGS, UPPER], { model: { addedExercises: { tpl_legs: full.addedExercises!.tpl_legs } } }).map((p) => p.ladderId)).toEqual(['l-sit']);
    const allFull: Model = { addedExercises: { tpl_legs: full.addedExercises!.tpl_legs, tpl_up: ['tibialis-raise', 'glute-bridge', 'bodyweight-calf-raise'] } };
    expect(proposals([LEGS, UPPER], { model: allFull })).toEqual([]);
    const goal = generalGoal();
    const view = generalReadinessFor(goal, [], TODAY, planStartSteps([LEGS, UPPER], allFull, TODAY));
    expect(view?.rows.find((r) => r.ladderId === 'pistol')?.line).toBe('Staat nog niet in je trainingen.');
    expect(view?.rows.find((r) => r.ladderId === 'l-sit')?.line).toBe('Staat nog niet in je trainingen.');
  });

  it('the single-leg squat goes first to a heavy leg day, even when a lighter training has more leg work', () => {
    const heavyProfile = { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'light', intensity: 'moderate' } as const;
    const lightProfile = { lowerBodyLoad: 'light', impact: 'light', eccentricLoad: 'none', intensity: 'moderate' } as const;
    const heavyLegs = { ...tpl('tpl_h', 'Zware benen', [['h1', 'Barbell Back Squat']]), baseStressProfile: heavyProfile } as SessionTemplate;
    const mixed = { ...tpl('tpl_m', 'Gemengd', [['m1', 'Walking Lunge'], ['m2', 'Leg Press'], ['m3', 'Barbell Romanian Deadlift']]), baseStressProfile: lightProfile } as SessionTemplate;
    const upper = { ...UPPER, baseStressProfile: lightProfile } as SessionTemplate;
    const [pistol, lsit] = proposals([mixed, heavyLegs, upper]);
    expect(pistol).toMatchObject({ ladderId: 'pistol', templateId: 'tpl_h' });
    // The L-sit goes anywhere but the heavy leg day.
    expect(lsit).toMatchObject({ ladderId: 'l-sit', templateId: 'tpl_up' });
    // Without a heavy leg day: the training with the most leg work.
    expect(proposals([mixed, { ...tpl('tpl_l', 'Licht', [['x1', 'Barbell Back Squat']]), baseStressProfile: lightProfile } as SessionTemplate, upper])[0].templateId).toBe('tpl_m');
    // A training you no longer do comes after a planned one, also when it is a heavy leg day.
    expect(proposals([mixed, heavyLegs, upper], { scheduled: new Set(['tpl_m', 'tpl_up']) })[0].templateId).toBe('tpl_m');
  });

  it('a planned training goes before a training you no longer do', () => {
    const old = tpl('tpl_old', 'Benen oud', [['o1', 'Barbell Back Squat'], ['o2', 'Leg Press'], ['o3', 'Walking Lunge']]);
    expect(proposals([old, LEGS, UPPER])[0].templateId).toBe('tpl_old');
    expect(proposals([old, LEGS, UPPER], { scheduled: new Set(['tpl_legs', 'tpl_up']) })[0].templateId).toBe('tpl_legs');
  });
});

describe('Akkoord, Liever niet and Ongedaan maken', () => {
  it('after Akkoord the step is the last exercise in that training and the proposal disappears; the row says Nog geen training gelogd.', () => {
    const [pistol] = proposals([LEGS, UPPER]);
    const after = withLadderAdded<Model>({}, pistol, IDS([LEGS, UPPER]));
    const slots = forgeSlotsFor(LEGS, after, TODAY);
    expect(slots[slots.length - 1]).toMatchObject({ id: 'plus:assisted-pistol-squat', exerciseName: 'Assisted Pistol Squat', sets: 3, reps: '5' });
    expect(ladderInTrainings('pistol', [LEGS, UPPER], (t) => forgeSlotsFor(t, after, TODAY))).toBe(true);
    expect(proposals([LEGS, UPPER], { model: after }).map((p) => p.ladderId)).toEqual(['l-sit']);
    const view = generalReadinessFor(generalGoal(), [], TODAY, planStartSteps([LEGS, UPPER], after, TODAY));
    expect(view?.rows.find((r) => r.ladderId === 'pistol')).toMatchObject({ inPlan: true, line: 'Nog geen training gelogd.' });
  });

  it('Liever niet does not let the proposal for that ladder come back, not on another step or another day either', () => {
    expect(proposals([LEGS, UPPER], { declined: ['pistol'] }).map((p) => p.ladderId)).toEqual(['l-sit']);
    const logs = [log(addDays(TODAY, -3), { 'box-pistol-squat': reps(5, 5, 5) })];
    expect(proposals([LEGS, UPPER], { declined: ['pistol'], logs, today: addDays(TODAY, 30) }).map((p) => p.ladderId)).toEqual(['l-sit']);
  });

  it('Ongedaan maken without anything in between: exactly what was there before Akkoord, also an earlier addition', () => {
    const before: Model = { addedExercises: { tpl_legs: ['tibialis-raise'], tpl_up: ['glute-bridge'] } };
    const [pistol] = proposals([LEGS, UPPER], { model: before });
    const after = withLadderAdded(before, pistol, IDS([LEGS, UPPER]));
    expect(after.addedExercises?.tpl_legs).toEqual(['tibialis-raise', 'assisted-pistol-squat']);
    expect(withLadderAddUndone(after, pistol, before)).toEqual(before);
    const empty = withLadderAdded<Model>({}, pistol, IDS([LEGS, UPPER]));
    expect(withLadderAddUndone(empty, pistol, {}).addedExercises).toBeUndefined();
  });

  it('Ongedaan maken removes only the added step: a change meanwhile in the same training stays', () => {
    const before: Model = { addedExercises: { tpl_legs: ['tibialis-raise'] } };
    const [pistol] = proposals([LEGS, UPPER], { model: before });
    const after = withLadderAdded(before, pistol, IDS([LEGS, UPPER]));
    // Meanwhile "Spieren voor de berg" adds an exercise, and in Forge you take the tibialis out.
    const between: Model = { addedExercises: { tpl_legs: ['assisted-pistol-squat', 'bodyweight-calf-raise'], tpl_up: ['glute-bridge'] } };
    expect(after.addedExercises?.tpl_legs).toContain('assisted-pistol-squat');
    expect(withLadderAddUndone(between, pistol, before).addedExercises).toEqual({ tpl_legs: ['bodyweight-calf-raise'], tpl_up: ['glute-bridge'] });
    // When the step was already there before Akkoord, undo does not take it away.
    const had: Model = { addedExercises: { tpl_legs: ['assisted-pistol-squat'] } };
    expect(withLadderAddUndone(had, pistol, had)).toEqual(had);
    // Already gone (taken out in Forge): nothing to do and no error.
    expect(withLadderAddUndone({ addedExercises: { tpl_legs: ['tibialis-raise'] } }, pistol, before).addedExercises).toEqual({ tpl_legs: ['tibialis-raise'] });
  });

  it('all or nothing: the old model does not change, and without room Akkoord writes nothing', () => {
    const model = Object.freeze({ enabled: true, addedExercises: Object.freeze({ tpl_legs: ['tibialis-raise'] }) }) as Model & { enabled: boolean };
    const [pistol] = proposals([LEGS, UPPER], { model });
    const next = withLadderAdded(model, pistol, IDS([LEGS, UPPER]));
    expect(model.addedExercises).toEqual({ tpl_legs: ['tibialis-raise'] });
    expect(next).toMatchObject({ enabled: true, addedExercises: { tpl_legs: ['tibialis-raise', 'assisted-pistol-squat'] } });
    // When the training is full by now, everything stays as it was.
    const full = { addedExercises: { tpl_legs: ['tibialis-raise', 'glute-bridge', 'bodyweight-calf-raise'] } };
    expect(withLadderAdded(full, pistol, IDS([LEGS, UPPER]))).toBe(full);
  });

  it('an error halfway on saving: one save, so failed and nothing half', async () => {
    expect(await saveWithLimit(() => Promise.reject(new Error('stuk')), 50)).toBe('failed');
    expect(await saveWithLimit(() => new Promise(() => undefined), 20)).toBe('failed');
    expect(await saveWithLimit(() => Promise.resolve(), 50)).toBe('done');
  });
});

describe('storage and planning', () => {
  it('an old back-up without the field reads as before and gets the proposal', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ strengthModel: { enabled: true, mountainMuscles: true } }, skipped);
    expect(skipped.n).toBe(0);
    const model = normalizeStrengthSettings(out?.strengthModel);
    expect(model?.addedExercises).toBeUndefined();
    const [pistol] = proposals([LEGS, UPPER], { model });
    expect(pistol.ladderId).toBe('pistol');
    // And with the field: a ladder step is kept when it is read in.
    const back = cleanSettings({ strengthModel: { addedExercises: { tpl_legs: ['assisted-pistol-squat'] } } }, skipped);
    expect(skipped.n).toBe(0);
    expect(back?.strengthModel?.addedExercises).toEqual({ tpl_legs: ['assisted-pistol-squat'] });
  });

  it('a ladder step starts as an addition on the lower limit of the step; other additions stay as they were', () => {
    expect(addedPrescription(exerciseById('assisted-pistol-squat')!)).toEqual({ sets: 3, reps: '5' });
    expect(addedPrescription(exerciseById('tuck-l-sit')!)).toEqual({ sets: 3, reps: '10s' });
    expect(addedPrescription(exerciseById('tibialis-raise')!)).toEqual({ sets: 3, reps: '15-20' });
    expect(addedPrescription(exerciseById('glute-bridge')!)).toEqual({ sets: 3, reps: '10-12' });
  });

  it('with the standard program: Benen A gets the single-leg squat, Akkoord does not touch templates', () => {
    const { templates } = buildDefaultProgramData();
    const frozen = JSON.stringify(templates);
    const ps = ladderAddProposals({ on: true, ladderIds: GENERAL_LADDER_IDS, logs: [], today: TODAY, templates, exercisesOf: (t) => forgeSlotsFor(t, {}, TODAY), canAdd: (id) => canAddExercise({}, id, IDS(templates)), scheduled: new Set(['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_bodyweight']) });
    expect(ps.find((p) => p.ladderId === 'pistol')?.templateId).toBe('tpl_lower_a');
    for (const p of ps) withLadderAdded({}, p, IDS(templates));
    expect(JSON.stringify(templates)).toBe(frozen);
  });
});

function generalGoal(): SkillGoal {
  return { id: 'g1', name: 'Algemeen sterk met eigen gewicht', ladderId: 'algemeen', targetStep: 1, createdAt: `${TODAY}T08:00:00.000Z`, updatedAt: `${TODAY}T08:00:00.000Z`, general: { ladderIds: [...GENERAL_LADDER_IDS], startDate: TODAY, baseline: {} } } as SkillGoal;
}
