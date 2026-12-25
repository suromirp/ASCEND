import { useCallback } from 'react';
import type { PlannedSession } from '../../../models/training';
import { topUpOfferFor, type TopUpPlan } from '../../../engine/forge/session/forgeShortfall';
import { slimStrategy } from '../../../engine/forge/session/forgeSlim';
import { activeStrengthStrategy } from '../../../engine/forge/program/strengthProgram';
import { strengthTrainingOn } from '../../../engine/forge/program/strengthTraining';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';

/**
 * The plan to add the sets of this missed training to a later one of this week, or nothing. `eligible` is the same
 * test as Inhalen in the sheet (catchUpEligibility).
 */
export function useTopUpOffer(): (session: PlannedSession, eligible: boolean) => TopUpPlan | undefined {
  const { plannedSessions, templates, sessionLogs, settings, openDraftId, program, strengthProgramStrategies } = useAppData();
  return useCallback((session: PlannedSession, eligible: boolean) => {
    const today = todayISO();
    const strategy = activeStrengthStrategy(strengthProgramStrategies);
    return topUpOfferFor(session, eligible, strengthTrainingOn({ strengthTraining: settings.strengthTraining }), {
      sessions: plannedSessions,
      templates,
      logs: sessionLogs,
      settings,
      program,
      today,
      openDraft: openDraftId,
      slimOf: (date) => slimStrategy(strategy, templates, { program, date }),
    });
  }, [plannedSessions, templates, sessionLogs, settings, openDraftId, program, strengthProgramStrategies]);
}
