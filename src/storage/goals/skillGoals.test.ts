import { describe, it, expect, beforeEach } from 'vitest';
import { MetaRepo, SessionLogsRepo, TrainingGoalsRepo, GoalMilestoneProgressRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview, skillGoalImportNote } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { migrateSkillGoals, readSkillGoalStore } from '../core/migrations';
import { resetToDemoData } from '../core/databaseSeed';
import { liveSkillGoals } from '../../engine/goals/skillGoal';
import { SKILL_GOALS_KEY, addSkillGoal, loadSkillGoals, recordSkillSteps, removeSkillGoal, type SkillGoalsMeta } from './skillGoals';
import type { SessionLog } from '../../models/training';
import type { SetLog } from '../../models/sessionMeasures';
import type { SkillGoal, SkillGoalStore } from '../../models/skillGoals';

const reps = (...r: number[]): SetLog[] => r.map((x) => ({ reps: x }));
const log = (id: string, date: string, exerciseId: string, sets: SetLog[]): SessionLog => ({
  id, templateId: 'tpl_test', type: 'strength', completedDate: date, completedAt: `${date}T10:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
  strengthData: [{ exerciseId, exerciseName: exerciseId, sets }],
});
const goal = (over: Partial<SkillGoal> = {}): SkillGoal => ({ id: 'skill_a', name: 'Pull-Up', ladderId: 'pull-up', targetStep: 4, createdAt: '2026-11-01T08:00:00.000Z', updatedAt: '2026-11-01T08:00:00.000Z', ...over });
const TODAY = '2026-11-09';

async function importEnvelope(payload: unknown) {
  const backup = normalizeBackupToCurrentModel(payload);
  const selections = defaultActionsForMode('full_restore');
  const policy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, selections, policy);
  const snapshot = await createPreImportSnapshot();
  const plan = createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
  await applyImportPlan(backup, plan);
  return backup;
}

describe('migrateSkillGoals: reading defensively', () => {
  it('an old back-up without the field reads the same: nothing, and nothing skipped', () => {
    expect(migrateSkillGoals(undefined)).toEqual({ store: undefined, skipped: 0 });
    expect(migrateSkillGoals(null)).toEqual({ store: undefined, skipped: 0 });
    expect(readSkillGoalStore(undefined)).toEqual({ goals: [], progress: [] });
  });

  it('a broken value drops without error, the rest stays', () => {
    expect(migrateSkillGoals('rommel')).toEqual({ store: undefined, skipped: 1 });
    const read = migrateSkillGoals({
      goals: [goal(), goal({ id: 'b', ladderId: 'planche' }), goal({ id: 'c', targetStep: 9 }), { id: 'd' }, 7, goal(), goal({ id: 'e', targetStep: 0 }), goal({ id: 'f', targetStep: 2.5 })],
      progress: [
        { id: 'p1', goalId: 'skill_a', ladderId: 'pull-up', step: 1, exerciseId: 'dead-hang', clearedDate: '2026-11-02' },
        { id: 'p2', goalId: 'skill_a', ladderId: 'pull-up', step: 1, exerciseId: 'dead-hang', clearedDate: '2026-11-03' },
        { id: 'p3', goalId: 'skill_a', ladderId: 'pull-up', step: 'twee', exerciseId: 'x', clearedDate: '2026-11-02' },
        { id: 'p4', goalId: 'skill_a', ladderId: 'pull-up', step: 2, exerciseId: 'x', clearedDate: 'gisteren' },
        { id: 'p5', goalId: 'weg', ladderId: 'pull-up', step: 2, exerciseId: 'x', clearedDate: '2026-11-02' },
      ],
    });
    // A ladder that this version does not know, or a step above the ladder, stays stored as it is and is hidden on
    // the screen.
    expect(read.store!.goals.map((g) => g.id)).toEqual(['skill_a', 'b', 'c']);
    expect(read.store!.goals[1]).toEqual(goal({ id: 'b', ladderId: 'planche' }));
    // A row of a goal that is gone stays: reached steps are never removed.
    expect(read.store!.progress.map((p) => p.id)).toEqual(['p1', 'p5']);
    expect(read.skipped).toBe(8);
  });

  it('a goal of a newer version stays unchanged, also with fields this version does not know', () => {
    const newer = { ...goal({ id: 'n', ladderId: 'planche', targetStep: 6 }), level: 'tuck' };
    expect(migrateSkillGoals({ goals: [newer], progress: [] }).store!.goals).toEqual([newer]);
  });

  it('a list that is not a list is empty, and counts as damaged', () => {
    expect(migrateSkillGoals({ goals: 'x', progress: {} })).toEqual({ store: { goals: [], progress: [] }, skipped: 2 });
  });
});

describe('the storage: all or nothing, only adding', () => {
  function memory(failOnSet = false): SkillGoalsMeta & { value: unknown } {
    const m = {
      value: undefined as unknown,
      get: async () => m.value,
      set: async (_k: string, v: unknown) => { if (failOnSet) throw new Error('schijf vol'); m.value = JSON.parse(JSON.stringify(v)); },
    };
    return m;
  }

  it('a new goal takes along the steps you already reached, in one go', async () => {
    const m = memory();
    const logs = [log('l1', '2026-11-02', 'negative-chin-up', reps(5, 5, 5))];
    const store = await addSkillGoal(goal(), logs, TODAY, m);
    expect(store.goals).toHaveLength(1);
    expect(store.progress.map((p) => [p.step, p.clearedDate])).toEqual([[1, '2026-11-02'], [2, '2026-11-02']]);
  });

  it('an error halfway through writing leaves everything as it was', async () => {
    const m = memory();
    await addSkillGoal(goal(), [], TODAY, m);
    const before = JSON.stringify(m.value);
    const failing = { ...m, set: async () => { throw new Error('schijf vol'); } };
    await expect(addSkillGoal(goal({ id: 'b', ladderId: 'dip', targetStep: 3 }), [log('l1', '2026-11-02', 'dip', reps(8, 8, 8))], TODAY, failing)).rejects.toThrow();
    await expect(recordSkillSteps([log('l2', '2026-11-03', 'pull-up', reps(8, 8, 8))], TODAY, failing)).rejects.toThrow();
    expect(JSON.stringify(m.value)).toBe(before);
    const empty = memory(true);
    await expect(addSkillGoal(goal(), [], TODAY, empty)).rejects.toThrow();
    expect(empty.value).toBeUndefined();
  });

  it('recordSkillSteps only adds and writes nothing if nothing is added', async () => {
    const m = memory();
    await addSkillGoal(goal(), [], TODAY, m);
    let writes = 0;
    const counting = { ...m, set: async (k: string, v: unknown) => { writes++; return m.set(k, v); } };
    await recordSkillSteps([], TODAY, counting);
    expect(writes).toBe(0);
    const logs = [log('l1', '2026-11-02', 'scapular-pull-up', reps(5, 5, 5))];
    const first = await recordSkillSteps(logs, TODAY, counting);
    expect(first.progress.map((p) => p.step)).toEqual([1]);
    // A later session on a lighter step does not take away a reached step.
    const second = await recordSkillSteps([...logs, log('l2', '2026-11-05', 'pull-up', reps(8, 8, 8))], TODAY, counting);
    expect(second.progress.map((p) => p.step)).toEqual([1, 2, 3, 4]);
    expect(second.progress[0]).toEqual(first.progress[0]);
  });

  it('a goal this version does not know survives a write on another goal', async () => {
    const m = memory();
    const unknown = { ...goal({ id: 'onbekend', ladderId: 'planche', targetStep: 3 }), extra: true };
    m.value = { goals: [goal(), unknown, goal({ id: 'hoog', targetStep: 9 })], progress: [] };
    await removeSkillGoal('skill_a', '2026-11-09T09:00:00.000Z', m);
    await addSkillGoal(goal({ id: 'nieuw', ladderId: 'dip', targetStep: 2 }), [], TODAY, m);
    await recordSkillSteps([log('l1', '2026-11-02', 'pull-up', reps(8, 8, 8))], TODAY, m);
    const stored = (m.value as SkillGoalStore).goals;
    expect(stored.find((g) => g.id === 'onbekend')).toEqual(unknown);
    expect(stored.find((g) => g.id === 'hoog')).toMatchObject({ targetStep: 9 });
  });

  it('two simultaneous writes run one after the other: neither drops', async () => {
    const m = memory();
    // Slow storage: every get and set waits, so that two calls without the queue would overwrite each other.
    const slow: SkillGoalsMeta = {
      get: async (k) => { const v = await m.get(k); await new Promise((r) => setTimeout(r, 15)); return v; },
      set: async (k, v) => { await new Promise((r) => setTimeout(r, 15)); return m.set(k, v); },
    };
    const logs = [log('l1', '2026-11-02', 'scapular-pull-up', reps(5, 5, 5))];
    await addSkillGoal(goal(), [], TODAY, slow);
    await Promise.all([
      addSkillGoal(goal({ id: 'tweede', ladderId: 'dip', targetStep: 2 }), [], TODAY, slow),
      recordSkillSteps(logs, TODAY, slow),
    ]);
    const after = m.value as SkillGoalStore;
    expect(after.goals.map((g) => g.id)).toEqual(['skill_a', 'tweede']);
    expect(after.progress.map((p) => p.step)).toEqual([1]);
    // A failed write does not block the queue.
    const failing: SkillGoalsMeta = { get: slow.get, set: async () => { throw new Error('schijf vol'); } };
    await expect(addSkillGoal(goal({ id: 'mis' }), [], TODAY, failing)).rejects.toThrow();
    await removeSkillGoal('tweede', '2026-11-09T10:00:00.000Z', slow);
    expect((m.value as SkillGoalStore).goals.find((g) => g.id === 'tweede')!.removedAt).toBeDefined();
  });

  it('removing a goal leaves the reached steps and the logs alone', async () => {
    await wipeAllData();
    const logs = [log('l1', '2026-11-02', 'pull-up', reps(8, 8, 8))];
    for (const l of logs) await SessionLogsRepo.put(l);
    await addSkillGoal(goal(), logs, TODAY);
    const before = await loadSkillGoals();
    const after = await removeSkillGoal('skill_a', '2026-11-09T09:00:00.000Z');
    expect(after.goals[0].removedAt).toBe('2026-11-09T09:00:00.000Z');
    expect(after.progress).toEqual(before.progress);
    expect(await SessionLogsRepo.getAll()).toEqual(logs);
    // A skill is no TrainingGoal and writes no GoalMilestoneProgress, so the planning never sees it.
    expect(await TrainingGoalsRepo.getAll()).toEqual([]);
    expect(await GoalMilestoneProgressRepo.getAll()).toEqual([]);
  });
});

describe('the goal Vaardigheid in the back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('round trip: goes along on export and comes back the same on import', async () => {
    await addSkillGoal(goal(), [log('l1', '2026-11-02', 'negative-chin-up', reps(5, 5, 5))], TODAY);
    const saved = await loadSkillGoals();
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(envelope.payload.skillGoals).toEqual(saved);
    expect(envelope.payload.version).toBe(5);
    await wipeAllData();
    await importEnvelope(envelope);
    expect(await loadSkillGoals()).toEqual(saved);
  });

  it('an old file without the field leaves the skills of the device', async () => {
    const envelope = await buildBackupEnvelope();
    expect('skillGoals' in envelope.payload).toBe(false);
    await addSkillGoal(goal(), [], TODAY);
    const own = await loadSkillGoals();
    await importEnvelope(envelope);
    expect(await loadSkillGoals()).toEqual(own);
  });

  it('a broken value in the file drops, an unknown ladder stays (hidden), the import goes on', async () => {
    const envelope = await buildBackupEnvelope();
    const edited = { ...envelope, payload: { ...envelope.payload, skillGoals: { goals: [goal(), goal({ id: 'x', ladderId: 'onbekend' }), { id: 'y', ladderId: 'dip', targetStep: 'twee' }], progress: [{ id: 'p', step: -1 }] } } };
    const backup = await importEnvelope(edited);
    expect(backup.skippedInvalid).toBe(2);
    const after = await loadSkillGoals();
    expect(after.goals.map((g) => g.id)).toEqual(['skill_a', 'x']);
    expect(liveSkillGoals(after).map((g) => g.id)).toEqual(['skill_a']);
  });

  it('the import preview names the skills and says they stay on the device', () => {
    const store: SkillGoalStore = { goals: [goal(), goal({ id: 'b' })], progress: [] };
    expect(skillGoalImportNote(store, 'merge')).toBe('Deze back-up heeft 2 vaardigheden. Ze komen erbij; vaardigheden en gehaalde stappen op dit toestel blijven staan.');
    expect(skillGoalImportNote({ goals: [goal()], progress: [] }, 'replace')).toBe('Deze back-up heeft één vaardigheid. Ze komt erbij; vaardigheden en gehaalde stappen op dit toestel blijven staan.');
    expect(skillGoalImportNote(store, 'keep_current')).toBeUndefined();
    expect(skillGoalImportNote(undefined, 'merge')).toBeUndefined();
  });

  it('Alles wissen takes the skills and the reached steps along', async () => {
    await addSkillGoal(goal(), [log('l1', '2026-11-02', 'pull-up', reps(8, 8, 8))], TODAY);
    expect((await loadSkillGoals()).goals).toHaveLength(1);
    await resetToDemoData();
    expect(await MetaRepo.get(SKILL_GOALS_KEY)).toBeUndefined();
    expect(await loadSkillGoals()).toEqual({ goals: [], progress: [] });
  });

  it('reached steps on the device never go away on import', async () => {
    await addSkillGoal(goal(), [log('l1', '2026-11-02', 'pull-up', reps(8, 8, 8))], TODAY);
    const own = await loadSkillGoals();
    const incoming: SkillGoalStore = { goals: [goal({ name: 'Anders' })], progress: [] };
    const envelope = await buildBackupEnvelope();
    await importEnvelope({ ...envelope, payload: { ...envelope.payload, skillGoals: incoming } });
    const after = await loadSkillGoals();
    expect(after.progress).toEqual(own.progress);
    expect(await MetaRepo.get(SKILL_GOALS_KEY)).toBeDefined();
  });
});
