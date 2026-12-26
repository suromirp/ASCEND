// The recovery after a race, a trek or a closed goal, as the planner and the week check read it. Pure.

import type { TrainingGoal } from '../../models/goals';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { closingRecoveryOf, isTrekClosing, recoversAfterClosing } from '../goals/goalClosingState';
import { goalPlanRole, isPlanned, isRaceGoal } from '../goals/goalLabels';
import { planPassed } from '../goals/mainGoal';
import { RECOVERY_REST_DAYS } from '../goals/raceWindow';
import { plannedTreks, trekEnd, trekPhasesOn, trekRecoveryDays } from '../planning/trekPhases';
import { calmGoalDaysOn } from './calmGoalDays';
import { raceBuildUpOn, raceRecoveryDays } from './raceBuildUp';

export interface BlockSettings { calmStart?: unknown; calmLadder?: unknown; trekPhases?: unknown; raceBuildUp?: unknown; calmGoalDays?: unknown }

/** Recovery after a goal (rule AFTER-GOAL): `days` days after `date` without hard training or heavy leg
 * strength. After a closing it runs to `until`, with `restDays` of rest first. */
export interface AfterGoalWindow {
  date: string;
  days: number;
  /** Rest: day 1 up to this day only a recovery training or walking (dayRules, cause recovery). */
  restDays?: number;
  /** Calm: up to this day no short leg strength either; after it the stage back, where it may. */
  calmDays?: number;
  /** The block of a race waits until it is over: a trek that counts in the phases (engine/planning/trekPhases.ts). */
  blockWaits?: true;
  /** For the notice. */
  noun?: 'wedstrijd' | 'tocht' | 'doel';
  /** A race whose recovery also keeps the hard runs and tests of another race away (raceBuildUp.ts). */
  careful?: true;
  /** With the Akkoord of calmGoalDays.ts: the days after this goal with only light training. */
  calmAfter?: number;
}

/** Kept apart from the blocks: a block is gone the day after its race, the recovery runs on. Only goals
 * that were in the plan count. A closed goal with a recovery on its closing (closingRecoveryOf) gets the
 * whole period, also the main goal and a trek. */
export function afterGoalWindows(goals: TrainingGoal[], mainGoalId: string | undefined, anchor: string | undefined, today: string, settings?: BlockSettings): AfterGoalWindow[] {
  const out: AfterGoalWindow[] = [];
  const calmAfter = (g: TrainingGoal) => (calmGoalDaysOn(settings) && (isRaceGoal(g) || isTrekClosing(g)) ? { calmAfter: isRaceGoal(g) ? raceRecoveryDays(g, true) : trekRecoveryDays(g) } : {});
  for (const g of goals) {
    const closed = closingRecoveryOf(g);
    if (closed) {
      const date = addDays(closed.from, -1);
      // Through the Sunday of that week: a new direction starts the Monday after, so the days in between
      // belong to the stage back.
      const end = addDays(mondayOfWeek(closed.until), 6);
      if (end < today) continue;
      out.push({ date, days: daysBetween(date, end), restDays: RECOVERY_REST_DAYS, calmDays: daysBetween(date, closed.noHardUntil), ...(trekPhasesOn(settings) && isTrekClosing(g) ? { blockWaits: true as const } : {}), noun: isTrekClosing(g) ? 'tocht' : isRaceGoal(g) ? 'wedstrijd' : 'doel', ...calmAfter(g) });
      continue;
    }
    // A main goal the plan goes on past was in the plan, whatever you agreed to for treks.
    const passed = planPassed(g) && g.status === 'active';
    if (((trekPhasesOn(settings) && plannedTreks([g], mainGoalId).length > 0) || (passed && isTrekClosing(g))) && g.targetDate && !(anchor && g.targetDate >= anchor)) {
      const date = trekEnd({ ...g, targetDate: g.targetDate });
      const days = trekRecoveryDays(g);
      if (days > 0 && date >= addDays(today, -days)) out.push({ date, days, blockWaits: true, noun: 'tocht', ...calmAfter(g) });
      continue;
    }
    if (!recoversAfterClosing(g) || !g.targetDate || !isRaceGoal(g) || (!passed && (g.id === mainGoalId || goalPlanRole(g, mainGoalId) === 'main'))) continue;
    if (anchor && g.targetDate >= anchor) continue;
    if (!passed && !isPlanned(g, mainGoalId)) continue;
    const careful = raceBuildUpOn(settings);
    const days = raceRecoveryDays(g, careful);
    // Its last week is quiet as a whole, so with the consent it counts until that Sunday.
    const until = careful ? addDays(mondayOfWeek(addDays(g.targetDate, days)), 6) : addDays(g.targetDate, days);
    if (days > 0 && until >= today) out.push({ date: g.targetDate, days, ...(careful ? { careful: true as const } : {}), ...calmAfter(g) });
  }
  return out;
}
