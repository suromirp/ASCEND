// The days around a race. In the seven days before it and the seven days after it nothing is caught up. A training in
// the taper that was not done lapses on the race day: no question "Niet gedaan?", and it does not count as missed. A
// race is a planned session with the role 'race', logged or not. One that you skipped before its day was cancelled
// and does not count; one skipped on or after its day does, because that answer is about the race itself. Everything
// here is derived.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { idHasRole } from '../planning/templateRoles';
import { daysBetween, localDateOf } from '../../utils/dates';

/**
 * The taper before a race and the recovery week after it, in days. Also the shortest recovery after a closed goal
 * (goalClosing.ts#recoveryPlanFor).
 */
export const RACE_GUARD_DAYS = 7;

/** Rest days right after a closed goal. */
export const RECOVERY_REST_DAYS = 2;

/**
 * The whole recovery after a closed goal, in days. A kind with 4 days or fewer gets the recovery week; otherwise its
 * days plus the recovery week, rounded up to whole weeks.
 */
export function recoveryTotalDays(kindDays: number): number {
  return kindDays <= 4 ? RACE_GUARD_DAYS : Math.ceil((kindDays + RACE_GUARD_DAYS) / 7) * 7;
}

/** Up to and including the last day (`until`). Then there is no advice to catch up or to run a test. */
export function inClosingRecovery(asOf: string, recoveries: readonly { from: string; until: string }[] | undefined): boolean {
  return (recoveries ?? []).some((r) => asOf >= r.from && asOf <= r.until);
}

/** The days of all races in the plan, ascending, each once. */
export function raceDatesOf(
  plannedSessions: readonly Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'status' | 'lock'>[],
  templates: readonly SessionTemplate[] | ReadonlyMap<string, SessionTemplate>,
): string[] {
  const byId = templates instanceof Map ? templates : new Map((templates as readonly SessionTemplate[]).map((t) => [t.id, t]));
  const dates = new Set<string>();
  for (const s of plannedSessions) if (stillARace(s) && idHasRole(s.templateId, 'race', byId)) dates.add(s.scheduledDate);
  return [...dates].sort();
}

// Skipped on or after its own day still counts as a race. Without the moment of skipping nobody can tell, so then it
// does not count.
function stillARace(s: Pick<PlannedSession, 'scheduledDate' | 'status' | 'lock'>): boolean {
  if (s.status !== 'skipped') return true;
  const at = s.lock?.at;
  return !!at && localDateOf(at) >= s.scheduledDate;
}

/**
 * A day in the taper of a race that is today or behind you: what was not done there lapses. A race day never belongs
 * to it, not even in the taper of a second race, so a race that was not logged stays missed.
 */
export function isTaperDay(date: string, races: readonly string[] | undefined, today: string): boolean {
  const list = races ?? [];
  if (list.includes(date)) return false;
  return list.some((r) => r <= today && date < r && daysBetween(date, r) <= RACE_GUARD_DAYS);
}

/** In the recovery week: from the day after a race up to and including seven days after it. */
export function afterRaceGuard(asOf: string, races: readonly string[] | undefined): boolean {
  return (races ?? []).some((r) => r < asOf && daysBetween(r, asOf) <= RACE_GUARD_DAYS);
}
