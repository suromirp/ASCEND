// The goal Vaardigheid: a target step on a ladder, with the steps up to it as milestones. Whether a step is reached
// comes from the logs (skillLadder.ts#ladderState). A reached step is stored once as SkillStepProgress and never
// rewritten, so it stays reached when the test or the ladder changes later. A skill never steers the planning and
// never becomes the main goal.

import { LADDER_PLACE, SKILL_LADDERS, skillLadderById, type SkillLadder } from '../../data/skillLadders';
import { exerciseById } from '../../data/exercises';
import type { SessionLog, SessionTemplate } from '../../models/training';
import type { SkillGoal, SkillGoalStore, SkillStepMilestone, SkillStepProgress } from '../../models/skillGoals';
import type { AddedExercises } from '../forge/session/addedExercises';
import { forgeSlotsFor } from '../forge/session/forgeSlots';
import { ladderState, type LadderState } from './skillLadder';
import { slotExerciseId, type StepSwaps } from './stepSwaps';
import type { StoredStrengthProgram } from '../forge/program/strengthProgramStore';
import { effectiveStrengthData, withoutCorrections } from '../forge/exercises/exerciseCorrection';

/** The name of the exercise, as Forge shows it. */
export function skillStepName(ladder: SkillLadder, step: number): string {
  const id = ladder.steps[step - 1]?.exerciseId;
  return (id && exerciseById(id)?.name) || `Stap ${step}`;
}

/** One milestone per step up to and including the target step. An unknown ladder has none. */
export function skillStepMilestones(goal: Pick<SkillGoal, 'ladderId' | 'targetStep'>): SkillStepMilestone[] {
  const ladder = skillLadderById(goal.ladderId);
  if (!ladder) return [];
  const last = Math.min(goal.targetStep, ladder.steps.length);
  return ladder.steps.slice(0, Math.max(0, last)).map((s, i) => ({ kind: 'skillStep', ladderId: ladder.id, step: i + 1, exerciseId: s.exerciseId }));
}

function logsOnLadder(ladder: SkillLadder, logs: readonly SessionLog[]): SessionLog[] {
  const ids = new Set(ladder.steps.map((s) => s.exerciseId));
  return logs.filter((l) => {
    const data = l ? effectiveStrengthData(l) : undefined;
    return Array.isArray(data) && data.some((e) => !!e && ids.has(e.exerciseId));
  });
}

/**
 * For each step the first day on which it was reached, from the logs up to and including `today`. Every training day
 * is read as ladderState would have read it that day.
 */
export function clearedSkillSteps(ladder: SkillLadder, logs: readonly SessionLog[], today: string): Map<number, string> {
  const own = logsOnLadder(ladder, logs);
  const days = [...new Set(own.map((l) => l.completedDate).filter((d): d is string => typeof d === 'string' && d <= today))].sort();
  const cleared = new Map<number, string>();
  for (const day of days) {
    const state = ladderState(ladder, own, day);
    if (state.current === null) continue;
    const top = state.passed ? state.current : state.current - 1;
    for (let step = 1; step <= top; step++) if (!cleared.has(step)) cleared.set(step, day);
  }
  return cleared;
}

/**
 * A general goal is left out on purpose, even if a ladder called 'algemeen' ever comes: it follows several ladders,
 * so the key `goalId
 * step` in newSkillStepProgress would collide between them. It never gets progress rows.
 */
export const liveSkillGoals = (store: SkillGoalStore): SkillGoal[] => store.goals.filter((g) => !g.removedAt && !g.general && !!skillLadderById(g.ladderId));

/** The rows to add. Existing rows stay as they are, and a step never gets a second one. */
export function newSkillStepProgress(store: SkillGoalStore, logs: readonly SessionLog[], today: string, newId: () => string): SkillStepProgress[] {
  // The uncorrected logs, on purpose: a reached step is stored for good, and a correction "Dit was eigenlijk" may
  // leave nothing behind that Terugzetten does not remove. See 2026-12-01-this-was-actually.md.
  logs = logs.map(withoutCorrections);
  const have = new Set(store.progress.map((p) => `${p.goalId}|${p.step}`));
  const out: SkillStepProgress[] = [];
  const perLadder = new Map<string, Map<number, string>>();
  for (const goal of liveSkillGoals(store)) {
    const ladder = skillLadderById(goal.ladderId)!;
    if (!perLadder.has(ladder.id)) perLadder.set(ladder.id, clearedSkillSteps(ladder, logs, today));
    const cleared = perLadder.get(ladder.id)!;
    for (const m of skillStepMilestones(goal)) {
      const day = cleared.get(m.step);
      if (!day || have.has(`${goal.id}|${m.step}`)) continue;
      out.push({ id: newId(), goalId: goal.id, ladderId: ladder.id, step: m.step, exerciseId: m.exerciseId, clearedDate: day });
      have.add(`${goal.id}|${m.step}`);
    }
  }
  return out;
}

/**
 * As "ladder
 * step". A second goal with the same ladder and target step is not possible.
 */
export function takenSkillSteps(store: SkillGoalStore): Set<string> {
  return new Set(liveSkillGoals(store).map((g) => `${g.ladderId}|${g.targetStep}`));
}

/**
 * `preferred` when it is free, otherwise the first free step above it, then below it. Undefined when every step of
 * the ladder is taken.
 */
export function freeTargetStep(ladder: SkillLadder, preferred: number, taken: ReadonlySet<string>): number | undefined {
  const free = (n: number) => !taken.has(`${ladder.id}|${n}`);
  for (let n = preferred; n <= ladder.steps.length; n++) if (free(n)) return n;
  for (let n = preferred - 1; n >= 1; n--) if (free(n)) return n;
  return undefined;
}

/**
 * The step above your current one. Without logs on the ladder it is the step above the one your plan is on (`start`),
 * otherwise the first step.
 */
export function defaultTargetStep(ladder: SkillLadder, state: Pick<LadderState, 'current'>, start?: number): number {
  if (state.current === null) return start === undefined ? 1 : Math.min(start + 1, ladder.steps.length);
  return Math.min(state.current + 1, ladder.steps.length);
}

/**
 * The highest step per ladder that your strength sessions already contain, including the steps and exercises you
 * added with Akkoord. For a ladder without logs that is where you begin.
 */
export function planStartSteps(templates: readonly SessionTemplate[], model: { program?: StoredStrengthProgram; stepSwaps?: StepSwaps; addedExercises?: AddedExercises } | undefined, date: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const template of templates) {
    for (const slot of forgeSlotsFor(template, model, date)) {
      const id = slotExerciseId(slot);
      const place = id ? LADDER_PLACE.get(id) : undefined;
      if (place && place.step > (out.get(place.id) ?? 0)) out.set(place.id, place.step);
    }
  }
  return out;
}

export interface SkillGoalInput {
  id: string;
  now: string;
  ladderId: string;
  targetStep: number;
}

/** Undefined for a ladder or step that does not exist. */
export function buildSkillGoal(input: SkillGoalInput): SkillGoal | undefined {
  const ladder = skillLadderById(input.ladderId);
  if (!ladder || !Number.isInteger(input.targetStep) || input.targetStep < 1 || input.targetStep > ladder.steps.length) return undefined;
  return { id: input.id, name: skillStepName(ladder, input.targetStep), ladderId: ladder.id, targetStep: input.targetStep, createdAt: input.now, updatedAt: input.now };
}

/**
 * For restoring a backup. Goals go by id: with `replace` the one from the file wins, otherwise the one on this
 * device. The reached steps are always merged: a row never goes away, and a step that has a row gets no second one.
 */
export function mergeSkillStores(current: SkillGoalStore, incoming: SkillGoalStore, replace: boolean): SkillGoalStore {
  const goals = new Map<string, SkillGoal>();
  const [first, second] = replace ? [current.goals, incoming.goals] : [incoming.goals, current.goals];
  for (const g of first) goals.set(g.id, g);
  for (const g of second) goals.set(g.id, g);
  const progress = [...current.progress];
  const ids = new Set(progress.map((p) => p.id));
  const steps = new Set(progress.map((p) => `${p.goalId}|${p.step}`));
  for (const p of incoming.progress) {
    if (ids.has(p.id) || steps.has(`${p.goalId}|${p.step}`)) continue;
    progress.push(p);
    ids.add(p.id);
    steps.add(`${p.goalId}|${p.step}`);
  }
  return { goals: [...goals.values()], progress };
}

export const SKILL_LADDER_CHOICES = SKILL_LADDERS.map((l) => ({ id: l.id, name: l.name }));

// The general goal: five basic ladders at once, without a target step and without a date. It plans nothing and writes
// no SkillStepProgress. "Hoger" counts against the step at the start.

/**
 * Not an existing ladder, on purpose: an older version of the app then hides the goal (liveSkillGoals) and keeps it
 * unchanged.
 */
export const GENERAL_LADDER_ID = 'algemeen';
export const GENERAL_GOAL_NAME = 'Algemeen sterk met eigen gewicht';
export const GENERAL_LADDER_IDS: readonly string[] = ['push-up', 'pull-up', 'dip', 'pistol', 'l-sit'];

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function isGeneralGoal(goal: SkillGoal): boolean {
  const g: unknown = goal.general;
  if (!isPlainObject(g)) return false;
  return Array.isArray(g.ladderIds) && g.ladderIds.some((id) => typeof id === 'string' && id.length > 0)
    && isRealDay(g.startDate) && isPlainObject(g.baseline);
}

// A date that comes back as itself, so not the 31st of a month with 30 days.
function isRealDay(v: unknown): v is string {
  if (typeof v !== 'string' || !ISO_DAY.test(v)) return false;
  const d = new Date(`${v}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** With more than one, the oldest: by createdAt, then by id. */
export function liveGeneralGoal(store: SkillGoalStore): SkillGoal | undefined {
  const live = store.goals.filter((g) => !g.removedAt && isGeneralGoal(g));
  live.sort((a, b) => (a.createdAt !== b.createdAt ? (a.createdAt < b.createdAt ? -1 : 1) : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return live[0];
}

export interface GeneralGoalInput {
  id: string;
  now: string;
  /** The local day of the Akkoord. */
  today: string;
  logs: readonly SessionLog[];
}

/** The baseline per ladder is the step of now, or 0 without a training on that ladder yet. */
export function buildGeneralGoal(input: GeneralGoalInput): SkillGoal {
  const baseline: Record<string, number> = {};
  for (const id of GENERAL_LADDER_IDS) {
    const ladder = skillLadderById(id);
    baseline[id] = ladder ? ladderState(ladder, input.logs, input.today).current ?? 0 : 0;
  }
  return {
    id: input.id, name: GENERAL_GOAL_NAME, ladderId: GENERAL_LADDER_ID, targetStep: 1, createdAt: input.now, updatedAt: input.now,
    general: { ladderIds: [...GENERAL_LADDER_IDS], startDate: input.today, baseline },
  };
}

/**
 * The step that "hoger" counts against. A stored step of at least 1 is used as it is. Otherwise the step on the start
 * day from the logs of now, because an older log can arrive later through an import. Otherwise the first step that a
 * training after the start gave, so that a first Pull-Up on step 4 is not at once "een stap hoger".
 */
export function generalBaseline(goal: SkillGoal, ladder: SkillLadder, logs: readonly SessionLog[], today: string): number | undefined {
  const stored = goal.general?.baseline?.[ladder.id];
  if (typeof stored === 'number' && Number.isInteger(stored) && stored >= 1) return stored;
  const own = logsOnLadder(ladder, logs);
  const start = goal.general?.startDate;
  if (typeof start === 'string' && start <= today) {
    const atStart = ladderState(ladder, own, start).current;
    if (atStart !== null) return atStart;
  }
  const days = [...new Set(own.map((l) => l.completedDate).filter((d): d is string => typeof d === 'string' && d <= today && (typeof start !== 'string' || d > start)))].sort();
  for (const day of days) {
    const current = ladderState(ladder, own, day).current;
    if (current !== null) return current;
  }
  return undefined;
}
