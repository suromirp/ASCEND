// What a change of a goal means for the race days you fixed yourself (engine/goals/fixedRaceDays.ts): the question
// that comes before the proposal, and what the proposal says about a day that stays or goes.

import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession } from '../../models/training';
import { asKeptRaces, racesLosingTheirGoal, type FixedRaceDay } from '../../engine/goals/fixedRaceDays';
import { goalsText } from '../../text/goals';
import { joinNL } from '../../utils/joinNL';
import { formatWeekdayDayMonthNL } from '../../utils/dates';
import { PlannedSessionsRepo, SessionLogsRepo, TrainingGoalsRepo } from '../core/database';

interface Change { goals?: TrainingGoal[]; dropRaces?: string[] }

export async function storeKeptRaces(kept: string[] | undefined): Promise<void> {
  if (!kept?.length) return;
  for (const s of await PlannedSessionsRepo.getAll()) {
    const [after] = asKeptRaces([s], kept);
    if (after !== s) await PlannedSessionsRepo.put(after);
  }
}

export async function fixedRacesFor(
  input: Change,
  goalsAfter: (stored: TrainingGoal[], changed: TrainingGoal[] | undefined) => TrainingGoal[],
  sessions: PlannedSession[],
  anchor: string | undefined,
  today: string,
): Promise<{ asks?: FixedRaceDay[]; notes: string[]; goes?: string }> {
  if (!input.goals?.length) return { notes: [] };
  const [goals, logs] = await Promise.all([TrainingGoalsRepo.getAll(), SessionLogsRepo.getAll()]);
  const races = racesLosingTheirGoal({ sessions, goalsBefore: goals, goalsAfter: goalsAfter(goals, input.goals), logged: new Set(logs.map((l) => l.plannedSessionId)), today });
  const going = races.filter((r) => input.dropRaces?.includes(r.id)).map((r) => formatWeekdayDayMonthNL(r.date));
  const { goes, goesMany, restStays } = goalsText.fixedRace;
  return {
    ...(going.length > 0 ? { goes: `${(going.length === 1 ? goes : goesMany)(joinNL(going))} ${restStays}` } : {}),
    ...(races.length > 0 && !input.dropRaces ? { asks: races } : {}),
    // Past the day of the main goal the difference itself already says that it stays.
    notes: races
      .filter((r) => !input.dropRaces?.includes(r.id) && !(anchor && r.date >= anchor))
      .map((r) => goalsText.fixedRace.stays(formatWeekdayDayMonthNL(r.date))),
  };
}
