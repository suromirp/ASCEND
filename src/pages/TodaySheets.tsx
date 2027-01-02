// The sheets and dialogs of Vandaag.

import { proposeOrTell } from '../components/core/scheduleOrTell';
import type { PlannedSession, SessionLog, SessionTemplate, SessionVariant } from '../models/training';
import { ExerciseLogger } from '../components/forge/exercises/ExerciseLogger';
import { RescheduleDialog } from '../components/week/RescheduleDialog';
import { WatchAskSheet } from '../components/integrations/WatchAskSheet';
import { usePlaceReason } from '../components/today/usePlaceReason';
import { resolveAfterRunQuestions } from '../engine/running/afterRun';
import { SessionActionSheet } from '../components/today/SessionActionSheet';
import { LogView } from '../components/history/LogView';
import type { ScheduleProposal } from '../engine/planning/scheduleProposals';
import type { Advice } from '../engine/today/adviceEngine';
import { isPlainWalk } from '../engine/history/sports';
import { todayISO } from '../utils/dates';
import { ProposalSheet } from '../components/planning/ProposalSheet';
import type { useAppData } from '../state/AppDataContext';
import type { useTodayActions } from '../components/today/useTodayActions';
import type { useWatchQuestion } from '../components/today/yourDay/useWatchQuestion';

type AppData = ReturnType<typeof useAppData>;

interface TodaySheetsProps {
  program: AppData['program'];
  settings: AppData['settings'];
  templateById: AppData['templateById'];
  loggingSession: PlannedSession | null;
  loggingTemplate: SessionTemplate | undefined;
  loggingVariant: SessionVariant;
  loggingAtForm: boolean;
  // Forge opens on "Verkorte versie".
  loggingShort: boolean;
  setLoggingShort: (short: boolean) => void;
  setLoggingSession: (session: PlannedSession | null) => void;
  setLoggingVariant: (variant: SessionVariant) => void;
  setLoggingAtForm: (atForm: boolean) => void;
  watchAskOpen: boolean;
  setWatchAskOpen: (open: boolean) => void;
  watchQuestion: ReturnType<typeof useWatchQuestion>;
  actionSheetSession: PlannedSession | null;
  actionSheetTemplate: SessionTemplate | undefined;
  actionSheetLog: SessionLog | undefined;
  setActionSheetSession: (session: PlannedSession | null) => void;
  briefingFor: string | null;
  openLog: SessionLog | null;
  setOpenLog: (log: SessionLog | null) => void;
  shorter: { advice: Advice; lines: string[] } | null;
  setShorter: (shorter: null) => void;
  pendingProposal: ScheduleProposal | null;
  setPendingProposal: (proposal: ScheduleProposal | null) => void;
  suggestMoves: AppData['suggestMoves'];
  applyProposal: (proposal: ScheduleProposal) => Promise<boolean>;
  showFailure: AppData['showFailure'];
  proposeBackOnPlan: AppData['proposeBackOnPlan'];
  undoLog: AppData['undoLog'];
  isQuickComplete: ReturnType<typeof useTodayActions>['isQuickComplete'];
  startSession: ReturnType<typeof useTodayActions>['startSession'];
  handleMove: ReturnType<typeof useTodayActions>['handleMove'];
  handleSuggestion: ReturnType<typeof useTodayActions>['handleSuggestion'];
  handleSkip: ReturnType<typeof useTodayActions>['handleSkip'];
  onWalkDone: (session: PlannedSession, template: SessionTemplate) => void;
}

// Every layer Vandaag can open above its cards.
export function TodaySheets({ program, settings, templateById, loggingSession, loggingTemplate, loggingVariant, loggingAtForm, loggingShort, setLoggingShort, setLoggingSession, setLoggingVariant, setLoggingAtForm, watchAskOpen, setWatchAskOpen, watchQuestion, actionSheetSession, actionSheetTemplate, actionSheetLog, setActionSheetSession, briefingFor, openLog, setOpenLog, shorter, setShorter, pendingProposal, setPendingProposal, suggestMoves, applyProposal, showFailure, proposeBackOnPlan, undoLog, isQuickComplete, startSession, handleMove, handleSuggestion, handleSkip, onWalkDone }: TodaySheetsProps) {
  const place = usePlaceReason(actionSheetSession);
  return (
    <>
      {loggingSession && loggingTemplate && (
        <ExerciseLogger
          key={loggingSession.id}
          template={loggingTemplate}
          plannedSessionId={loggingSession.id}
          scheduledDate={loggingSession.scheduledDate}
          program={program}
          initialVariant={loggingVariant}
          startAtForm={loggingAtForm}
          startShort={loggingShort}
          onClose={() => { setLoggingSession(null); setLoggingShort(false); }}
        />
      )}


      {watchAskOpen && watchQuestion && (
        <WatchAskSheet
          key={watchQuestion.question.entry.externalId}
          log={watchQuestion.question.log}
          template={watchQuestion.template}
          mode={resolveAfterRunQuestions(settings.afterRunQuestions)}
          canReject={watchQuestion.canReject}
          onAnswer={watchQuestion.answer}
          onReject={watchQuestion.reject}
          onClose={() => setWatchAskOpen(false)}
        />
      )}
      {actionSheetSession && actionSheetTemplate && (
        <SessionActionSheet
          session={actionSheetSession}
          openBriefing={briefingFor === actionSheetSession.id}
          template={actionSheetTemplate}
          program={program}
          quickComplete={isQuickComplete(actionSheetTemplate)}
          placeReason={place}
          completedLog={actionSheetLog}
          onOpenLog={actionSheetLog ? () => setOpenLog(actionSheetLog) : undefined}
          onDoneAsPlanned={!actionSheetLog && actionSheetSession.scheduledDate <= todayISO() && isPlainWalk(actionSheetTemplate)
            ? () => {
                onWalkDone(actionSheetSession, actionSheetTemplate);
                setActionSheetSession(null);
              }
            : undefined}
          onStart={(variant, feel, durationMinutes, extra) => {
            startSession(actionSheetSession, actionSheetTemplate, variant, feel, durationMinutes, extra);
            setActionSheetSession(null);
          }}
          onLog={(variant) => {
            setLoggingVariant(variant);
            setLoggingAtForm(true);
            setLoggingSession(actionSheetSession);
            setActionSheetSession(null);
          }}
          onMove={(date) => {
            handleMove(actionSheetSession.id, date);
            setActionSheetSession(null);
          }}
          suggestions={suggestMoves(actionSheetSession.id)}
          onPickSuggestion={(sug) => {
            handleSuggestion(sug);
            setActionSheetSession(null);
          }}
          onSkip={() => {
            handleSkip(actionSheetSession.id);
            setActionSheetSession(null);
          }}
          onBackOnPlan={() => {
            const proposal = proposeOrTell(() => proposeBackOnPlan(actionSheetSession.id), showFailure);
            if (proposal?.resolved && proposal.changes.length === 1) void applyProposal(proposal);
            else if (proposal && proposal.changes.length > 0) setPendingProposal(proposal);
            setActionSheetSession(null);
          }}
          onUndo={() => {
            if (actionSheetLog) undoLog(actionSheetLog.id);
            setActionSheetSession(null);
          }}
          onClose={() => setActionSheetSession(null)}
        />
      )}
      {openLog && (
        <LogView log={openLog} templateName={templateById.get(openLog.templateId)?.name ?? openLog.templateId} onClose={() => setOpenLog(null)} />
      )}

      {shorter && (
        <ProposalSheet
          advice={shorter.advice}
          eyebrow="Minder tijd vandaag"
          summary={shorter.advice.effect}
          extraLines={shorter.lines}
          extraTitle="Wat er vandaag verandert"
          onClose={() => setShorter(null)}
        />
      )}

      {pendingProposal && (
        <RescheduleDialog
          proposal={pendingProposal}
          onApply={() => {
            void applyProposal(pendingProposal);
            setPendingProposal(null);
          }}
          onCancel={() => setPendingProposal(null)}
        />
      )}
    </>
  );
}
