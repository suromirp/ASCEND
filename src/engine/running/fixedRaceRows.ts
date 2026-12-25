import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';
import { hasRole, type RoleCarrier } from '../planning/templateRoles';
import { free, RACE_TEMPLATE_ID } from './ladderRaceDays';

/** The days ahead of the races you fixed or moved yourself, with or without a goal on that day. */
export function fixedRaceDays(sessions: readonly PlannedSession[], today: string): string[] {
  return sessions.filter((s) => s.templateId === RACE_TEMPLATE_ID && s.status !== 'skipped' && !free(s) && s.scheduledDate >= today).map((s) => s.scheduledDate);
}

/** True when this training is too heavy for the legs on this day, because a race you fixed stands on the next. */
export function heavyBeforeFixedRace(template: RoleCarrier | undefined, date: string, sessions: readonly PlannedSession[]): boolean {
  return !!template && hasRole(template, 'before_race_out') && fixedRaceDays(sessions, date).includes(addDays(date, 1));
}

/** The goal of a race you moved came along to its new day. When that day has a race of its own, there or moved on, it is the goal of that one. */
export function goalFollowed(race: PlannedSession, blocks: readonly { raceDate: string }[], sessions: readonly PlannedSession[]): boolean {
  return blocks.some((b) => b.raceDate === race.scheduledDate)
    && !sessions.some((s) => s.id !== race.id && s.templateId === RACE_TEMPLATE_ID && (s.scheduledDate === race.scheduledDate || s.movedFromDate === race.scheduledDate));
}
