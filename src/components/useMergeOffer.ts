// ASCEND: of een gemiste krachttraining in Week samen kan met een andere van deze week (I-382 stap 4). Alleen de
// afleiding doorgeven: de regels staan in engine/mergeSessions.ts en engine/mergeProposal.ts.

import { useCallback } from 'react';
import type { PlannedSession } from '../models/training';
import { bestMerge, type MergePlan } from '../engine/mergeSessions';
import { mergeInputsOf } from '../engine/mergeProposal';
import { isGymStrengthTemplate } from '../engine/templateRoles';
import { useAppData } from '../state/AppDataContext';
import { todayISO } from '../utils/dates';

// Het plan voor deze gemiste training, of niets: met de instelling uit, zonder gastheer, of als inhalen niet mag
// (`eligible`, dezelfde toets als Inhalen in het blad: catchUpEligibility).
export function useMergeOffer(): (session: PlannedSession, eligible: boolean) => MergePlan | undefined {
  const { plannedSessions, templates, sessionLogs, settings, openDraftId, templateById } = useAppData();
  return useCallback((session: PlannedSession, eligible: boolean) => {
    const today = todayISO();
    const template = templateById.get(session.templateId);
    const inputs = mergeInputsOf(settings);
    if (!eligible || !inputs.on || !template || !isGymStrengthTemplate(template) || session.scheduledDate >= today) return undefined;
    return bestMerge(session, { sessions: plannedSessions, templates, logs: sessionLogs, model: inputs.model, durations: inputs.durations, timeCap: inputs.timeCap, today, openDraft: openDraftId }, inputs.cap);
  }, [plannedSessions, templates, sessionLogs, settings, openDraftId, templateById]);
}

