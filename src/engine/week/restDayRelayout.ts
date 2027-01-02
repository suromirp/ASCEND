// Older data can hold an empty weekday that the plan was not laid out for yet. Then every session that the system
// planned goes to the day its slot has in the new spread. They stay the system's own, without a lock or a fixed
// length. What you moved, skipped or accepted, logged sessions and past days stay.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, isoWeekday, mondayOfWeek } from '../../utils/dates';
import { patternSlotOf } from '../planning/programLayout';
import { tooEarlyFor } from './openDays';

export interface RelayoutInput {
  today: string;
  // The day of the main goal: nothing is laid out on it or after it.
  anchor?: string;
  // The first day something new may go on (engine/today/eveningBefore.ts). Absent: today.
  placeFrom?: string;
  logged: Set<string | undefined>;
  // The weekday of each pattern slot for the new rest day.
  slotDays: Map<string, number>;
  templates: readonly SessionTemplate[];
}

/**
 * Every open session that the system planned, on the day its slot has for the new rest day, inside its own week.
 * Returns only the rows that change.
 */
export function relayoutForRestDay(sessions: PlannedSession[], input: RelayoutInput): PlannedSession[] {
  const out: PlannedSession[] = [];
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  for (const s of sessions) {
    if (s.scheduledDate < input.today || input.logged.has(s.id) || s.status === 'moved' || s.lock || s.leave) continue;
    const to = input.slotDays.get(patternSlotOf(s.templateId));
    if (!to || isoWeekday(s.scheduledDate) === to) continue;
    const date = addDays(mondayOfWeek(s.scheduledDate), to - 1);
    if (date < (input.placeFrom ?? input.today) || (input.anchor && date >= input.anchor)) continue;
    // Just after illness nothing heavy goes to a calm day: it stays where it is, and the planning run finds it a day if needed.
    if (tooEarlyFor(date, byId.get(s.templateId))) continue;
    // A leg swap of the race block starts over: no mark, and the full length again.
    const { raceBlock: mark, ...rest } = s;
    const fresh: PlannedSession = { ...rest, scheduledDate: date, weekStartDate: mondayOfWeek(date) };
    if (mark?.short) delete fresh.plannedMinutes;
    out.push(fresh);
  }
  return out;
}
