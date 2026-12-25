import { describe, it, expect, beforeEach } from 'vitest';
import { GoalMilestonesRepo, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { RoutePlanRepo } from '../route/routePlan';
import { migrateGoalKinds } from './goalMigration';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { migrateTrainingGoal, migrateTrainingGoals, priorityFromPlanRole, readGoalDetails, readGoalKind, readGoalPriority, routePlanUsesTent } from '../core/migrations';
import type { GoalMilestone, GoalRequirement, TrainingGoal } from '../../models/goals';
import { computeMainGoalReadiness } from '../../engine/goals/gr5Readiness';
import { computeGoalReadiness } from '../../engine/goals/goalReadiness';

const req = (kind: GoalRequirement['kind'], amount: number, unit: string, scope: GoalRequirement['scope'], discipline?: string): GoalRequirement => ({
  id: `${kind}-${scope}`, kind, scope, target: { amount, unit } as GoalRequirement['target'], ...(discipline ? { discipline } : {}),
});
const NOW = '2026-09-01T00:00:00.000Z';
const trekGoal: TrainingGoal = {
  id: 'goal_trek', name: 'Tocht door de bergen', status: 'active', targetDate: '2027-07-01', createdAt: NOW, updatedAt: NOW,
  execution: 'stages',
  requirements: [
    req('distance', 600, 'km', 'TOTAL_EVENT', 'hiking'), req('elevationGain', 30000, 'm', 'TOTAL_EVENT'), req('elevationLoss', 28000, 'm', 'TOTAL_EVENT'),
    req('eventDays', 30, 'days', 'TOTAL_EVENT', 'hiking'), req('packWeight', 14, 'kg', 'SINGLE_EVENT'), req('consecutiveDays', 6, 'days', 'CONSECUTIVE_DAYS'),
  ],
};
const raceGoal = (id: string, planRole?: TrainingGoal['planRole']): TrainingGoal => ({
  id, name: 'Wedstrijd', status: 'active', targetDate: '2027-03-14', createdAt: NOW, updatedAt: NOW,
  requirements: [req('distance', 21.1, 'km', 'SINGLE_EVENT', 'running'), req('targetTime', 110, 'min', 'SINGLE_EVENT', 'running')],
  ...(planRole ? { planRole } : {}),
});
const followGoal: TrainingGoal = { id: 'goal_follow', name: 'Eigen doel', status: 'active', targetDate: '2027-05-01', createdAt: NOW, updatedAt: NOW, requirements: [], planRole: 'track' };

describe('kind, data and importance of a goal', () => {
  it('the main goal with milestones becomes a trek with huts, with the current numbers and priority top', () => {
    const next = migrateTrainingGoal(trekGoal, { isMain: true, tent: false });
    expect(next.kind).toBe('trek_hut');
    expect(next.priority).toBe('top');
    expect(next.details).toEqual({ shelter: 'hut', distanceKm: 600, gainM: 30000, lossM: 28000, days: 30, packKg: 14, homeDaysInRow: 2 });
    // Nothing else is touched.
    expect(next.requirements).toBe(trekGoal.requirements);
    expect(next.targetDate).toBe('2027-07-01');
    expect(next.updatedAt).toBe(NOW);
  });

  it('with a chosen night in tent or bivouac it becomes a trek with tent', () => {
    expect(migrateTrainingGoal(trekGoal, { isMain: true, tent: true }).kind).toBe('trek_tent');
    expect(routePlanUsesTent({ choices: { a: { sleep: 'gite' }, b: { sleep: 'bivak' } } })).toBe(true);
    expect(routePlanUsesTent({ choices: { a: { sleep: 'tent' } } })).toBe(true);
    expect(routePlanUsesTent({ choices: { a: { sleep: 'gite' }, b: {} } })).toBe(false);
    expect(routePlanUsesTent({ choices: {} })).toBe(false);
    expect(routePlanUsesTent(null)).toBe(false);
    expect(routePlanUsesTent({ choices: null as never })).toBe(false);
  });

  it('a running goal becomes run_race, with the importance from planRole', () => {
    const main = migrateTrainingGoal(raceGoal('a', 'main'), { isMain: false, tent: false });
    expect(main).toMatchObject({ kind: 'run_race', priority: 'top', planRole: 'main' });
    expect(main.details).toEqual({ variant: 'half', distanceKm: 21.1, targetMinutes: 110 });
    expect(migrateTrainingGoal(raceGoal('b', 'secondary'), { isMain: false, tent: false }).priority).toBe('voortop');
    expect(migrateTrainingGoal(raceGoal('c', 'track'), { isMain: false, tent: false }).priority).toBe('verkenning');
    // Without a role the planning already read another race as a goal on the way.
    expect(migrateTrainingGoal(raceGoal('d'), { isMain: false, tent: false }).priority).toBe('voortop');
  });

  it('"alleen volgen" no longer exists: it becomes exploration, without kind', () => {
    const next = migrateTrainingGoal(followGoal, { isMain: false, tent: false });
    expect(next.priority).toBe('verkenning');
    expect(next.kind).toBeUndefined();
    expect(next.planRole).toBe('track');
  });

  it('is idempotent and keeps the order of the fields, so start-up rewrites nothing', () => {
    const once = migrateTrainingGoal(trekGoal, { isMain: true, tent: false });
    const twice = migrateTrainingGoal(once, { isMain: true, tent: false });
    expect(JSON.stringify(twice)).toBe(JSON.stringify(once));
    const again = migrateTrainingGoal(once, { isMain: true, tent: true });
    // An existing kind is not converted.
    expect(again.kind).toBe('trek_hut');
  });

  it('reads old and broken fields defensively', () => {
    expect(readGoalKind('trail')).toBe('trail');
    expect(readGoalKind('onzin')).toBeUndefined();
    expect(readGoalKind(5)).toBeUndefined();
    expect(readGoalPriority('voortop')).toBe('voortop');
    expect(readGoalPriority('main')).toBeUndefined();
    expect(priorityFromPlanRole('main')).toBe('top');
    expect(priorityFromPlanRole('rommel')).toBeUndefined();
    expect(readGoalDetails(null)).toBeUndefined();
    expect(readGoalDetails([1, 2])).toBeUndefined();
    expect(readGoalDetails({ distanceKm: -3, gainM: 'veel', packKg: 12, shelter: 'kasteel', variant: 'half', extra: 1 })).toEqual({ variant: 'half', packKg: 12 });
    // A backup without a time limit and a cutoff reads as before, and a nonsense value is dropped.
    expect(readGoalDetails({ distanceKm: 20, timeLimitMinutes: 420, cutoffMinutes: 660 })).toEqual({ distanceKm: 20, timeLimitMinutes: 420, cutoffMinutes: 660 });
    expect(readGoalDetails({ distanceKm: 20 })).toEqual({ distanceKm: 20 });
    expect(readGoalDetails({ timeLimitMinutes: -5, cutoffMinutes: 'laat' })).toBeUndefined();
    // A cutoff belongs to an ultra, so a short trail loses it.
    expect(readGoalDetails({ variant: 'kort', distanceKm: 20, cutoffMinutes: 300 })).toEqual({ variant: 'kort', distanceKm: 20 });
    expect(readGoalDetails({ variant: 'ultra', distanceKm: 50, cutoffMinutes: 660 })).toEqual({ variant: 'ultra', distanceKm: 50, cutoffMinutes: 660 });
    expect(readGoalDetails({ strengthTargets: [{ exercise: 'Squat', kg: 100, reps: 5 }, { exercise: 7 }, null] })).toEqual({ strengthTargets: [{ exercise: 'Squat', kg: 100, reps: 5 }] });
    const broken = migrateTrainingGoal({ ...trekGoal, kind: 'kapot' as never, details: 'x' as never, priority: 'nu' as never }, { isMain: true, tent: false });
    // An unknown kind or priority can come from a newer version, so it stays.
    expect(broken.kind).toBe('kapot');
    expect(broken.priority).toBe('nu');
    expect(broken.details).toBeUndefined();
  });

  it('a list: only the goal with milestones is the main goal', () => {
    const list = migrateTrainingGoals([trekGoal, raceGoal('r', 'secondary'), followGoal], new Set(['goal_trek']), { choices: {} });
    expect(list.map((g) => [g.kind, g.priority])).toEqual([['trek_hut', 'top'], ['run_race', 'voortop'], [undefined, 'verkenning']]);
  });

  it('the number Klaar voor je doel stays the same after the conversion (details with two days)', () => {
    const logs = [{
      id: 'l1', templateId: 't', type: 'hiking', completedDate: '2026-10-10', completedAt: '2026-10-10T10:00:00Z', variant: 'full', durationMinutes: 300, source: 'manual',
      outdoorData: { durationMinutes: 300, elevationGainM: 800, elevationLossM: 800, backpackWeightKg: 9, source: 'manual' },
    }] as never;
    const migrated = migrateTrainingGoal(trekGoal, { isMain: true, tent: true });
    const before = computeMainGoalReadiness(trekGoal.requirements, logs, '2026-10-21');
    const after = computeGoalReadiness({ kind: migrated.kind!, details: migrated.details, requirements: migrated.requirements }, logs, '2026-10-21', { naming: { the: 'de tocht', your: 'je tocht' } });
    expect(after.percent).toBe(before.percent);
    expect(after.sentence).toBe(before.sentence);
  });
});

describe('an old back-up', () => {
  it('a back-up from before this round (schema 5) gets kind and importance on reading', () => {
    const milestone: GoalMilestone = { id: 'gm1', goalId: 'goal_trek', order: 1, title: 'Eerste', requirement: { kind: 'duration', activityType: 'cardio', minMinutes: 40 } as never };
    const backup = normalizeBackupToCurrentModel({
      backupSchemaVersion: 5,
      createdAt: NOW,
      payload: {
        version: 5, program: null, templates: [], plannedSessions: [], sessionLogs: [], injuryNotes: [], settings: {},
        trainingGoals: [trekGoal, raceGoal('r', 'secondary'), followGoal],
        goalMilestones: [milestone], goalMilestoneProgress: [],
        routePlan: { choices: { t1e1: { sleep: 'tent' } }, updatedAt: NOW },
      },
    });
    expect(backup.trainingGoals.map((g) => [g.id, g.kind, g.priority])).toEqual([
      ['goal_trek', 'trek_tent', 'top'], ['r', 'run_race', 'voortop'], ['goal_follow', undefined, 'verkenning'],
    ]);
    // What was already in the file stays as it was.
    expect(backup.trainingGoals[0].requirements).toEqual(trekGoal.requirements);
    expect(backup.trainingGoals[1].planRole).toBe('secondary');
  });

  it('a back-up of a newer round with kind, details and priority stays as it is', () => {
    const goal = { ...trekGoal, kind: 'trek_tent', details: { shelter: 'tent', days: 8, packKg: 15 }, priority: 'voortop' } as TrainingGoal;
    const backup = normalizeBackupToCurrentModel({
      backupSchemaVersion: 5, createdAt: NOW,
      payload: { version: 5, program: null, templates: [], plannedSessions: [], sessionLogs: [], injuryNotes: [], settings: {}, trainingGoals: [goal], goalMilestones: [], goalMilestoneProgress: [] },
    });
    expect(backup.trainingGoals[0]).toMatchObject({ kind: 'trek_tent', priority: 'voortop', details: { shelter: 'tent', days: 8, packKg: 15 } });
  });

  it('a very old back-up (schema 1, with objectives) comes in as main goal with kind', () => {
    const backup = normalizeBackupToCurrentModel({
      backupSchemaVersion: 1,
      createdAt: NOW,
      payload: {
        version: 1, program: null, templates: [], plannedSessions: [], sessionLogs: [],
        objectives: [{
          id: 'obj_gr5', name: 'GR5 / ALPINE READINESS', targetDate: '2027-06-01', targetDistanceKm: 600,
          milestones: [{ id: 'obj_gr5_m1', objectiveId: 'obj_gr5', order: 1, title: 'First', requirement: { kind: 'duration', activityType: 'cardio', minMinutes: 40 } }],
        }],
        milestoneProgress: [], injuryNotes: [], settings: {},
      },
    });
    expect(backup.trainingGoals).toEqual([expect.objectContaining({ id: 'obj_gr5', kind: 'trek_hut', priority: 'top' })]);
  });

  it('a back-up without goals stays without goals', () => {
    const backup = normalizeBackupToCurrentModel({ backupSchemaVersion: 3, createdAt: NOW, payload: { version: 3 } });
    expect(backup.trainingGoals).toEqual([]);
    expect(backup.present.objectives_and_milestones).toBe(false);
  });
});

describe('the start-up step migrateGoalKinds', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('sets kind and importance on the device, reads the stage plan and writes nothing twice', async () => {
    await TrainingGoalsRepo.put(trekGoal);
    await TrainingGoalsRepo.put(raceGoal('r', 'track'));
    await GoalMilestonesRepo.put({ id: 'gm1', goalId: 'goal_trek', order: 1, title: 'Eerste', requirement: { kind: 'duration', activityType: 'cardio', minMinutes: 40 } as never });
    await RoutePlanRepo.set({ choices: { t1e1: { sleep: 'bivak' } }, updatedAt: NOW });
    await migrateGoalKinds();
    const goals = Object.fromEntries((await TrainingGoalsRepo.getAll()).map((g) => [g.id, g]));
    expect(goals.goal_trek).toMatchObject({ kind: 'trek_tent', priority: 'top' });
    expect(goals.r).toMatchObject({ kind: 'run_race', priority: 'verkenning' });
    const stored = JSON.stringify(await TrainingGoalsRepo.getAll());
    await migrateGoalKinds();
    expect(JSON.stringify(await TrainingGoalsRepo.getAll())).toBe(stored);
  });
});

describe('review points of round 2a', () => {
  const ms = (goalId: string): GoalMilestone => ({ id: `m_${goalId}`, goalId, order: 1, title: 'Eerste', requirement: { kind: 'duration', activityType: 'cardio', minMinutes: 40 } as never });

  it('an archived goal with milestones does not become a trek with top', () => {
    const old: TrainingGoal = { ...trekGoal, id: 'goal_old', status: 'archived', planRole: 'secondary' };
    const list = migrateTrainingGoals([old, trekGoal], new Set(['goal_old', 'goal_trek']), { choices: {} });
    expect(list[0].kind).toBeUndefined();
    expect(list[0].priority).toBe('voortop');
    expect(list[1]).toMatchObject({ kind: 'trek_hut', priority: 'top' });
  });

  it('with two goals with milestones only the first active one is the main goal', () => {
    const second: TrainingGoal = { ...trekGoal, id: 'goal_second', planRole: 'track' };
    const list = migrateTrainingGoals([trekGoal, second], new Set(['goal_trek', 'goal_second']), { choices: {} });
    expect(list[0]).toMatchObject({ kind: 'trek_hut', priority: 'top' });
    expect(list[1].kind).toBeUndefined();
    expect(list[1].priority).toBe('verkenning');
  });

  it('a back-up with goals but without milestones does not turn the main goal into exploration', () => {
    const backup = normalizeBackupToCurrentModel({
      backupSchemaVersion: 5, createdAt: NOW,
      payload: { version: 5, program: null, templates: [], plannedSessions: [], sessionLogs: [], injuryNotes: [], settings: {}, trainingGoals: [trekGoal, followGoal] },
    });
    expect(backup.trainingGoals[0].priority).toBeUndefined();
    expect(backup.trainingGoals[0].kind).toBeUndefined();
    // A role on the goal stays valid.
    expect(backup.trainingGoals[1].priority).toBe('verkenning');
    // The startup step sets it right afterwards, once the milestones are there.
    const later = migrateTrainingGoals(backup.trainingGoals, new Set(['goal_trek']), { choices: {} });
    expect(later[0]).toMatchObject({ kind: 'trek_hut', priority: 'top' });
  });

  it('an unknown kind, importance or field from a newer version stays', () => {
    const future = { ...trekGoal, kind: 'kitesurf', priority: 'urgent', details: { days: 5, nieuwVeld: { a: 1 }, kapot: 'x' } } as unknown as TrainingGoal;
    const next = migrateTrainingGoal(future, { isMain: true, tent: false }) as unknown as Record<string, unknown>;
    expect(next.kind).toBe('kitesurf');
    expect(next.priority).toBe('urgent');
    expect(next.details).toEqual({ days: 5, nieuwVeld: { a: 1 }, kapot: 'x' });
    const again = migrateTrainingGoal(next as unknown as TrainingGoal, { isMain: true, tent: false });
    expect(JSON.stringify(again)).toBe(JSON.stringify(next));
  });

  it('a requirement per day does not become the total of the trek', () => {
    const perDay: TrainingGoal = { ...trekGoal, requirements: [req('distance', 20, 'km', 'PER_DAY', 'hiking'), req('consecutiveDays', 6, 'days', 'CONSECUTIVE_DAYS')] };
    const next = migrateTrainingGoal(perDay, { isMain: true, tent: false });
    expect(next.details?.distanceKm).toBeUndefined();
    expect(next.details?.days).toBe(6);
  });

  it('the start-up step does not overwrite an edit that came between reading and writing', async () => {
    await wipeAllData();
    await TrainingGoalsRepo.put(raceGoal('r', 'secondary'));
    const realGetAll = TrainingGoalsRepo.getAll;
    let calls = 0;
    TrainingGoalsRepo.getAll = async () => {
      const list = await realGetAll();
      calls++;
      // The user edits the goal after the first read.
      if (calls === 1) await TrainingGoalsRepo.put({ ...raceGoal('r', 'secondary'), name: 'Eigen naam', updatedAt: '2026-10-02T00:00:00.000Z' });
      return list;
    };
    try {
      await migrateGoalKinds();
    } finally {
      TrainingGoalsRepo.getAll = realGetAll;
    }
    const stored = (await realGetAll())[0];
    expect(stored.name).toBe('Eigen naam');
    expect(stored.kind).toBeUndefined();
    await migrateGoalKinds();
    expect((await realGetAll())[0]).toMatchObject({ name: 'Eigen naam', kind: 'run_race' });
    void ms;
  });
});

describe('the place in the list (TrainingGoal.order)', () => {
  it('a whole number from zero stays, rounded', () => {
    expect(migrateTrainingGoal({ ...followGoal, order: 2 }, { isMain: false, tent: false }).order).toBe(2);
    expect(migrateTrainingGoal({ ...followGoal, order: 1.6 }, { isMain: false, tent: false }).order).toBe(2);
  });

  it('a broken value is removed and a goal without order does not get one', () => {
    for (const bad of [-1, Number.NaN, '3', null]) {
      expect('order' in migrateTrainingGoal({ ...followGoal, order: bad as never }, { isMain: false, tent: false })).toBe(false);
    }
    expect('order' in migrateTrainingGoal(followGoal, { isMain: false, tent: false })).toBe(false);
  });
});

describe('the name of the marathon goal', () => {
  const base = { id: 'm', status: 'paused', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
  const ctx = { isMain: false, tent: false };
  const dist = (km: number) => [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: km, unit: 'km' }, discipline: 'running' }];
  it('a half marathon that was called Marathon is called Halve marathon and keeps its place', () => {
    const goal = { ...base, name: 'Marathon', requirements: dist(21.1) } as unknown as TrainingGoal;
    const next = migrateTrainingGoal(goal, ctx);
    expect(next.name).toBe('Halve marathon');
    expect(next.marathonSlot).toBe(true);
    expect(migrateTrainingGoal(next, ctx)).toEqual(next);
  });
  it('a full marathon keeps its name, and an ordinary goal gets no place', () => {
    const full = { ...base, name: 'Marathon', requirements: dist(42.2) } as unknown as TrainingGoal;
    expect(migrateTrainingGoal(full, ctx)).toMatchObject({ name: 'Marathon', marathonSlot: true });
    const plain = { ...base, name: 'Halve marathon', requirements: [] } as unknown as TrainingGoal;
    expect(migrateTrainingGoal(plain, ctx).marathonSlot).toBeUndefined();
  });
});
