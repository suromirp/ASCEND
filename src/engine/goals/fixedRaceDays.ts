// A race day you fixed yourself, whose goal goes or gets another day. It never leaves the plan without your answer, so
// the change asks first (2026-12-23-a-fixed-race-day-stays-until-you-answer.md).

import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession } from '../../models/training';
import { RACE_TEMPLATE_ID } from '../running/ladderRaceDays';
import { isOtherRace } from '../running/ladderRaces';
import { lockLevel } from '../week/weekValidator';
import { isPlanned, isRaceGoal } from './goalLabels';

/** `moves`: its goal gets another day instead of going. */
export interface FixedRaceDay { id: string; date: string; moves?: true }

// A race you moved belongs to the goal on its new day when that has followed, and else to the goal of the day it came from.
const goalDayOf = (s: PlannedSession, goalDays: ReadonlySet<string>) => (goalDays.has(s.scheduledDate) ? s.scheduledDate : s.movedFromDate ?? s.scheduledDate);

/**
 * A race you keep lets go of the day it came from, or it would stand in for a new goal on that day. Your lock makes it
 * stay, so it needs no other mark.
 */
export function asKeptRaces(sessions: PlannedSession[], kept: readonly string[] | undefined): PlannedSession[] {
  if (!kept?.length) return sessions;
  return sessions.map((s) => {
    if (!s.movedFromDate || !s.lock || !kept.includes(s.id)) return s;
    const { movedFromDate: _from, ...rest } = s;
    void _from;
    return { ...rest, status: 'planned' };
  });
}

interface Input {
  sessions: readonly PlannedSession[];
  goalsBefore: readonly TrainingGoal[];
  goalsAfter: readonly TrainingGoal[];
  logged: Set<string | undefined>;
  today: string;
}

const raceDays = (goals: readonly TrainingGoal[]) =>
  new Set(goals.flatMap((g) => (g.status === 'active' && g.targetDate && (isRaceGoal(g) || isOtherRace(g)) && isPlanned(g, undefined) ? [g.targetDate] : [])));

/** Only a day that loses its goal by this change. One you kept earlier is not asked about again. */
export function racesLosingTheirGoal({ sessions, goalsBefore, goalsAfter, logged, today }: Input): FixedRaceDay[] {
  const was = raceDays(goalsBefore);
  const now = raceDays(goalsAfter);
  const moved = new Set(goalsBefore.filter((g) => raceDays(goalsAfter.filter((a) => a.id === g.id)).size > 0).map((g) => g.targetDate));
  return sessions
    .filter((s) => s.templateId === RACE_TEMPLATE_ID && s.status !== 'skipped' && lockLevel(s, logged, today) === 1 && was.has(goalDayOf(s, was)) && !now.has(goalDayOf(s, was)) && !now.has(s.scheduledDate))
    .map((s): FixedRaceDay => ({ id: s.id, date: s.scheduledDate, ...(moved.has(goalDayOf(s, was)) ? { moves: true as const } : {}) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}
