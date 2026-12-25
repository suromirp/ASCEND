import { useCallback } from 'react';
import type { PlannedSession } from '../../models/training';
import { bestMerge, type MergePlan } from '../../engine/history/mergeSessions';
import { mergeInputsOf } from '../../engine/history/mergeProposal';
import { isGymStrengthTemplate } from '../../engine/planning/templateRoles';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';

// Undefined with the setting off, without a host, or when catching up is not allowed (`eligible`, the same check as
// catching up in the sheet).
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

