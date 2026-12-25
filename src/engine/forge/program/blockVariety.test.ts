import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import type { InjuryNote } from '../../../models/injury';
import type { TrainingGoal } from '../../../models/goals';
import type { LeavePeriod } from '../../../models/leave';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { slotExerciseId } from '../../goals/stepSwaps';
import { withSwapsSet } from '../session/exerciseSwaps';
import { forgeSlotsFor } from '../session/forgeSlots';
import { eventDaysAhead, varietyChanges, varietyProposal, type VarietyInput } from './blockVariety';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';
import { weekFromRules, type WeekRulesInput } from './weekFromRules';

const TODAY = '2026-12-07';
const profile = resolveStrengthSettings(undefined).profile;
type Training = VarietyInput['trainings'][number];

// Each exercise by id; a star in front makes it a core exercise.
const training = (id: string, name: string, ids: string[]): Training => ({
  id, name, exercises: ids.map((raw, i): ExercisePrescription => ({ id: `${id}_${i}`, exerciseName: exerciseById(raw.replace('*', ''))!.name, sets: 3, reps: '8-12', priority: raw.startsWith('*') ? 'core' : 'accessory' })),
});
const logOf = (ids: string[], completedDate = '2026-11-20', templateId = 'other'): SessionLog => ({
  id: `log_${completedDate}_${ids[0]}`, templateId, type: 'strength', completedDate, completedAt: `${completedDate}T10:00:00.000Z`, variant: 'full', durationMinutes: 60,
  strengthData: ids.map((exerciseId) => ({ exerciseId, exerciseName: exerciseById(exerciseId)!.name, sets: [{ setNumber: 1, reps: 10, weightKg: 20 }] })),
}) as unknown as SessionLog;

const UPPER_A = training('ua', 'Upper A', ['*machine-chest-press', 'lat-pulldown', 'chest-supported-row', 'lateral-raise', 'rear-delt-fly']);
const LOWER_A = training('la', 'Lower A', ['*hack-squat', 'romanian-deadlift', 'seated-leg-curl', 'standing-calf-raise']);
const UPPER_B = training('ub', 'Upper B', ['*machine-chest-press', 'lat-pulldown', 'chest-supported-row', 'rear-delt-fly', 'dumbbell-curl']);
const KNOWN = logOf(['assisted-pull-up', 'seated-cable-row', 'face-pull']);
const run = (over: Partial<VarietyInput> = {}) => varietyProposal({ trainings: [UPPER_A, LOWER_A, UPPER_B], model: undefined, on: true, logs: [KNOWN], profile, injuries: [], eventDays: [], today: TODAY, ...over });
const pairs = (over: Partial<VarietyInput> = {}) => run(over).map((r) => `${r.templateId} ${r.from} > ${r.to}`);
const pain = (bodyPart: string): InjuryNote => ({ id: bodyPart, date: '2026-12-01', bodyPart, severity: 'moderate' }) as unknown as InjuryNote;

describe('other exercises for the new block', () => {
  it('the later training gets exercises of the same family that you know', () => {
    expect(pairs()).toEqual(['ub lat-pulldown > assisted-pull-up', 'ub chest-supported-row > seated-cable-row', 'ub rear-delt-fly > face-pull']);
  });

  it('nothing with the setting off, with one training, or when no two trainings look alike', () => {
    expect(pairs({ on: false })).toEqual([]);
    expect(pairs({ trainings: [UPPER_B] })).toEqual([]);
    expect(pairs({ trainings: [UPPER_A, LOWER_A] })).toEqual([]);
  });

  it('never a core exercise, a squat, a hinge or a step of a ladder', () => {
    const leg = ['leg-extension', 'hack-squat', 'romanian-deadlift', 'push-up'];
    const rows = pairs({ trainings: [training('a', 'A', ['*lat-pulldown', ...leg]), training('b', 'B', ['*lat-pulldown', ...leg])], logs: [logOf(['assisted-pull-up', 'leg-press', 'dumbbell-rdl', 'back-squat', 'incline-push-up', 'reverse-nordic-curl'])] });
    expect(rows.filter((r) => !r.includes('leg-extension'))).toEqual([]);
  });

  it('at most three, one per muscle, in turns over the later trainings', () => {
    const all = ['lat-pulldown', 'chest-supported-row', 'rear-delt-fly', 'dumbbell-curl', 'cable-fly', 'lateral-raise'];
    const rows = run({ trainings: [training('a', 'A', all), training('b', 'B', all), training('c', 'C', all)], logs: [logOf(['assisted-pull-up', 'seated-cable-row', 'machine-row', 'face-pull', 'pec-deck-fly', 'barbell-curl', 'machine-preacher-curl'])] });
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((r) => exerciseById(r.from)!.primary[0])).size).toBe(3);
    expect(rows.map((r) => r.templateId)).toEqual(['b', 'b', 'c']);
    expect(new Set(rows.map((r) => r.to)).size).toBe(3);
  });

  it('never an exercise that already stands in the block', () => {
    const other = training('ua', 'Upper A', ['*machine-chest-press', 'lat-pulldown', 'assisted-pull-up']);
    expect(pairs({ trainings: [other, UPPER_B] }).some((r) => r.endsWith('> assisted-pull-up'))).toBe(false);
  });

  it('what you never did only on equipment of this block, and nothing hard or without weight', () => {
    const rows = run({ logs: [] });
    const gear = new Set([UPPER_A, LOWER_A, UPPER_B].flatMap((t) => t.exercises!.map((s) => exerciseById(slotExerciseId(s)!)!.resistance)));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      const to = exerciseById(r.to)!;
      expect(gear.has(to.resistance), r.to).toBe(true);
      expect(['barbell', 'bodyweight', 'assisted_bodyweight']).not.toContain(to.resistance);
    }
    // A log from long ago is not known any more.
    expect(run({ logs: [{ ...KNOWN, completedDate: '2026-05-01' }] })).toEqual(rows);
  });

  it('not with an open complaint that one of both loads; a closed one does not count', () => {
    expect(pairs({ injuries: [pain('Schouder')] })).toEqual([]);
    expect(pairs({ injuries: [{ ...pain('Schouder'), resolvedDate: '2026-12-02' }] })).toHaveLength(3);
  });

  it('no new leg work in the three weeks before a race or a trek', () => {
    const legs = { trainings: [LOWER_A, training('lb', 'Lower B', ['*hack-squat', 'seated-leg-curl'])], logs: [logOf(['lying-leg-curl'])] };
    expect(pairs(legs)).toEqual(['lb seated-leg-curl > lying-leg-curl']);
    expect(pairs({ ...legs, eventDays: ['2026-12-28'] })).toEqual([]);
    expect(pairs({ ...legs, eventDays: ['2026-12-29'] })).toHaveLength(1);
  });

  it('counts the main goal, a trek of several days, a race in the plan and a trek in a holiday', () => {
    const goal = (over: Partial<TrainingGoal>): TrainingGoal => ({ id: 'g', title: 'Tocht', status: 'active', requirements: [], targetDate: '2026-12-17', ...over }) as unknown as TrainingGoal;
    const days = (over: Partial<Parameters<typeof eventDaysAhead>[0]>) => eventDaysAhead({ goals: [], planned: [], templates: [], leave: undefined, today: TODAY, ...over });
    expect(days({ goals: [goal({})] })).toContain('2026-12-17');
    expect(days({ goals: [goal({ status: 'completed' as TrainingGoal['status'] }), goal({ targetDate: undefined }), goal({ targetDate: '2026-12-01' })] })).toEqual([]);
    expect(days({ goals: [goal({ targetDate: '2026-12-05', requirements: [{ kind: 'eventDays', target: { amount: 5 } }] as unknown as TrainingGoal['requirements'] })] })).toEqual([TODAY]);
    const race = { id: 'race', name: 'Race', type: 'cardio', roles: ['race'] } as unknown as SessionTemplate;
    expect(days({ templates: [race], planned: [{ id: 'p', templateId: 'race', scheduledDate: '2026-12-20', status: 'planned' } as unknown as PlannedSession] })).toEqual(['2026-12-20']);
    expect(days({ leave: [{ id: 'l', kind: 'trek', startDate: '2026-12-18', endDate: '2026-12-19' } as unknown as LeavePeriod] })).toEqual(['2026-12-18']);
  });

  it('a block later it goes on from what stands there now, and can go back to the exercise of the template', () => {
    const changes = varietyChanges(run(), [], TODAY);
    const model = withSwapsSet<StrengthSettings>({}, changes);
    expect(forgeSlotsFor(UPPER_B, model, TODAY).map((s) => slotExerciseId(s))).toEqual(['machine-chest-press', 'assisted-pull-up', 'seated-cable-row', 'face-pull', 'dumbbell-curl']);
    // The first training now has another exercise, so the one of the template is free again.
    const next = run({ trainings: [training('ua', 'Upper A', ['single-arm-cable-lat-pulldown']), UPPER_B], model, logs: [logOf(['lat-pulldown'])], today: '2027-02-01' });
    expect(next).toMatchObject([{ base: 'lat-pulldown', from: 'assisted-pull-up', to: 'lat-pulldown' }]);
    const third = withSwapsSet(model, varietyChanges(next, [], '2027-02-01'));
    expect(slotExerciseId(forgeSlotsFor(UPPER_B, third, '2027-02-01')[1])).toBe('lat-pulldown');
    expect(slotExerciseId(forgeSlotsFor(UPPER_B, third, '2027-01-31')[1])).toBe('assisted-pull-up');
  });

  it('a training you already did today changes from tomorrow', () => {
    const days = varietyChanges(run(), [logOf(['lat-pulldown'], TODAY, 'ub')], TODAY).map((c) => c.since);
    expect(days).toEqual(['2026-12-08', '2026-12-08', '2026-12-08']);
  });

  it('every muscle keeps exactly its direct sets, for every block the rules make', () => {
    let changed = 0;
    const perMuscle = (trainings: readonly Training[], model: Parameters<typeof forgeSlotsFor>[1]) => {
      const out: Record<string, number> = {};
      for (const s of trainings.flatMap((t) => forgeSlotsFor(t, model, TODAY))) for (const m of exerciseById(slotExerciseId(s)!)?.primary ?? []) out[m] = (out[m] ?? 0) + s.sets;
      return out;
    };
    for (const days of [2, 3, 4, 5]) for (const minutes of [45, 60, 90]) for (const aim of ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const) for (const levels of [{}, { rug: 'meer' }, { borst: 'meer', armen: 'meer' }] as WeekRulesInput['levels'][]) {
      const trainings: Training[] = weekFromRules({ days, minutes, aim, levels }).days.map((d, i) => ({ id: `t${i}`, name: `T${i}`, exercises: d.slots.map((s, j) => ({ ...s, id: `t${i}_${j}` })) }) as SessionTemplate);
      const rows = run({ trainings, logs: [] });
      const model = withSwapsSet({}, varietyChanges(rows, [], TODAY));
      expect(perMuscle(trainings, model)).toEqual(perMuscle(trainings, undefined));
      changed += rows.length;
    }
    expect(changed).toBeGreaterThan(50);
  });
});
