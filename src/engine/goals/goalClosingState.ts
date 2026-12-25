// Apart from goalClosing.ts, so that goalList.ts and raceDay.ts can read it without an import cycle.

import type { GoalClosing, GoalClosingNext, GoalClosingOutcome, GoalKindId, TrainingGoal } from '../../models/goals';
import { addDays } from '../../utils/dates';
import { goalDetailsOf, goalKindOf } from './goalLabels';
import { goalTiming } from './goalRoute';

export const OUTCOMES: readonly GoalClosingOutcome[] = ['done', 'cut_short', 'not_started'];
const NEXTS: readonly GoalClosingNext[] = ['goal', 'later', 'direction', 'stop', 'onward'];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Storage keeps the raw value; the shape is checked here. A broken closing reads as no closing, and a single broken
 * field falls away.
 */
export function readGoalClosing(raw: unknown): GoalClosing | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  if (!OUTCOMES.includes(r.outcome as GoalClosingOutcome)) return undefined;
  if (!NEXTS.includes(r.next as GoalClosingNext)) return undefined;
  if (typeof r.closedAt !== 'string' || r.closedAt.length === 0) return undefined;
  const out: GoalClosing = { outcome: r.outcome as GoalClosingOutcome, next: r.next as GoalClosingNext, closedAt: r.closedAt };
  if (typeof r.minutes === 'number' && Number.isFinite(r.minutes) && r.minutes > 0) out.minutes = r.minutes;
  if (typeof r.logId === 'string' && r.logId.length > 0) out.logId = r.logId;
  if (typeof r.daysDone === 'number' && Number.isInteger(r.daysDone) && r.daysDone >= 0) out.daysDone = r.daysDone;
  const rec = r.recovery as Record<string, unknown> | undefined;
  if (rec && typeof rec === 'object' && [rec.from, rec.noHardUntil, rec.until].every((d) => typeof d === 'string' && ISO.test(d))) {
    out.recovery = { from: rec.from as string, noHardUntil: rec.noHardUntil as string, until: rec.until as string };
  }
  return out;
}

// The two direction kinds run on, so they have no day to close.
const NOT_CLOSABLE: ReadonlySet<GoalKindId> = new Set<GoalKindId>(['stronger', 'fit']);
// A trek has no time, but Gelopen, Ingekort or "Niet gegaan".
const TREK_KINDS: ReadonlySet<GoalKindId> = new Set<GoalKindId>(['trek_hut', 'trek_tent', 'day_hike', 'mountaineering']);

export function isClosable(goal: TrainingGoal): boolean {
  const kind = goalKindOf(goal);
  return !kind || !NOT_CLOSABLE.has(kind);
}

export function isTrekClosing(goal: TrainingGoal): boolean {
  const kind = goalKindOf(goal);
  return !!kind && TREK_KINDS.has(kind);
}

/** The day count from the requirement, otherwise from the details, otherwise one day. */
export function eventDays(goal: TrainingGoal): number {
  const req = goal.requirements.find((r) => r.kind === 'eventDays');
  const n = req?.target?.amount;
  if (typeof n === 'number' && n >= 1) return Math.round(n);
  const fromDetails = goalDetailsOf(goal).days;
  return typeof fromDetails === 'number' && fromDetails >= 1 ? Math.round(fromDetails) : 1;
}

/** Race day, or the last day of the trek. */
export function goalEndDay(goal: TrainingGoal): string | undefined {
  if (!goal.targetDate) return undefined;
  const req = goal.requirements.find((r) => r.kind === 'eventDays');
  const days = Math.max(1, Math.round(req?.target?.amount ?? 1));
  return addDays(goal.targetDate, days - 1);
}

/** Active, the day has passed, and no closing yet. */
export function awaitsClosing(goal: TrainingGoal, today: string): boolean {
  if (goal.status !== 'active' || !isClosable(goal)) return false;
  if (readGoalClosing(goal.closing)) return false;
  return goalTiming(goal, today).state === 'past';
}

/**
 * Whether the recovery after this goal still counts in the planning. An active goal always counts, a closed one only
 * when you really started.
 */
export function recoversAfterClosing(goal: Pick<TrainingGoal, 'status' | 'closing'>): boolean {
  if (goal.status === 'active') return true;
  if (goal.status !== 'completed') return false;
  const closing = readGoalClosing(goal.closing);
  return !!closing && closing.outcome !== 'not_started';
}

/** The recovery as it is stored on a closed goal. A goal that was put back, or one with Niet gestart, has none. */
export function closingRecoveryOf(goal: Pick<TrainingGoal, 'status' | 'closing'>): NonNullable<GoalClosing['recovery']> | undefined {
  if (goal.status !== 'completed') return undefined;
  const closing = readGoalClosing(goal.closing);
  return closing && closing.outcome !== 'not_started' ? closing.recovery : undefined;
}

export function closingRecoveries(goals: readonly Pick<TrainingGoal, 'status' | 'closing'>[]): NonNullable<GoalClosing['recovery']>[] {
  const out: NonNullable<GoalClosing['recovery']>[] = [];
  for (const g of goals) {
    const r = closingRecoveryOf(g);
    if (r) out.push(r);
  }
  return out;
}
