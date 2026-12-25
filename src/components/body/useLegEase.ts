import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { legEaseMoveAdvice, type Advice } from '../../engine/today/adviceEngine';
import { loadBodyKg } from '../../engine/body/weightTrend';
import { EASE_SAVE_FAILED, easeTarget, easeTargetOf, legDaySignals, makeDecision, morningRestDay, moveReason, recordDecision, removeDecision, shouldOfferEase, type EaseOffer, type EaseTarget, type LegDaySignals, type SignalDeps } from '../../engine/body/legDayEase';
import { resolveLegEase, resolveLegEaseHow, type LegEaseHow, type LegEaseMode } from '../../engine/settings/legEaseSettings';
import type { LegEaseChoice } from '../../models/legEase';
import { resolveVariantDuration } from '../../engine/planning/substitutions';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { todayISO } from '../../utils/dates';
import { legFactorsOf } from '../../engine/body/legIndexLearning';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { effectiveTimeBudget } from '../../engine/week/timeBudget';

// All decisions live in engine/body/legDayEase.ts; this reads the data and stores the choice. An error in the
// calculation keeps the card silent.

interface LegEaseState {
  target: EaseTarget;
  signals: LegDaySignals;
  offer: EaseOffer;
  // A day later as a proposal with Akkoord, when this week has a good day.
  move?: Advice;
}

export interface LegEaseApi {
  mode: LegEaseMode;
  how: LegEaseHow;
  state?: LegEaseState;
  /** Throws when saving fails; the caller says what happened. */
  choose: (choice: LegEaseChoice) => Promise<void>;
  undo: () => Promise<void>;
}

/**
 * With `sessionId` the proposal is for that one training (Forge); without it Vandaag picks the heavy leg day of
 * today.
 */
export function useLegEase(sessionId?: string | null): LegEaseApi {
  const { sessionLogs, plannedSessions, templates, program, settings, injuryNotes, goalEngineConfig, answeredAdviceIds, updateSettings } = useAppData();
  const mode = resolveLegEase(settings);
  const how = resolveLegEaseHow(settings);
  const places = useTrainingPlaces();
  const today = todayISO();
  const bodyKg = loadBodyKg(settings);
  const checkIns = settings.morningCheckIns;
  const legSafe = legFactorsOf(settings).safe;

  const state = useMemo<LegEaseState | undefined>(() => {
    if (mode === 'uit' || sessionId === null) return undefined;
    try {
      const own = sessionId ? plannedSessions.find((s) => s.id === sessionId) : undefined;
      const target = sessionId ? (own && own.scheduledDate === today ? easeTargetOf(own, templates.find((t) => t.id === own.templateId)) : undefined) : easeTarget(today, plannedSessions, templates, sessionLogs);
      if (!target) return undefined;
      // On a morning that asks for rest the advice of the morning check speaks, not this card.
      if (!sessionId && morningRestDay(today, checkIns, sessionLogs)) return undefined;
      const deps: SignalDeps = {
        logs: sessionLogs, plannedSessions, templates, program, bodyKg, today,
        minutesOf: (s, t) => resolveVariantDuration(t, 'full', s.scheduledDate, program), places,
        injuries: injuryNotes, checkIns: checkIns ?? [], factor: legSafe,
      };
      const signals = legDaySignals(today, deps, target.session.id);
      const offer = shouldOfferEase(signals, target, mode, settings.legEaseDays, sessionLogs);
      if (offer.state === 'none') return undefined;
      let move: Advice | undefined;
      if (offer.canMove && !sessionId) {
        const found = legEaseMoveAdvice({
          logs: sessionLogs, plannedSessions, templates, injuries: injuryNotes, program,
          dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay),
          sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
          enabledSports: settings.enabledSports, respondedIds: answeredAdviceIds, asOf: today, illnessEpisodes: settings.illnessEpisodes,
        }, target.session.id, moveReason(signals), signals.sore ? 2 : 1);
        move = found && !answeredAdviceIds.has(found.id) ? found : undefined;
      }
      return { target, signals, offer, move };
    } catch (err) {
      console.error('Lichter bij vermoeide benen: berekening mislukt:', err);
      return undefined;
    }
  }, [mode, sessionId, today, sessionLogs, plannedSessions, templates, program, bodyKg, injuryNotes, checkIns, legSafe, settings.legEaseDays, settings.enabledSports, settings.illnessEpisodes, goalEngineConfig, settings.restDay, answeredAdviceIds, places]);

  const choose = useCallback(async (choice: LegEaseChoice) => {
    if (!state) return;
    await updateSettings({ legEaseDays: recordDecision(settings.legEaseDays, makeDecision(state.signals, state.target.session.id, choice)) });
  }, [state, settings.legEaseDays, updateSettings]);

  const undo = useCallback(async () => {
    if (!state) return;
    await updateSettings({ legEaseDays: removeDecision(settings.legEaseDays, state.signals.date, state.target.session.id) });
  }, [state, settings.legEaseDays, updateSettings]);

  return { mode, how, state, choose, undo };
}

const SAVE_LIMIT_MS = 8000;

/**
 * A button that waits has a time limit and a visible outcome: after an error or a time-out there is a sentence and
 * "Opnieuw". After a time-out saving goes on and can still succeed.
 */
export function useGuardedSave() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const run = useCallback(function run(action: () => Promise<void>, after?: () => void) {
    setBusy(true);
    setFailed(null);
    setRetry(null);
    withTimeout(action(), SAVE_LIMIT_MS, 'Opslaan')
      .then(() => {
        if (alive.current) after?.();
      })
      .catch((err) => {
        if (!alive.current) return;
        setFailed(err instanceof TimeoutError ? 'Nog niet bevestigd, kijk zo of het staat.' : EASE_SAVE_FAILED);
        setRetry(() => () => run(action, after));
      })
      .finally(() => {
        if (alive.current) setBusy(false);
      });
  }, []);
  return { busy, failed, retry, run };
}
