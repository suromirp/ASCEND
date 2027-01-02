// The actions of Vandaag on a planned training.

import type { StrengthDoneExtra } from '../forge/session/StrengthDoneElsewhere';
import { proposeOrTell } from '../core/scheduleOrTell';
import { tickOff } from '../../state/logSave';
import { todayISO } from '../../utils/dates';
import { resolveVariantDuration } from '../../engine/planning/substitutions';
import type { PlannedSession, SessionTemplate, SessionVariant, SubjectiveFeel } from '../../models/training';
import type { ScheduleProposal } from '../../engine/planning/scheduleProposals';
import { askOfSuggestion, decideMove, dragEligibility } from '../../engine/week/weekDrag';
import { keptAsk, keptRefusal, type MoveSuggestion } from '../../engine/week/moveSuggestions';
import { twiceAfterMove } from '../../engine/week/twiceInWeek';
import type { useAppData } from '../../state/AppDataContext';

type AppData = ReturnType<typeof useAppData>;

interface TodayActionsInput {
  settings: AppData['settings'];
  sessionLogs: AppData['sessionLogs'];
  plannedSessions: AppData['plannedSessions'];
  templateById: AppData['templateById'];
  program: AppData['program'];
  strengthExternal: AppData['strengthExternal'];
  moveContext: AppData['moveContext'];
  moveSession: AppData['moveSession'];
  applyProposal: (proposal: ScheduleProposal) => Promise<boolean>;
  proposeSkip: AppData['proposeSkip'];
  logSession: AppData['logSession'];
  showFailure: AppData['showFailure'];
  tickNotice: Parameters<typeof tickOff>[2];
  setPendingProposal: (proposal: ScheduleProposal) => void;
  setLoggingVariant: (variant: SessionVariant) => void;
  setLoggingAtForm: (atForm: boolean) => void;
  setLoggingSession: (session: PlannedSession) => void;
}

// What Vandaag does with a training: move, skip, start or tick off.
export function useTodayActions({ settings, sessionLogs, plannedSessions, templateById, program, strengthExternal, moveContext, moveSession, applyProposal, proposeSkip, logSession, showFailure, tickNotice, setPendingProposal, setLoggingVariant, setLoggingAtForm, setLoggingSession }: TodayActionsInput) {
  // A clean move applies at once with undo; anything that pushes another session asks first.
  function handleMove(sessionId: string, date: string) {
    // A gym training moved to a day without a gym asks first, with Akkoord; same question as in Week.
    const session = plannedSessions.find((s) => s.id === sessionId);
    const tpl = session ? templateById.get(session.templateId) : undefined;
    const eligible = session && tpl ? dragEligibility(session, tpl, { logged: sessionLogs.some((l) => l.plannedSessionId === session.id), today: todayISO(), periods: settings.leavePeriods }) : undefined;
    const context = moveContext();
    // A closed day (fever, after your goal): no move, with the same sentence as dragging in Week.
    const refused = keptRefusal(context, tpl, date, todayISO());
    if (refused) { showFailure('Niet verplaatst.', refused); return; }
    const moved = proposeOrTell(() => moveSession(sessionId, date), showFailure);
    if (!moved) return;
    const decision = decideMove(moved, { askAlways: eligible?.ok ? eligible.askAlways : undefined, extraAsk: keptAsk(context, tpl, date, todayISO()), restDay: settings.restDay ?? 1, twice: twiceAfterMove(session, date, { sessions: plannedSessions, logs: sessionLogs, templateById, today: todayISO(), leave: settings.leavePeriods, illness: settings.illnessEpisodes })?.ask });
    if (decision.action === 'apply') void applyProposal(decision.proposal);
    else if (decision.action === 'ask') setPendingProposal(decision.proposal);
  }

  function handleSuggestion(suggestion: MoveSuggestion) {
    const asked = askOfSuggestion(suggestion);
    if (asked) setPendingProposal(asked);
    else void applyProposal(suggestion.proposal);
  }

  function handleSkip(sessionId: string) {
    const skip = proposeOrTell(() => proposeSkip(sessionId), showFailure);
    if (skip) setPendingProposal(skip);
  }

  // With strength "Bijgehouden in MacroFactor" on, starting a strength session logs it in one tap without
  // ExerciseLogger.
  function isQuickComplete(template?: SessionTemplate) {
    return template?.type === 'strength' && strengthExternal;
  }

  function startSession(session: PlannedSession, template: SessionTemplate, variant: SessionVariant, feel?: SubjectiveFeel, durationMinutes?: number, extra?: StrengthDoneExtra) {
    if (isQuickComplete(template)) {
      // With a time limit and an outcome at the top.
      void tickOff(logSession, {
        plannedSessionId: session.id,
        templateId: template.id,
        type: template.type,
        variant,
        durationMinutes: durationMinutes ?? resolveVariantDuration(template, variant, session.scheduledDate, program),
        subjectiveFeel: feel,
        rpe: extra?.rpe,
        strengthRir: extra?.rir,
        // Ticked off afterwards: it happened on its own day.
        completedDate: session.scheduledDate < todayISO() ? session.scheduledDate : undefined,
      }, tickNotice);
    } else {
      setLoggingVariant(variant);
      setLoggingAtForm(false);
      setLoggingSession(session);
    }
  }

  return { handleMove, handleSuggestion, handleSkip, isQuickComplete, startSession };
}
