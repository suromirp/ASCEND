// ASCEND: of een gemiste krachttraining in Week sets kan bijvullen in een latere van deze week (I-387). Alleen de
// afleiding doorgeven: de regels staan in engine/forgeShortfall.ts en engine/topUpProposal.ts.

import { useCallback } from 'react';
import type { PlannedSession } from '../models/training';
import { bestTopUp, type TopUpPlan } from '../engine/forgeShortfall';
import { slimStrategy } from '../engine/forgeSlim';
import { activeStrengthStrategy } from '../engine/strengthProgram';
import { strengthTrainingOn } from '../engine/strengthTraining';
import { useAppData } from '../state/AppDataContext';
import { todayISO } from '../utils/dates';

// Het plan voor deze gemiste training, of niets: met de instelling uit, bij het krachtdoel Kracht, zonder ontvanger, of
// als inhalen niet mag (`eligible`, dezelfde toets als Inhalen in het blad: catchUpEligibility).
export function useTopUpOffer(): (session: PlannedSession, eligible: boolean) => TopUpPlan | undefined {
  const { plannedSessions, templates, sessionLogs, settings, openDraftId, program, strengthProgramStrategies } = useAppData();
  return useCallback((session: PlannedSession, eligible: boolean) => {
    const today = todayISO();
    if (!eligible || session.scheduledDate >= today || !strengthTrainingOn({ strengthTraining: settings.strengthTraining })) return undefined;
    const strategy = activeStrengthStrategy(strengthProgramStrategies);
    return bestTopUp(session, {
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
