// What Vandaag and Week show of a proposal after a heavy sport. The rules are in the engine, and every write goes
// through appendSportRest, which only adds.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { MetaRepo } from '../../../storage/core/database';
import { decisionFor } from '../../../engine/body/legDayEase';
import {
  answerRow, lapsedSportRests, liveSportRests, parseSportRestOffers, resolveSportRestKeep, shownRows, todaySportRest, weekAnswerRows,
  type AnswerMap, type LapsedSportRest, type TodaySportRest,
} from '../../../engine/history/sportRestOffer';
import { mondayOfWeek, todayISO } from '../../../utils/dates';
import { withTimeout } from '../../../utils/withTimeout';
import { adviceTouchedSessions } from '../../../engine/today/oneAnswerPerDay';

// The longest a save may take; after that there is a visible outcome.
const SPORT_REST_SAVE_MS = 8000;
export const SPORT_REST_FAILED = 'Dit lukte niet. Je planning is niet veranderd.';

// Writes a line of the trace in the background. No button waits for it and your plan does not depend on it; when it
// fails the next start derives the line again. That is why it only goes to the console.
function traceInBackground(write: Promise<void>, what: string): Promise<void> {
  return write.then(
    () => undefined,
    (err: unknown) => {
      console.error(what, err);
    },
  );
}

// Your answers to proposals, also those in Week, to see whether you already chose there.
function useAnswers(): AnswerMap {
  const { answeredAdviceIds } = useAppData();
  const [answers, setAnswers] = useState<AnswerMap>({});
  useEffect(() => {
    let alive = true;
    void MetaRepo.get<AnswerMap>('adviceResponses').then((r) => alive && setAnswers(r ?? {})).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [answeredAdviceIds]);
  return answers;
}

function useOffers() {
  const { settings } = useAppData();
  const today = todayISO();
  const list = useMemo(() => parseSportRestOffers(settings.sportRestOffers, today).list ?? [], [settings.sportRestOffers, today]);
  const keep = resolveSportRestKeep(settings.sportRestKeep);
  const legEaseDays = settings.legEaseDays;
  const choseOn = useCallback((date: string, sessionId: string) => !!decisionFor(legEaseDays, date, sessionId), [legEaseDays]);
  return { list, keep, today, choseOn };
}

// Also writes what you already chose in Week, so the trace is complete.
export function useSportRestLapsed(): { lapsed: LapsedSportRest | undefined; understood: () => Promise<void> } {
  const { plannedSessions, sessionLogs, templates, appendSportRest } = useAppData();
  const { list, keep, today, choseOn } = useOffers();
  const answers = useAnswers();
  const lapsed = useMemo(
    () => (keep === 'blijft' ? lapsedSportRests({ list, sessions: plannedSessions, logs: sessionLogs, templates, today, answers, choseOn })[0] : undefined),
    [keep, list, plannedSessions, sessionLogs, templates, today, answers, choseOn],
  );
  const fromWeek = useMemo(() => (keep === 'blijft' ? weekAnswerRows(list, answers, today, new Date().toISOString()) : []), [keep, list, answers, today]);
  useEffect(() => {
    if (fromWeek.length > 0) void traceInBackground(appendSportRest(fromWeek), 'Je keuze in Week kon niet bij het voorstel worden bewaard:');
  }, [fromWeek, appendSportRest]);
  const understood = useCallback(async () => {
    if (!lapsed) return;
    await withTimeout(appendSportRest([answerRow(lapsed.id, 'lapsed', todayISO(), new Date().toISOString())]), SPORT_REST_SAVE_MS);
  }, [lapsed, appendSportRest]);
  return { lapsed, understood };
}

// Vandaag showed it: writes the first line when Week has not done so yet.
export function useSportRestToday(): { offer: TodaySportRest | undefined; answer: (choice: 'accepted' | 'declined') => Promise<void> } {
  const { plannedSessions, sessionLogs, templates, weekNoticeFor, weekFixesFor, appendSportRest, commitPlanChange, advice } = useAppData();
  const { list, keep, today, choseOn } = useOffers();
  // When other advice on Vandaag already touches this training, this proposal waits until that is answered: one answer
  // per day.
  const taken = useMemo(() => adviceTouchedSessions(advice), [advice]);
  const answers = useAnswers();
  const monday = mondayOfWeek(today);
  const live = useMemo(() => {
    if (keep !== 'blijft') return [];
    try {
      return liveSportRests(weekNoticeFor(monday).concerns, plannedSessions, sessionLogs);
    } catch (err) {
      console.error('Het voorstel na een sport kon niet worden berekend:', err);
      return [];
    }
  }, [keep, weekNoticeFor, monday, plannedSessions, sessionLogs]);
  const offer = useMemo(() => {
    if (!live.some((l) => l.sessionDate === today)) return undefined;
    try {
      return todaySportRest({ live, list, sessions: plannedSessions, logs: sessionLogs, templates, today, answers, choseOn, taken, fixFor: (l) => weekFixesFor(monday).fixes[l.concern.key] ?? null });
    } catch (err) {
      console.error('Het voorstel na een sport kon niet worden berekend:', err);
      return undefined;
    }
  }, [live, list, plannedSessions, sessionLogs, templates, today, answers, choseOn, taken, weekFixesFor, monday]);
  const firstRows = useMemo(() => (offer ? shownRows(list, live.filter((l) => l.id === offer.id), today, new Date().toISOString()) : []), [offer, list, live, today]);
  useEffect(() => {
    if (firstRows.length > 0) void traceInBackground(appendSportRest(firstRows), 'Het voorstel na een sport kon niet worden bewaard:');
  }, [firstRows, appendSportRest]);
  const answer = useCallback(async (choice: 'accepted' | 'declined') => {
    if (!offer) return;
    if (choice === 'accepted') {
      // First the plan. When that fails the proposal stays, and the card says so.
      const ok = await withTimeout(commitPlanChange(offer.proposal, offer.advice.title), SPORT_REST_SAVE_MS);
      if (!ok) throw new Error('Het voorstel kon niet worden toegepast.');
      // The training is on another day now, so the proposal does not come back, even when this line fails.
      await traceInBackground(withTimeout(appendSportRest([answerRow(offer.id, 'accepted', todayISO(), new Date().toISOString())]), SPORT_REST_SAVE_MS), 'Akkoord kon niet bij het voorstel worden bewaard:');
      return;
    }
    await withTimeout(appendSportRest([answerRow(offer.id, 'declined', todayISO(), new Date().toISOString())]), SPORT_REST_SAVE_MS);
  }, [offer, commitPlanChange, appendSportRest]);
  return { offer, answer };
}

// The first line for every finding about a sport that Week shows with a proposal.
export function useSportRestSeenInWeek(concerns: Parameters<typeof liveSportRests>[0], covered: readonly string[]) {
  const { plannedSessions, sessionLogs, settings, appendSportRest } = useAppData();
  const { list, keep, today } = useOffers();
  const proposalsOn = settings.weekFixProposal !== false;
  const rows = useMemo(() => {
    if (keep !== 'blijft' || !proposalsOn) return [];
    const shown = concerns.filter((c) => !covered.includes(c.key));
    return shownRows(list, liveSportRests(shown, plannedSessions, sessionLogs), today, new Date().toISOString());
  }, [keep, proposalsOn, concerns, covered, list, plannedSessions, sessionLogs, today]);
  useEffect(() => {
    if (rows.length > 0) void traceInBackground(appendSportRest(rows), 'Het voorstel na een sport kon niet worden bewaard:');
  }, [rows, appendSportRest]);
}
