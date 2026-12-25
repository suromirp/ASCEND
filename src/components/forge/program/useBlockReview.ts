// The review of the block that ends and the choices for the next one, for the pages of BlockEndStory. Only calculated
// while the story is open, because it reads the whole history.
import { useMemo } from 'react';
import { easedLogIds } from '../../../engine/body/legDayEase';
import { levelsByPart } from '../../../engine/forge/program/strengthLevel';
import { blockReviewFor } from '../../../engine/forge/program/blockReview';
import { raceDatesOf } from '../../../engine/goals/raceWindow';
import { nextFocusAdvice, nextFocusOptions } from '../../../engine/planning/blockNext';
import { leftOutOfCount } from '../../../engine/week/weekLogs';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';
import { loadBodyKg } from '../../../engine/body/weightTrend';
import type { BlockEnd } from './useBlockEnd';

export function useBlockReview(blockEnd: BlockEnd) {
  const { settings, plannedSessions, sessionLogs, templates, templateById, program, planChangeLog, openDraftId } = useAppData();
  const { strategy, model, milestones, draft, ctx, now } = blockEnd;
  const today = todayISO();
  const review = useMemo(() => {
    if (!strategy) return undefined;
    try {
      // What the plan itself took away is no absence; the same function as in Week and the streak, but counted from
      // the start of the block: a goal chosen during the block starts a new program and must not hide missed weeks.
      const leftOut = leftOutOfCount(plannedSessions, planChangeLog, settings.illnessEpisodes, today, strategy.startDate, {
        periods: settings.leavePeriods, templates: templateById, loggedIds: new Set(sessionLogs.map((l) => l.plannedSessionId)), races: raceDatesOf(plannedSessions, templateById), openDraft: openDraftId,
      });
      return blockReviewFor({ strategy, model, logs: sessionLogs, planned: plannedSessions, templates, milestones: milestones ?? [], program, bodyKg: loadBodyKg(settings), leftOut, easedLogs: easedLogIds(sessionLogs, settings.legEaseDays), today });
    } catch (err) {
      // Without a review you can still choose your next block; the story says so.
      console.warn('[ascend] block review failed', err);
      return undefined;
    }
  }, [strategy, model, sessionLogs, plannedSessions, planChangeLog, templates, templateById, milestones, program, settings, openDraftId, today]);
  const options = useMemo(() => (draft && strategy ? nextFocusOptions({ now, old: strategy, templates, draft, ctx }) : []), [draft, strategy, templates, now, ctx]);
  const advice = useMemo(() => (review && draft ? nextFocusAdvice({ review, now, options, draft, ctx }) : undefined), [review, now, options, draft, ctx]);
  const beginner = strategy ? Object.values(levelsByPart(model, sessionLogs, today, strategy.startDate)).every((l) => l === 'beginner') : false;
  return { review, options, advice, beginner };
}
