// The settings the first proposal of the start passes on.

import type { SessionLog } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';
import { placementStartDate, resolveEveningBefore } from '../today/eveningBefore';
import { toISODate } from '../../utils/dates';
import type { BudgetSettings, FirstPlanSetup } from '../planning/firstPlan';

// The marathon only goes along with a distance. The strength model is never in the patch: it is made in memory and
// would put back the whole model at Akkoord. After Akkoord the start writes the level (`setup.levelEntry`) apart, read
// fresh and only added (storage/forge/strengthLevelWrite.ts#writeStartLevel).
export function startSettingsPatch(setup: FirstPlanSetup) {
  const { marathonRaceType, marathonTargetDate, marathonTargetTimeMinutes, ...settings } = setup.settings;
  return {
    ...settings,
    ...(marathonRaceType ? { marathonRaceType, marathonTargetDate, marathonTargetTimeMinutes } : {}),
  };
}

/** What the start knows already: your logs and the choices you made before. The first plan only reads it. */
export function knownAtStart(stored: { beginnerStart?: unknown; strengthStart?: unknown; strengthModel?: unknown; ambition?: unknown; kindAmount?: unknown; eveningBeforeTime?: string; leavePeriods?: readonly LeavePeriod[] } & BudgetSettings, logs: readonly SessionLog[], now = new Date()) {
  const { beginnerStart, strengthStart, strengthModel, leavePeriods } = stored;
  // The first day the planning run can use, as storage/core/databaseHorizon.ts counts it.
  const from = placementStartDate(toISODate(now), now, resolveEveningBefore(stored).time);
  // More or less than the plan, by your own choice. An empty register is none.
  const ownAmounts = (stored.ambition !== undefined && stored.ambition !== 'standaard') || Object.keys(stored.kindAmount ?? {}).length > 0;
  const { weekBudget, heartRate, heartRateHistory, zoneAnswers, waves, enabledSports } = stored;
  return { logs, beginnerStart, strengthStart, strengthModel, leavePeriods, ownAmounts, budget: { weekBudget, heartRate, heartRateHistory, zoneAnswers, waves, enabledSports }, from };
}
