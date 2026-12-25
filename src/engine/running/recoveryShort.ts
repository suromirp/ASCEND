// The short trainings between the rest after a closed goal and the end of its recovery. Pure; raceBlock.ts applies it.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { daysBetween } from '../../utils/dates';
import { cappedMinutes } from '../planning/sessionCap';
import { free, RACE_TEMPLATE_ID } from './ladderRaceDays';
import type { AfterGoalWindow } from './afterGoalWindows';

// After a closing, every training from the day after the rest to the end of recovery is its short version.
// The rest days are for the week check.
function recoveryShort(s: PlannedSession, current: PlannedSession, windows: readonly AfterGoalWindow[]): boolean {
  return windows.some((w) => {
    if (w.restDays === undefined) return false;
    const d = daysBetween(w.date, s.scheduledDate);
    return d > w.restDays && d <= w.days;
  }) && current.status === 'planned';
}

export function shortenRecovery(open: PlannedSession[], after: readonly AfterGoalWindow[], update: Map<string, PlannedSession>, remove: PlannedSession[], byId: Map<string, SessionTemplate>): void {
  const closings = after.filter((w) => w.restDays !== undefined);
  if (closings.length === 0) return;
  const removed = new Set(remove.map((r) => r.id));
  for (const s of open) {
    if (!free(s) || removed.has(s.id) || s.templateId === RACE_TEMPLATE_ID) continue;
    const current = update.get(s.id) ?? s;
    const t = byId.get(current.templateId);
    const short = t?.durationVariants.short;
    if (!t || t.type === 'recovery' || !short || !recoveryShort(s, current, closings)) continue;
    if (current.plannedMinutes === undefined || current.plannedMinutes > short) update.set(s.id, { ...current, plannedMinutes: cappedMinutes(short, t) });
  }
}
