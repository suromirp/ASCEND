// ASCEND: wat een Krachtblok nog zou veranderen in deze en volgende week (de bevestigde weken). Eén hook voor de laatste
// stap van de wizard en het blad Krachtblok, zodat beide hetzelfde voorstel tonen (engine/strengthScheduling.ts rekent).
import { useMemo } from 'react';
import { ISSUE_NOT_ALL_PLACED } from '../../engine/proposalIssues';
import { placementStartDate, resolveEveningBefore } from '../../engine/eveningBefore';
import { noDayLine } from '../../engine/strengthBlockChange';
import { computeStrengthPlacementPlanForCommittedRange } from '../../engine/strengthScheduling';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';
import { planningAvailability } from '../../engine/timeBudget';

export function useCommittedRange(strategy: StrengthProgramStrategy | undefined) {
  const { templates, plannedSessions, sessionLogs, goalEngineConfig, goalOverviews, program, settings } = useAppData();
  const eveningTime = resolveEveningBefore(settings).time;
  const committed = useMemo(
    () => (strategy ? computeStrengthPlacementPlanForCommittedRange(strategy, plannedSessions, templates, planningAvailability(goalEngineConfig.availability, settings.restDay), sessionLogs, placementStartDate(todayISO(), new Date(), eveningTime), goalOverviews, program, goalEngineConfig.strategy.sameDayPairingPreference) : undefined),
    [strategy, plannedSessions, templates, goalEngineConfig.availability, settings.restDay, eveningTime, goalEngineConfig.strategy.sameDayPairingPreference, sessionLogs, goalOverviews, program],
  );
  const nothing = !committed || committed.changes.length === 0;
  const blocked = nothing && committed?.issue === ISSUE_NOT_ALL_PLACED;
  const noDay = noDayLine(committed?.consequences);
  return { committed, nothing, blocked, noDay, plannedSessions, templates };
}
