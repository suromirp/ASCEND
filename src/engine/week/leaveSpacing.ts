// A training that has to move for a holiday or the light days around a trek may not land right next to its own next
// time: an upper body training two days before the next one is better let go. The new day must keep at least half of
// the usual distance, rounded up, so a weekly training keeps four days.

import type { PlannedSession, SessionTemplate, TemplateRole } from '../../models/training';
import { daysBetween } from '../../utils/dates';
import { hasRole } from '../planning/templateRoles';

/**
 * The roles that say what a training is for in a week. Roles such as easy_pace or extra are shared by trainings
 * with different tasks, so they do not count.
 */
export const LEAVE_SPACING_ROLES: readonly TemplateRole[] = ['long', 'hard_run', 'hills', 'blocks'];

// How far to look around the training for its other times.
const WINDOW_DAYS = 28;

function sameTask(a: SessionTemplate | undefined, aId: string, b: SessionTemplate | undefined, bId: string): boolean {
  if (aId === bId) return true;
  if (!a || !b) return false;
  return LEAVE_SPACING_ROLES.some((role) => hasRole(a, role) && hasRole(b, role));
}

// The other times of the same training or the same task. A walking day that a trek placed belongs to the trek and never
// counts, so a long run next to a trek keeps the usual distance to its own next time.
function otherTimes(subject: PlannedSession, sessions: PlannedSession[], byId: ReadonlyMap<string, SessionTemplate>): string[] {
  const t = byId.get(subject.templateId);
  return sessions
    .filter((o) => o.id !== subject.id && o.status !== 'skipped' && o.leave?.role !== 'placed' && Math.abs(daysBetween(subject.scheduledDate, o.scheduledDate)) <= WINDOW_DAYS)
    .filter((o) => sameTask(t, subject.templateId, byId.get(o.templateId), o.templateId))
    .map((o) => o.scheduledDate);
}

/** The distance in days from where the training stands now to its nearest other time. */
export function ownGapDays(subject: PlannedSession, sessions: PlannedSession[], byId: ReadonlyMap<string, SessionTemplate>): number | undefined {
  const gaps = otherTimes(subject, sessions, byId).map((d) => Math.abs(daysBetween(subject.scheduledDate, d))).filter((g) => g > 0);
  return gaps.length > 0 ? Math.min(...gaps) : undefined;
}

/** True when moving the training to `date` puts it too close to its own other times. */
export function crowdsOwnNext(subject: PlannedSession, date: string, sessions: PlannedSession[], byId: ReadonlyMap<string, SessionTemplate>): boolean {
  const usual = ownGapDays(subject, sessions, byId);
  if (usual === undefined) return false;
  const least = Math.ceil(usual / 2);
  return otherTimes(subject, sessions, byId).some((d) => Math.abs(daysBetween(date, d)) < least);
}
