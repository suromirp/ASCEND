// ASCEND: de voorstellen Opbouw starten en Vastzetten in een lopend Krachtblok (I-430 stap 2). Haalt uit de app wat
// engine/rampProposal.ts nodig heeft en voert de antwoorden uit, elk met een tijdsgrens en een zichtbare uitkomst.
// Alles schrijft op wat vers in de opslag staat (storage/blockEndWrite.ts#writeLightChange), nooit uit het geheugen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { BLOCK_END_SAVE_FAILED, BLOCK_END_SAVE_SLOW, BLOCK_END_SCREEN_BEHIND } from '../../engine/blockEnd';
import { rampProposalAccepted, rampProposalDeclined, rampProposalFor, rampRowUndone, rampStatus, type RampProposal } from '../../engine/rampProposal';
import { raceDatesOf } from '../../engine/raceWindow';
import { restWeekState } from '../../engine/restWeek';
import { activeStrengthStrategy } from '../../engine/strengthProgram';
import { strengthTrainingOn } from '../../engine/strengthTraining';
import { leftOutOfCount } from '../../engine/weekLogs';
import { writeLightChange } from '../../storage/blockEndWrite';
import { todayISO } from '../../utils/dates';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

const REFRESH_MS = 8000;
// Boven de 15 s van de opslag plus het overnemen.
const GUARD_MS = 25000;

export type RampOutcome = { done: true } | { done: false; note: string };

export function useRampProposal() {
  const { settings, plannedSessions, sessionLogs, templates, templateById, strengthProgramStrategies, program, planChangeLog, openDraftId, updateSettings } = useAppData();
  const today = todayISO();
  const model = settings.strengthModel;
  const strategy = activeStrengthStrategy(strengthProgramStrategies);
  const on = strengthTrainingOn(settings);

  const proposal = useMemo<RampProposal | undefined>(() => {
    if (!on || !strategy) return undefined;
    // Wat het plan zelf weghaalde telt niet als uitval: dezelfde functie als Week, de reeks en het Jaaroverzicht.
    const leftOut = leftOutOfCount(plannedSessions, planChangeLog, settings.illnessEpisodes, today, program?.startDate, {
      periods: settings.leavePeriods, templates: templateById, loggedIds: new Set(sessionLogs.map((l) => l.plannedSessionId)), races: raceDatesOf(plannedSessions, templateById), openDraft: openDraftId,
    });
    return rampProposalFor({
      model, strategy, planned: plannedSessions, logs: sessionLogs, templates, leftOut, today, now: new Date().toISOString(),
      ...(program ? { restWeek: (monday: string) => restWeekState(program, monday, sessionLogs, today).isRestWeek } : {}),
    });
  }, [on, strategy, plannedSessions, planChangeLog, settings.illnessEpisodes, settings.leavePeriods, today, program, templateById, sessionLogs, openDraftId, model, templates]);

  const status = useMemo(() => (on ? rampStatus(model, strategy?.id, sessionLogs, today) : undefined), [on, model, strategy?.id, sessionLogs, today]);

  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const running = useRef(false);

  // Een vangnet boven de grens van de opslag: nooit eindeloos Bezig, en een tweede tik start niets naast de eerste.
  async function run(change: Parameters<typeof writeLightChange>[0]): Promise<RampOutcome> {
    if (running.current) return { done: false, note: BLOCK_END_SAVE_SLOW };
    running.current = true;
    setBusy(true);
    const job = writeLightChange(change);
    job.then(() => { running.current = false; }, () => { running.current = false; });
    try {
      await withTimeout(job, GUARD_MS);
    } catch (err) {
      if (alive.current) setBusy(false);
      return { done: false, note: err instanceof TimeoutError ? BLOCK_END_SAVE_SLOW : BLOCK_END_SAVE_FAILED };
    }
    try {
      await withTimeout<unknown>(updateSettings({}), REFRESH_MS);
      return { done: true };
    } catch {
      return { done: false, note: BLOCK_END_SCREEN_BEHIND };
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  const accept = () => (proposal ? run((m) => rampProposalAccepted(m, proposal, new Date().toISOString())) : Promise.resolve<RampOutcome>({ done: false, note: BLOCK_END_SAVE_FAILED }));
  const decline = () => (proposal ? run((m) => rampProposalDeclined(m, proposal.blockId, todayISO())) : Promise.resolve<RampOutcome>({ done: false, note: BLOCK_END_SAVE_FAILED }));
  const undo = () => (status && strategy ? run((m) => rampRowUndone(m, strategy.id, status.kind, new Date().toISOString())) : Promise.resolve<RampOutcome>({ done: false, note: BLOCK_END_SAVE_FAILED }));

  return { proposal, status, busy, accept, decline, undo };
}

export type RampProposalState = ReturnType<typeof useRampProposal>;
