import { buildDefaultProgramData } from '../../data/defaultProgram';
import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../data/exercises';
import { SKILL_LADDERS, skillLadderById, type SkillLadder } from '../../data/skillLadders';
import type { SessionLog } from '../../models/training';
import type { SetLog } from '../../models/sessionMeasures';
import type { SkillGoal, SkillGoalStore, SkillStepProgress } from '../../models/skillGoals';
import { buildSkillGoal, clearedSkillSteps, freeTargetStep, takenSkillSteps, defaultTargetStep, planStartSteps, liveSkillGoals, mergeSkillStores, newSkillStepProgress, skillStepMilestones, SKILL_LADDER_CHOICES, skillStepName } from './skillGoal';
import { skillReadinessFor } from './goalReadinessFor';
import { ladderState } from './skillLadder';

// Only the fields that the engine reads.
let n = 0;
function log(date: string, sets: Record<string, SetLog[]>): SessionLog {
  n += 1;
  return {
    id: `log_${n}`, templateId: 'tpl_test', type: 'strength', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
    strengthData: Object.entries(sets).map(([exerciseId, s]) => ({ exerciseId, exerciseName: exerciseId, sets: s })),
  };
}
const reps = (...r: number[]): SetLog[] => r.map((x) => ({ reps: x }));
const pull = skillLadderById('pull-up')!;
const push = skillLadderById('push-up')!;
const TODAY = '2026-11-09';

const goal = (over: Partial<SkillGoal> = {}): SkillGoal => ({ id: 'skill_1', name: 'Pull-Up', ladderId: 'pull-up', targetStep: 4, createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z', ...over });
let ids = 0;
const newId = () => `progress_${++ids}`;

describe('the milestones of a skill (skillStep)', () => {
  it('one per ladder step up to and including the goal step', () => {
    const m = skillStepMilestones(goal());
    expect(m.map((x) => x.step)).toEqual([1, 2, 3, 4]);
    expect(m.every((x) => x.kind === 'skillStep' && x.ladderId === 'pull-up')).toBe(true);
    expect(m[3].exerciseId).toBe('pull-up');
  });

  it('an unknown ladder has none, a goal step above the ladder stops at the last step', () => {
    expect(skillStepMilestones(goal({ ladderId: 'planche' }))).toEqual([]);
    expect(skillStepMilestones(goal({ targetStep: 99 }))).toHaveLength(pull.steps.length);
  });
});

describe('reached steps from the logs', () => {
  it('the test on a step, or the lower end of a heavier step, reaches the steps below', () => {
    const logs = [log('2026-11-02', { 'negative-chin-up': reps(5, 5, 5) })];
    const cleared = clearedSkillSteps(pull, logs, TODAY);
    expect([...cleared.keys()]).toEqual([1, 2]);
    expect(cleared.get(1)).toBe('2026-11-02');
    const later = [...logs, log('2026-11-05', { 'negative-chin-up': reps(8, 8, 8) })];
    expect(clearedSkillSteps(pull, later, TODAY).get(3)).toBe('2026-11-05');
  });

  it('a log from after today does not count; a training of today does (the day itself)', () => {
    const logs = [log('2026-11-10', { 'pull-up': reps(8, 8, 8) })];
    expect(clearedSkillSteps(pull, logs, TODAY).size).toBe(0);
    expect(clearedSkillSteps(pull, [log(TODAY, { 'pull-up': reps(8, 8, 8) })], TODAY).get(4)).toBe(TODAY);
  });

  it('around midnight: the same training only counts from its own day', () => {
    const logs = [log('2026-11-09', { 'pull-up': reps(8, 8, 8) })];
    // The day before the session, and then the day itself.
    expect(clearedSkillSteps(pull, logs, '2026-11-08').size).toBe(0);
    expect(clearedSkillSteps(pull, logs, '2026-11-09').size).toBe(4);
  });

  it('only reads the logs: nothing changes on them', () => {
    const logs = [log('2026-11-02', { 'pull-up': reps(8, 8, 8) })];
    const before = JSON.stringify(logs);
    clearedSkillSteps(pull, logs, TODAY);
    newSkillStepProgress({ goals: [goal()], progress: [] }, logs, TODAY, newId);
    skillReadinessFor(goal(), logs, TODAY, []);
    expect(JSON.stringify(logs)).toBe(before);
  });
});

describe('newSkillStepProgress: only adding', () => {
  it('writes a row per reached step that has none yet, with the day of the training', () => {
    const logs = [log('2026-11-02', { 'negative-chin-up': reps(5, 5, 5) })];
    const rows = newSkillStepProgress({ goals: [goal()], progress: [] }, logs, TODAY, newId);
    expect(rows.map((r) => [r.step, r.clearedDate, r.exerciseId])).toEqual([[1, '2026-11-02', 'dead-hang'], [2, '2026-11-02', 'scapular-pull-up']]);
  });

  it('a step with a row never gets a second, not even with another day', () => {
    const kept: SkillStepProgress = { id: 'p_old', goalId: 'skill_1', ladderId: 'pull-up', step: 1, exerciseId: 'dead-hang', clearedDate: '2026-10-01' };
    const logs = [log('2026-11-02', { 'negative-chin-up': reps(5, 5, 5) })];
    const rows = newSkillStepProgress({ goals: [goal()], progress: [kept] }, logs, TODAY, newId);
    expect(rows.map((r) => r.step)).toEqual([2]);
  });

  it('a removed goal or an unknown ladder gets nothing', () => {
    const logs = [log('2026-11-02', { 'pull-up': reps(8, 8, 8) })];
    expect(newSkillStepProgress({ goals: [goal({ removedAt: '2026-11-03T00:00:00.000Z' })], progress: [] }, logs, TODAY, newId)).toEqual([]);
    expect(newSkillStepProgress({ goals: [goal({ ladderId: 'planche' })], progress: [] }, logs, TODAY, newId)).toEqual([]);
    expect(liveSkillGoals({ goals: [goal({ ladderId: 'planche' }), goal({ id: 'b' })], progress: [] }).map((g) => g.id)).toEqual(['b']);
  });
});

describe('skillReadinessFor: the staircase, the work and one dry line', () => {
  it('without training: the first step and one line, no percentage', () => {
    const r = skillReadinessFor(goal(), [], TODAY, [])!;
    expect(r.steps.map((s) => s.status)).toEqual(['current', 'ahead', 'ahead', 'ahead']);
    expect(r.steps[3].target).toBe(true);
    expect(r.line).toBe('Nog geen training op deze ladder.');
    expect(r.work).toBe('Begin bij Dead Hang. Toets: 3 keer 30 seconden.');
    expect(r).not.toHaveProperty('percent');
    // Not started yet: no next step under the dots, because the line already says it.
    expect(r).not.toHaveProperty('nextName');
  });

  it('a lighter proposal: no next step below the dots, the line says the lighter step', () => {
    const miss = { 'incline-push-up': reps(6, 6, 6), 'push-up': reps(3, 3, 3) };
    const g = goal({ ladderId: 'push-up', targetStep: 6, name: 'Push-up' });
    const r = skillReadinessFor(g, [log('2026-11-02', miss), log('2026-11-04', miss), log('2026-11-06', miss)], TODAY, [])!;
    expect(r.line).toBe('Drie trainingen onder de onderkant. Lichtere stap: Incline Push-Up.');
    expect(r).not.toHaveProperty('nextName');
  });

  it('halfway: reached steps, the step you work on and how many steps remain', () => {
    const r = skillReadinessFor(goal(), [log('2026-11-02', { 'scapular-pull-up': reps(6, 6, 6) })], TODAY, [])!;
    expect(r.steps.map((s) => s.status)).toEqual(['cleared', 'current', 'ahead', 'ahead']);
    expect(r.work).toBe('Nu: Scapular Pull-Up. Toets: 3 keer 8.');
    expect(r.line).toBe('Nog 3 stappen tot Pull-Up.');
    // Under the dots: the step after the one you work on.
    expect(r.nextName).toBe('Negative Chin-Up');
  });

  it('test reached: says the next step, like Forge', () => {
    const r = skillReadinessFor(goal(), [log('2026-11-02', { 'scapular-pull-up': reps(8, 8, 8) })], TODAY, [])!;
    expect(r.line).toBe('Toets gehaald. Volgende stap: Negative Chin-Up.');
    expect(r.nextName).toBe('Negative Chin-Up');
  });

  it('goal step reached: the day, and the step with extra weight names the kilos', () => {
    const r = skillReadinessFor(goal(), [log('2026-11-02', { 'pull-up': reps(8, 8, 8) })], TODAY, [])!;
    expect(r.reached).toBe(true);
    expect(r).not.toHaveProperty('nextName');
    expect(r.line).toBe('Doelstap gehaald op 2 nov.');
    expect(r.work).toBe('Nu: Pull-Up. Toets: 3 keer 8.');
    const sets = [6, 6, 6].map((r) => ({ reps: r, weightKg: 2.5 }));
    const top = skillReadinessFor(goal({ targetStep: 5 }), [log('2026-11-02', { 'weighted-pull-up': sets })], TODAY, [])!;
    expect(top.line).toBe('Je werkt aan je doelstap.');
    expect(top.work).toBe('Nu: Pull-Up With Added Weight. Toets: 3 keer 8 met 2,5 kg erbij.');
  });

  it('a reached step stays reached when the logs later read differently (other test, other ladder)', () => {
    // A stored row stands, while the logs of now say the step is not reached, for example because the test became
    // stricter.
    const kept: SkillStepProgress[] = [1, 2, 3].map((step) => ({ id: `p${step}`, goalId: 'skill_1', ladderId: 'pull-up', step, exerciseId: pull.steps[step - 1].exerciseId, clearedDate: '2026-09-01' }));
    const r = skillReadinessFor(goal(), [], TODAY, kept)!;
    expect(r.steps.map((s) => s.status)).toEqual(['cleared', 'cleared', 'cleared', 'current']);
    expect(r.steps[0].clearedDate).toBe('2026-09-01');
    // Without a training in the logs the ladder and the work say the same: begin at the first open step.
    expect(r.work).toBe('Begin bij Pull-Up. Toets: 3 keer 8.');
    expect(r.line).toBe('Je werkt aan je doelstap.');
    // A ladder with one step fewer: what was reached stays reached, and the target step does not shift.
    const shorter: SkillLadder = { ...pull, steps: pull.steps.filter((s) => s.exerciseId !== 'scapular-pull-up') };
    expect(clearedSkillSteps(shorter, [], TODAY).size).toBe(0);
    expect(skillReadinessFor(goal(), [], TODAY, kept)!.steps.filter((s) => s.status === 'cleared')).toHaveLength(3);
  });

  it('after Stap lichter or a stricter test: reached stays reached on the staircase, the work follows your last training', () => {
    const kept: SkillStepProgress[] = [1, 2, 3].map((step) => ({ id: `p${step}`, goalId: 'skill_1', ladderId: 'pull-up', step, exerciseId: pull.steps[step - 1].exerciseId, clearedDate: '2026-10-01' }));
    // The latest training is on step 2 again.
    const r = skillReadinessFor(goal(), [log('2026-11-05', { 'scapular-pull-up': reps(6, 6, 6) })], TODAY, kept)!;
    expect(r.steps.map((s) => s.status)).toEqual(['cleared', 'cleared', 'cleared', 'current']);
    expect(r.current).toBe(2);
    expect(r.work).toBe('Nu: Scapular Pull-Up. Toets: 3 keer 8.');
    expect(r.line).toBe('Je werkt aan je doelstap.');
  });

  it('an unknown ladder gives nothing instead of an error', () => {
    expect(skillReadinessFor(goal({ ladderId: 'planche' }), [], TODAY, [])).toBeUndefined();
  });
});

describe('making a goal and the default goal step', () => {
  it('the step above your current, or the first step without training', () => {
    expect(defaultTargetStep(pull, { current: null })).toBe(1);
    const state = ladderState(push, [log('2026-11-02', { 'push-up': reps(6, 6, 6) })], TODAY);
    expect(defaultTargetStep(push, state)).toBe(5);
    expect(defaultTargetStep(push, { current: 7 })).toBe(7);
  });

  it('the name is that of the step; a step or ladder that does not exist gives nothing', () => {
    expect(buildSkillGoal({ id: 'g', now: 'x', ladderId: 'pull-up', targetStep: 4 })).toMatchObject({ name: 'Pull-Up', ladderId: 'pull-up', targetStep: 4 });
    expect(buildSkillGoal({ id: 'g', now: 'x', ladderId: 'pull-up', targetStep: 6 })).toBeUndefined();
    expect(buildSkillGoal({ id: 'g', now: 'x', ladderId: 'pull-up', targetStep: 0 })).toBeUndefined();
    expect(buildSkillGoal({ id: 'g', now: 'x', ladderId: 'planche', targetStep: 1 })).toBeUndefined();
  });
});

describe('a second goal with the same ladder and goal step', () => {
  it('the step is taken; the sheet proposes the first free step', () => {
    const store: SkillGoalStore = { goals: [goal(), goal({ id: 'weg', targetStep: 5, removedAt: '2026-11-02T00:00:00.000Z' })], progress: [] };
    const taken = takenSkillSteps(store);
    expect([...taken]).toEqual(['pull-up|4']);
    expect(freeTargetStep(pull, 4, taken)).toBe(5);
    expect(freeTargetStep(pull, 3, taken)).toBe(3);
    const full = new Set(pull.steps.map((_, i) => `pull-up|${i + 1}`));
    expect(freeTargetStep(pull, 2, full)).toBeUndefined();
    expect(freeTargetStep(pull, 5, new Set(['pull-up|5']))).toBe(4);
  });
});

describe('mergeSkillStores', () => {
  const row = (id: string, step: number, goalId = 'skill_1'): SkillStepProgress => ({ id, goalId, ladderId: 'pull-up', step, exerciseId: 'x', clearedDate: '2026-11-01' });
  it('reached steps never go away and a step gets no second row', () => {
    const current: SkillGoalStore = { goals: [goal()], progress: [row('a', 1)] };
    const incoming: SkillGoalStore = { goals: [goal({ name: 'Ander' })], progress: [row('b', 1), row('c', 2)] };
    for (const replace of [true, false]) {
      const merged = mergeSkillStores(current, incoming, replace);
      expect(merged.progress.map((p) => p.id)).toEqual(['a', 'c']);
    }
    expect(mergeSkillStores(current, incoming, true).goals[0].name).toBe('Ander');
    expect(mergeSkillStores(current, incoming, false).goals[0].name).toBe('Pull-Up');
  });
});

describe('a skill does not steer the planning', () => {
  const ENGINE = import.meta.glob<string>(['/src/engine/**/*.ts', '!/src/engine/**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
  it('only skillGoal.ts and goalReadinessFor.ts know the model; the planner, mainGoal and goalConflicts do not', () => {
    const users = Object.entries(ENGINE).filter(([, src]) => src.includes('models/skillGoals') || /from '\.\.?\/([^']*\/)?skillGoal'/.test(src)).map(([p]) => p).sort();
    expect(users).toEqual(['/src/engine/goals/goalReadinessFor.ts', '/src/engine/goals/skillGoal.ts']);
  });
});

describe('the other ladders as skill', () => {
  it('every ladder can be chosen, with a milestone per step up to the last', () => {
    for (const l of SKILL_LADDERS) {
      const last = l.steps.length;
      const g = buildSkillGoal({ id: `skill_${l.id}`, now: '2026-11-01T08:00:00.000Z', ladderId: l.id, targetStep: last });
      expect(g, l.id).toBeDefined();
      expect(skillStepMilestones(g!).map((x) => x.step), l.id).toEqual(l.steps.map((_, i) => i + 1));
      expect(buildSkillGoal({ id: 'x', now: '2026-11-01T08:00:00.000Z', ladderId: l.id, targetStep: last + 1 }), l.id).toBeUndefined();
    }
    expect(SKILL_LADDER_CHOICES.map((c) => c.id)).toEqual(SKILL_LADDERS.map((l) => l.id));
    expect(SKILL_LADDER_CHOICES.map((c) => c.name)).toEqual(['Push-up', 'Optrekken', 'Dip', 'Squat op één been', 'Handstand', 'Handstand push-up', 'L-sit', 'Front lever', 'Muscle-up']);
  });
  it('the name of a step is the name of its exercise, in every ladder', () => {
    for (const l of SKILL_LADDERS) l.steps.forEach((s, i) => expect(skillStepName(l, i + 1), s.exerciseId).toBe(exerciseById(s.exerciseId)!.name));
  });
  it('a hold counts in the state of the goal: the L-sit on step 2 gives step 3 as next', () => {
    const l = skillLadderById('l-sit')!;
    const logs = [log('2026-11-05', { 'one-leg-l-sit': [{ reps: 1, seconds: 30 }, { reps: 1, seconds: 30 }, { reps: 1, seconds: 31 }] })];
    expect(ladderState(l, logs, TODAY)).toMatchObject({ current: 2, passed: true, proposal: { kind: 'harder', step: 3, exerciseId: 'l-sit' } });
  });
});

describe('planStartSteps', () => {
  it('a ladder without logs starts at the step your plan is already on', () => {
    const { templates } = buildDefaultProgramData();
    const model = { stepSwaps: { tpl_bodyweight: { bw3: { from: 'push-up', to: 'decline-push-up' } } } };
    const starts = planStartSteps(templates, model, '2026-11-20');
    const push = skillLadderById('push-up')!;
    expect(starts.get('push-up')).toBeGreaterThan(0);
    const start = starts.get('push-up')!;
    expect(defaultTargetStep(push, { current: null }, start)).toBe(Math.min(start + 1, push.steps.length));
    expect(defaultTargetStep(push, { current: null })).toBe(1);
    expect(defaultTargetStep(push, { current: 2 }, start)).toBe(3);
  });
});
