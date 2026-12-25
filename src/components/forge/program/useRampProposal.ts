// Collects what the proposals Opbouw starten and Vastzetten need and carries out the answers. Everything writes on
// what is freshly stored (writeLightChange), never from memory.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { BLOCK_END_SAVE_FAILED, BLOCK_END_SAVE_SLOW, BLOCK_END_SCREEN_BEHIND } from '../../../engine/planning/blockEnd';
import { rampProposalAccepted, rampProposalDeclined, rampProposalFor, rampRowUndone, rampStatus, type RampProposal } from '../../../engine/forge/program/rampProposal';
import { raceDatesOf } from '../../../engine/goals/raceWindow';
import { openRestWeek } from '../../../engine/forge/program/lightWeek';
import { activeStrengthStrategy } from '../../../engine/forge/program/strengthProgram';
import { strengthTrainingOn } from '../../../engine/forge/program/strengthTraining';
import { leftOutOfCount } from '../../../engine/week/weekLogs';
import { writeLightChange } from '../../../storage/planning/blockEndWrite';
import { todayISO } from '../../../utils/dates';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';

const REFRESH_MS = 8000;
// Above the 15 s of the storage plus taking over the result.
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
    // What the plan itself took away is no absence; the same function as in Week, the streak and the year overview.
    const leftOut = leftOutOfCount(plannedSessions, planChangeLog, settings.illnessEpisodes, today, program?.startDate, {
      periods: settings.leavePeriods, templates: templateById, loggedIds: new Set(sessionLogs.map((l) => l.plannedSessionId)), races: raceDatesOf(plannedSessions, templateById), openDraft: openDraftId,
    });
    return rampProposalFor({
      model, strategy, planned: plannedSessions, logs: sessionLogs, templates, leftOut, program, today, now: new Date().toISOString(),
      ...(program ? { restWeek: (monday: string) => openRestWeek(program, monday) } : {}),
    });
  }, [on, strategy, plannedSessions, planChangeLog, settings.illnessEpisodes, settings.leavePeriods, today, program, templateById, sessionLogs, openDraftId, model, templates]);

  const status = useMemo(() => (on ? rampStatus(model, strategy?.id, sessionLogs, today, program) : undefined), [on, model, strategy?.id, sessionLogs, today, program]);

  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const running = useRef(false);

  // A safety net above the limit of the storage: never Bezig for ever, and a second tap starts nothing beside the
  // first.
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
