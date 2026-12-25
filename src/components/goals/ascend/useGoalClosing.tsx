// Closing a goal from Vandaag, Ascend and "Eerdere doelen". Akkoord on the sheet is the Akkoord on the proposal, so
// the plan is applied at once (`direct`), with the notice and undo. "Niets plannen" lets the plan end on the last day
// of the recovery and never agrees to waves. "Uitslag wijzigen" and "Tijd uit je log overnemen" store only the
// result, without a proposal.

import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import type { TrainingGoal } from '../../../models/goals';
import { goalDetailsOf } from '../../../engine/goals/goalLabels';
import {
  GOAL_CLOSING_TEXT, buildClosing, closingAdvice, closingAdviceId, closingFormStart, closingLogOffer, closingNextOf, closingResult,
  closingRow, closingView, closingVisibleOnToday, directionStartAfter, openClosing,
} from '../../../engine/goals/goalClosing';
import { wavesConsentPatch } from '../../../engine/goals/noGoalWaves';
import { todayISO } from '../../../utils/dates';
import { useHorizonChange } from '../useHorizonChange';
import { GoalClosingSheet, type ClosingForm } from './GoalClosingSheet';

export function useGoalClosing({ onNewGoal, onMoveDate }: {
  /** After Akkoord with "Nieuw doel". */
  onNewGoal: () => void;
  /** "Verzet? Wijzig de datum.": the proposal that changes the date. */
  onMoveDate: (goal: TrainingGoal) => void;
}): {
  open: (goalId: string, mode?: 'close' | 'result') => void;
  takeFromLog: (goalId: string) => Promise<void>;
  note: string | null;
  clearNote: () => void;
  sheet: ReactNode;
  busy: boolean;
} {
  const { trainingGoals, sessionLogs, plannedSessions, templates, settings, planGoalChange, setGoalResult, respondToAdvice } = useAppData();
  const horizon = useHorizonChange();
  const [state, setState] = useState<{ goalId: string; mode: 'close' | 'result' } | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const today = todayISO();
  const goal = state ? trainingGoals.find((g) => g.id === state.goalId) : undefined;
  const result = useMemo(() => (goal ? closingResult(goal, sessionLogs, plannedSessions, templates) : {}), [goal, sessionLogs, plannedSessions, templates]);

  const takeFromLog = useCallback(async (goalId: string) => {
    const g = trainingGoals.find((x) => x.id === goalId);
    const offer = g ? closingLogOffer(g, sessionLogs, plannedSessions, templates) : undefined;
    if (!g || !offer) return;
    await setGoalResult(goalId, { outcome: 'done', minutes: offer.minutes, logId: offer.logId });
    setFlash(GOAL_CLOSING_TEXT.saved);
  }, [trainingGoals, sessionLogs, plannedSessions, templates, setGoalResult]);

  let sheet: ReactNode = null;
  if (state && goal) {
    const initial: ClosingForm = closingFormStart(goal, result, state.mode);
    const viewFor = (form: ClosingForm) => closingView({
      goal, goals: trainingGoals, result: form.fromLog ? result : {}, outcome: form.outcome, daysDone: form.daysDone, next: form.next, today,
      planned: plannedSessions, templates, settings,
    });
    const close = () => setState(null);
    const accept = (form: ClosingForm) => {
      const g = goal;
      setState(null);
      if (state.mode === 'result') {
        void setGoalResult(g.id, { outcome: form.outcome, minutes: form.minutes, logId: form.fromLog ? result.log?.id : undefined, daysDone: form.daysDone })
          .then(() => setFlash(GOAL_CLOSING_TEXT.saved));
        return;
      }
      const view = viewFor(form);
      const next = closingNextOf(view, form.next);
      const closing = buildClosing({
        goal: g, outcome: form.outcome, minutes: form.minutes, logId: form.fromLog ? result.log?.id : undefined, daysDone: form.daysDone,
        next, today, now: new Date().toISOString(),
      });
      // "Fit blijven": the direction starts after the recovery, and the consent to waves goes into the same Akkoord.
      // It is added here because withWavesConsent skips goal_closed.
      const direction = next === 'direction'
        ? { settings: { direction: 'maintain' as const, directionStart: directionStartAfter(closing.recovery, today), ...wavesConsentPatch } }
        : {};
      void horizon.propose(
        () => planGoalChange(g.id, { close: { closing, notes: view.proposalLines, ...direction } }),
        {
          eyebrow: GOAL_CLOSING_TEXT.sheetEyebrow, ask: 'always', direct: true, declined: GOAL_CLOSING_TEXT.declined,
          onStored: () => { if (next === 'goal') onNewGoal(); },
        },
      );
    };
    sheet = (
      <GoalClosingSheet
        key={`${goal.id}-${state.mode}`}
        mode={state.mode}
        initial={initial}
        viewFor={viewFor}
        km={goalDetailsOf(goal).distanceKm}
        busy={horizon.busy}
        onAccept={accept}
        onDecline={() => {
          void respondToAdvice(closingAdvice(goal), 'declined');
          setFlash(GOAL_CLOSING_TEXT.declined);
        }}
        onMoveDate={() => onMoveDate(goal)}
        onClose={close}
      />
    );
  }

  return {
    open: (goalId, mode = 'close') => { setFlash(null); horizon.clearNote(); setState({ goalId, mode }); },
    takeFromLog,
    note: horizon.note ?? flash,
    clearNote: () => { horizon.clearNote(); setFlash(null); },
    sheet: <>{sheet}{horizon.sheet}</>,
    busy: horizon.busy,
  };
}

/** The row on Vandaag for the goal that waits for closing, or nothing when the row is no longer visible. */
export function useGoalClosingRow(): { goalId: string; row: ReturnType<typeof closingRow> } | undefined {
  const { trainingGoals, goalMilestones, sessionLogs, plannedSessions, templates, answeredAdviceIds } = useAppData();
  const today = todayISO();
  return useMemo(() => {
    const goal = openClosing(trainingGoals, new Set(goalMilestones.map((m) => m.goalId)), today);
    if (!goal || !closingVisibleOnToday(goal, today, answeredAdviceIds.has(closingAdviceId(goal.id)))) return undefined;
    return { goalId: goal.id, row: closingRow(goal, closingResult(goal, sessionLogs, plannedSessions, templates), today) };
  }, [trainingGoals, goalMilestones, sessionLogs, plannedSessions, templates, answeredAdviceIds, today]);
}
