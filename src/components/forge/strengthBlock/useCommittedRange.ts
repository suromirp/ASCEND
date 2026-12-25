/**
 * What a Krachtblok would still change in this week and the next, the confirmed weeks. One hook for the last step of
 * the wizard and the sheet Krachtblok, so both show the same proposal.
 */
import { useMemo } from 'react';
import { ISSUE_NOT_ALL_PLACED } from '../../../engine/planning/proposalIssues';
import { placementStartDate, resolveEveningBefore } from '../../../engine/today/eveningBefore';
import { noDayLine } from '../../../engine/forge/program/strengthBlockChange';
import { computeStrengthPlacementPlanForCommittedRange } from '../../../engine/forge/program/strengthScheduling';
import { firstOpenDay, startedNow } from '../../../engine/forge/program/strengthProgram';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { useAppData } from '../../../state/AppDataContext';
import { strengthBlockText } from '../../../text/strengthBlock';
import { formatDateNL, todayISO } from '../../../utils/dates';
import { floorWeeks, openWeeks } from '../../../engine/week/floorWeeks';
import { planningAvailability } from '../../../engine/week/timeBudget';

export function useCommittedRange(strategy: StrengthProgramStrategy | undefined) {
  const { templates, plannedSessions, sessionLogs, goalEngineConfig, goalOverviews, program, planChangeLog, settings } = useAppData();
  const floors = useMemo(() => floorWeeks(planChangeLog, plannedSessions), [planChangeLog, plannedSessions]);
  const eveningTime = resolveEveningBefore(settings).time;
  const committed = useMemo(
    () => (strategy ? computeStrengthPlacementPlanForCommittedRange(strategy, plannedSessions, templates, planningAvailability(goalEngineConfig.availability, settings.restDay), sessionLogs, placementStartDate(todayISO(), new Date(), eveningTime), goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference, settings.leavePeriods, floors) : undefined),
    [strategy, plannedSessions, templates, goalEngineConfig.availability, settings.restDay, settings.leavePeriods, eveningTime, goalEngineConfig.strategy.sameDayPairingPreference, sessionLogs, goalOverviews, program, floors],
  );
  const nothing = !committed || committed.changes.length === 0;
  const blocked = nothing && committed?.issue === ISSUE_NOT_ALL_PLACED;
  const noDay = noDayLine(committed?.consequences);
  // Starting now moves the end too, so the question says both.
  const moved = strategy ? startedNow(strategy, firstOpenDay(todayISO(), floors), strategy.updatedAt) : undefined;
  const text = strengthBlockText.startNow;
  const startsNow = moved?.plannedEndDate ? `${text.dates(formatDateNL(moved.startDate), formatDateNL(moved.plannedEndDate))} ${text.after}` : undefined;
  return { weeks: openWeeks(floors, todayISO()), committed, nothing, blocked, noDay, startsNow, plannedSessions, templates };
}
