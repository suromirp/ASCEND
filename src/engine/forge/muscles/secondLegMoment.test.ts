import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../../models/goals';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { mountainMuscleProposal, muscleNoticeText, type MuscleProposalInput } from './mountainMuscles';

// A made-up runner: two upper body trainings and one leg day beside two hard runs, and the leg day often drops out.
const TODAY = '2026-11-02';
const WEEKS = [1, 2, 3, 4].map((n) => addDays(TODAY, -7 * n));
const slot = (id: string, name: string): ExercisePrescription => ({ id, exerciseName: name, sets: 3, reps: '8-10', priority: 'core' });
const tpl = (id: string, name: string, over: Partial<SessionTemplate>): SessionTemplate => ({ id, name, type: 'strength', exercises: [], durationVariants: { full: 60 }, ...over }) as unknown as SessionTemplate;
const stress = (lowerBodyLoad: 'none' | 'heavy') => ({ lowerBodyLoad, impact: 'none', eccentricLoad: 'none', intensity: 'moderate', upperBodyLoad: 'none', cardioLoad: 'none' }) as SessionTemplate['baseStressProfile'];
const upperA = tpl('ua', 'Upper A', { exercises: [slot('ex1', 'Barbell Bench Press')], baseStressProfile: stress('none') });
const upperB = tpl('ub', 'Upper B', { exercises: [slot('ex1', 'Barbell Bench Press')], baseStressProfile: stress('none') });
const lower = tpl('lo', 'Lower A', { exercises: [slot('ex8', 'Barbell Back Squat')], baseStressProfile: stress('heavy') });
const hard = tpl('int', 'Intervallen', { type: 'intervals' as SessionTemplate['type'], baseStressProfile: stress('heavy') });
const race = tpl('race', 'Wedstrijd', { type: 'intervals' as SessionTemplate['type'], roles: ['race'], baseStressProfile: stress('heavy') } as Partial<SessionTemplate>);

const ps = (templateId: string, date: string, status: PlannedSession['status'] = 'planned'): PlannedSession => ({ id: `${templateId}-${date}`, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status, order: 0 });
// Monday Upper A with intervals on Tuesday, Wednesday Upper B, Friday the leg day.
const week = (monday: string) => [ps('ua', monday), ps('int', addDays(monday, 1)), ps('ub', addDays(monday, 2)), ps('lo', addDays(monday, 4))];
const log = (templateId: string, date: string, exerciseId: string, exerciseName: string): SessionLog => ({
  id: `l-${templateId}-${date}`, templateId, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual',
  strengthData: [{ exerciseId, exerciseName, sets: Array.from({ length: 4 }, () => ({ reps: 8, weightKg: 60, rir: 2 })) }],
});
const bench = (monday: string) => log('ua', monday, 'bench-press', 'Barbell Bench Press');
const squat = (monday: string, day = 4) => log('lo', addDays(monday, day), 'back-squat', 'Barbell Back Squat');
const running = { id: 'g', name: '10 km', status: 'active', kind: 'run_race', requirements: [], createdAt: '', updatedAt: '' } as unknown as TrainingGoal;

const input = (over: Partial<MuscleProposalInput> = {}): MuscleProposalInput => ({
  on: true, weekStart: WEEKS[0], today: TODAY,
  logs: [...WEEKS.map(bench), squat(WEEKS[0]), squat(WEEKS[2])],
  goals: [running], milestones: new Set(['g']),
  templates: [upperA, upperB, lower, hard, race],
  exercisesOf: (t) => t.exercises ?? [],
  profile: { barsKg: [20] },
  planned: [...WEEKS, TODAY, addDays(TODAY, 7)].flatMap(week),
  ...over,
});

describe('a second leg moment when the one leg day often does not happen', () => {
  it('two of the four weeks missed: one single-leg exercise in the upper training that has no hard run after it', () => {
    const p = mountainMuscleProposal(input())!;
    expect(p).toMatchObject({ muscle: 'legs', templateId: 'ub', exerciseId: 'step-up', missed: 2, weeks: 4 });
    const text = muscleNoticeText(p);
    expect(text.heading).toBe('Tweede beenmoment');
    expect(text.why).toBe('Je beendag ging in 2 van de laatste 4 weken niet door. Zo krijgen je benen elke week iets.');
    expect(text.after).toContain('Upper B');
  });

  it('one week missed, or a leg day you did on another day, gives nothing', () => {
    expect(mountainMuscleProposal(input({ logs: [...WEEKS.map(bench), ...WEEKS.slice(1).map((w) => squat(w))] }))).toBeNull();
    expect(mountainMuscleProposal(input({ logs: [...WEEKS.map(bench), squat(WEEKS[0]), squat(WEEKS[1], 6), squat(WEEKS[2], 5)] }))).toBeNull();
  });

  it('a week without a leg day in the planning, or without strength work, does not count as missed', () => {
    const planned = [...WEEKS, TODAY].flatMap(week).filter((s) => !(s.templateId === 'lo' && s.scheduledDate < WEEKS[2]));
    expect(mountainMuscleProposal(input({ planned, logs: [...WEEKS.map(bench), squat(WEEKS[0]), squat(WEEKS[2])] }))).toBeNull();
    expect(mountainMuscleProposal(input({ logs: [bench(WEEKS[0]), bench(WEEKS[1]), squat(WEEKS[0])] }))).toBeNull();
  });

  it('a leg day with a log is done, whatever the log holds', () => {
    const done = (monday: string, sets: { reps: number; weightKg: number; rir?: number }[], name = 'Barbell Back Squat', exerciseId = 'back-squat'): SessionLog => ({
      ...squat(monday), plannedSessionId: `lo-${addDays(monday, 4)}`, strengthData: sets.length > 0 ? [{ exerciseId, exerciseName: name, sets }] : [],
    });
    const four = (rir: number) => [1, 2, 3, 4].map(() => ({ reps: 8, weightKg: 60, rir }));
    const logsWith = (make: (monday: string) => SessionLog) => [...WEEKS.map(bench), ...WEEKS.map(make)];
    expect(mountainMuscleProposal(input({ logs: logsWith((w) => done(w, [])) }))).toBeNull();
    expect(mountainMuscleProposal(input({ logs: logsWith((w) => done(w, four(2), 'Eigen beenoefening', 'eigen-been')) }))).toBeNull();
    expect(mountainMuscleProposal(input({ logs: logsWith((w) => done(w, four(5))) }))).toBeNull();
    // Glutes are leg work too, also in another training.
    expect(mountainMuscleProposal(input({ logs: logsWith((w) => log('ub', addDays(w, 2), 'hip-thrust', 'Hip Thrust')) }))).toBeNull();
    // Swapped to another template in the planning: the log still points at the planned leg day.
    expect(mountainMuscleProposal(input({ logs: logsWith((w) => ({ ...done(w, []), templateId: 'ub' })) }))).toBeNull();
  });

  it('a Sunday leg day done on Monday counts for the week it was planned in', () => {
    const planned = [...WEEKS, TODAY].flatMap(week).map((s) => (s.templateId === 'lo' ? { ...s, scheduledDate: addDays(mondayOfWeek(s.scheduledDate), 6) } : s));
    const late = (monday: string): SessionLog => ({ ...squat(monday, 7), plannedSessionId: `lo-${addDays(monday, 4)}` });
    const logs = [...WEEKS.map(bench), squat(WEEKS[3], 6), late(WEEKS[2]), late(WEEKS[0])].map((l) => (l.completedDate >= TODAY ? { ...l, completedDate: addDays(TODAY, -1) } : l));
    expect(mountainMuscleProposal(input({ planned, logs: [...logs, late(WEEKS[1])] }))).toBeNull();
    // The same logs without the link leave two weeks without a leg day.
    expect(mountainMuscleProposal(input({ planned, logs: [...WEEKS.map(bench), squat(WEEKS[3], 6), squat(WEEKS[2], 7)] }))).toMatchObject({ muscle: 'legs', missed: 2 });
  });

  it('a skipped leg day counts as missed, though it is not planned any more', () => {
    const planned = [...WEEKS, TODAY].flatMap(week).map((s) => (s.templateId === 'lo' && s.scheduledDate < TODAY ? { ...s, status: 'skipped' as const } : s));
    expect(mountainMuscleProposal(input({ planned }))).toMatchObject({ muscle: 'legs' });
  });

  it('quiet with two leg days, right before a race, with a painful knee, without room, and after Liever niet', () => {
    const secondLeg = tpl('lb', 'Lower B', { exercises: [slot('ex8', 'Barbell Back Squat')], baseStressProfile: stress('heavy') });
    expect(mountainMuscleProposal(input({ templates: [upperA, upperB, lower, secondLeg, hard], planned: [...input().planned!, ps('lb', addDays(TODAY, 6))] }))).toBeNull();
    expect(mountainMuscleProposal(input({ planned: [...input().planned!, ps('race', addDays(TODAY, 20))] }))).toBeNull();
    expect(mountainMuscleProposal(input({ injuries: [{ id: 'i', date: WEEKS[0], bodyPart: 'Linkerknie', severity: 'mild', createdAt: '' } as never] }))).toBeNull();
    expect(mountainMuscleProposal(input({ canAdd: () => false }))).toBeNull();
    expect(mountainMuscleProposal(input({ declined: [{ muscle: 'legs', weekStart: addDays(TODAY, -14) }] }))).toBeNull();
    expect(mountainMuscleProposal(input({ on: false }))).toBeNull();
  });

  it('no upper training without a hard day after it: no proposal instead of a bad place', () => {
    const planned = [...input().planned!, ps('int', addDays(TODAY, 3))];
    expect(mountainMuscleProposal(input({ planned }))).toBeNull();
  });

  it('after Akkoord the exercise is in the plan and the proposal is gone', () => {
    const withStep = { ...upperB, exercises: [...upperB.exercises!, slot('plus:step-up', 'Step-Up')] };
    expect(mountainMuscleProposal(input({ templates: [upperA, withStep, lower, hard] }))).toBeNull();
  });
});
