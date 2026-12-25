// Reads `skillGoals`: the goals for a skill and the append-only steps you cleared. No key means "not in this backup",
// so the device keeps its own. What is damaged is dropped and counted, never the whole backup. A second row for the
// same step of the same goal goes, because a step is cleared once. A row of a goal that is gone stays: cleared steps
// are never thrown away.

import type { SkillGoal, SkillGoalStore, SkillStepProgress } from '../../models/skillGoals';
import { isRecord } from '../../utils/guards';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

// Only tests the form. A ladder this version does not know, or a target above the ladder, stays unchanged with its
// newer fields, and only the showing hides it. That way a route that reads and writes back never drops a goal.
function readGoal(raw: unknown): SkillGoal | undefined {
  if (!isRecord(raw)) return undefined;
  const { id, ladderId, targetStep } = raw;
  if (!isText(id) || !isText(ladderId, 60)) return undefined;
  if (typeof targetStep !== 'number' || !Number.isInteger(targetStep) || targetStep < 1) return undefined;
  // `general` stays unchanged too, also in a form this version does not know; the showing tests it and hides what
  // does not fit.
  return { ...raw } as unknown as SkillGoal;
}

function readProgress(raw: unknown): SkillStepProgress | undefined {
  if (!isRecord(raw)) return undefined;
  const { id, goalId, ladderId, step, exerciseId, clearedDate } = raw;
  if (!isText(id) || !isText(goalId) || !isText(ladderId, 60) || !isText(exerciseId, 80)) return undefined;
  if (typeof step !== 'number' || !Number.isInteger(step) || step < 1 || step > 50) return undefined;
  if (typeof clearedDate !== 'string' || !ISO_DATE.test(clearedDate)) return undefined;
  return { id, goalId, ladderId, step, exerciseId, clearedDate };
}

export interface SkillGoalsRead {
  // Undefined when there was nothing: the device keeps its own.
  store: SkillGoalStore | undefined;
  skipped: number;
}

export function migrateSkillGoals(raw: unknown): SkillGoalsRead {
  if (raw === undefined || raw === null) return { store: undefined, skipped: 0 };
  if (!isRecord(raw)) return { store: undefined, skipped: 1 };
  let skipped = [raw.goals, raw.progress].filter((list) => list != null && !Array.isArray(list)).length;
  const goals: SkillGoal[] = [];
  const goalIds = new Set<string>();
  for (const g of Array.isArray(raw.goals) ? raw.goals : []) {
    const read = readGoal(g);
    if (!read || goalIds.has(read.id)) { skipped++; continue; }
    goals.push(read);
    goalIds.add(read.id);
  }
  const progress: SkillStepProgress[] = [];
  const seen = new Set<string>();
  for (const p of Array.isArray(raw.progress) ? raw.progress : []) {
    const read = readProgress(p);
    const key = read ? `${read.goalId}|${read.step}` : '';
    if (!read || seen.has(key) || seen.has(`id:${read.id}`)) { skipped++; continue; }
    progress.push(read);
    seen.add(key);
    seen.add(`id:${read.id}`);
  }
  return { store: { goals, progress }, skipped };
}

// For the device itself: always a store, also when nothing or something damaged is stored.
export function readSkillGoalStore(raw: unknown): SkillGoalStore {
  return migrateSkillGoals(raw).store ?? { goals: [], progress: [] };
}
