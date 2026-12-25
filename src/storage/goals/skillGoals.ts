// Skill goals and reached steps under one key in the meta store. Every write reads what is there and puts everything
// back in one put, so that an error halfway leaves the old value. A reached step is only ever added; removing a goal
// sets `removedAt` and leaves the steps and the logs alone. Nothing here touches the planning.

import { MetaRepo } from '../core/database';
import { readSkillGoalStore } from '../core/migrationsSkill';
import { isGeneralGoal, liveGeneralGoal, newSkillStepProgress } from '../../engine/goals/skillGoal';
import type { SessionLog } from '../../models/training';
import type { SkillGoal, SkillGoalStore } from '../../models/skillGoals';
import { makeId } from '../../utils/id';

export const SKILL_GOALS_KEY = 'skillGoals';

/** What this file needs from the store. Tests pass their own, to imitate an error halfway. */
export interface SkillGoalsMeta {
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: unknown) => Promise<unknown>;
}

const metaRepo: SkillGoalsMeta = { get: (key) => MetaRepo.get<unknown>(key), set: (key, value) => MetaRepo.set(key, value) };

// Every write waits for the previous one, also when that failed, so that it never writes an older state over a newer
// one.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

export async function loadSkillGoals(meta: SkillGoalsMeta = metaRepo): Promise<SkillGoalStore> {
  return readSkillGoalStore(await meta.get(SKILL_GOALS_KEY));
}

/** The steps you already reached go into the same put. */
export async function addSkillGoal(goal: SkillGoal, logs: readonly SessionLog[], today: string, meta: SkillGoalsMeta = metaRepo): Promise<SkillGoalStore> {
  return serial(async () => {
    const store = await loadSkillGoals(meta);
    // There is at most one live general goal, so a second one changes nothing.
    if (isGeneralGoal(goal) && liveGeneralGoal(store)) return store;
    const withGoal: SkillGoalStore = { goals: [...store.goals.filter((g) => g.id !== goal.id), goal], progress: store.progress };
    const next: SkillGoalStore = { ...withGoal, progress: [...withGoal.progress, ...newSkillStepProgress(withGoal, logs, today, () => makeId('skillstep'))] };
    await meta.set(SKILL_GOALS_KEY, next);
    return next;
  });
}

/** The goal disappears from Ascend; reached steps and logs stay. */
export async function removeSkillGoal(id: string, now: string, meta: SkillGoalsMeta = metaRepo): Promise<SkillGoalStore> {
  return serial(async () => {
    const store = await loadSkillGoals(meta);
    if (!store.goals.some((g) => g.id === id && !g.removedAt)) return store;
    const next: SkillGoalStore = { goals: store.goals.map((g) => (g.id === id ? { ...g, removedAt: now, updatedAt: now } : g)), progress: store.progress };
    await meta.set(SKILL_GOALS_KEY, next);
    return next;
  });
}

/** Adds the steps you reached since the last time. Writes only when there is something to add. */
export async function recordSkillSteps(logs: readonly SessionLog[], today: string, meta: SkillGoalsMeta = metaRepo): Promise<SkillGoalStore> {
  return serial(async () => {
    const store = await loadSkillGoals(meta);
    const rows = newSkillStepProgress(store, logs, today, () => makeId('skillstep'));
    if (rows.length === 0) return store;
    const next: SkillGoalStore = { goals: store.goals, progress: [...store.progress, ...rows] };
    await meta.set(SKILL_GOALS_KEY, next);
    return next;
  });
}
