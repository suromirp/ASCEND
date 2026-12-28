// Only reads what the watch already ticked off; the ticking off itself is in WatchActivityCard.tsx.

import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { getWatchState, onWatchChange, setAutoLoggedStatus, type WatchActivityState } from '../../../storage/integrations/externalActivities';
import { canRejectAutoLog, type AutoQuestion, type FeedbackPatch } from '../../../engine/core/autoTick';
import { openAfterRunQuestion } from '../../../engine/running/afterRun';
import { isRestLog } from '../../../engine/history/savedMoments';
import type { SessionTemplate } from '../../../models/training';

export interface WatchQuestion {
  question: AutoQuestion;
  template: SessionTemplate | undefined;
  // The log was made by the app, has no answer yet and is less than 72 hours old.
  canReject: boolean;
  answer: (patch: FeedbackPatch) => Promise<void>;
  reject: () => Promise<void>;
}

export function useWatchQuestion(): WatchQuestion | undefined {
  const { sessionLogs, templates, setLogFeedback, undoLog, showCalmMoment } = useAppData();
  const [state, setState] = useState<WatchActivityState | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => void getWatchState().then((s) => alive && setState(s)).catch(() => undefined);
    load();
    const stop = onWatchChange(load);
    return () => {
      alive = false;
      stop();
    };
  }, []);

  // With the trainings of the watch switched off nothing is asked.
  const question = useMemo(() => openAfterRunQuestion(state, sessionLogs), [state, sessionLogs]);
  if (!question) return undefined;
  const template = templates.find((t) => t.id === question.log.templateId);
  const { answer, reject } = watchAnswers(question, { setLogFeedback, undoLog });
  return {
    question,
    template,
    canReject: canRejectAutoLog(question.entry, question.log),
    answer: async (patch) => {
      await answer(patch);
      // Then the calm moment with what it means, also for someone whose watch ticks off.
      showCalmMoment(question.log.id, isRestLog(question.log, templates));
    },
    reject,
  };
}

/** What the sheet writes, also when it is opened from the screen after the training. */
export function watchAnswers(question: AutoQuestion, { setLogFeedback, undoLog }: Pick<ReturnType<typeof useAppData>, 'setLogFeedback' | 'undoLog'>) {
  return {
    // After the answer on the log the question is done.
    answer: async (patch: FeedbackPatch) => {
      await setLogFeedback(question.log.id, patch);
      await setAutoLoggedStatus(question.entry.externalId, 'done');
    },
    // Only the log that the app made itself, and only as long as that is allowed. The activity then comes back as a
    // normal proposal and is never ticked off by itself again.
    reject: async () => {
      if (!canRejectAutoLog(question.entry, question.log)) return;
      await setAutoLoggedStatus(question.entry.externalId, 'rejected');
      await undoLog(question.log.id);
    },
  };
}
