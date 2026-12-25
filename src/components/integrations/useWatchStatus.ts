// Reads the state again when a send happens anywhere in the app, when the app comes back to the front and on request,
// so that a line on a training follows the background round.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { getConnection } from '../../storage/integrations/externalActivities';
import { getWatchWorkoutState, WATCH_STATE_EVENT, type WatchWorkoutState } from '../../storage/integrations/watchWorkouts';
import { watchStatusFor, type WatchStatus } from '../../engine/integrations/watchStatus';
import { watchHrPlanFromSettings } from '../../engine/integrations/watchHeartRate';
import { walkHrFromSettings } from '../../engine/body/walkHeartRate';
import { judgmentOptions, pacesFromLogs } from '../../engine/running/testJudgment';
import { todayISO } from '../../utils/dates';
import { shortTestDone, watchShortTest } from '../../engine/running/shortTest';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { useTrainingPlaces } from '../route/useTrainingPlaces';

interface Snapshot {
  state: WatchWorkoutState;
  connected: boolean;
}

async function readSnapshot(): Promise<Snapshot | null> {
  try {
    const [state, connection] = await Promise.all([getWatchWorkoutState(), getConnection()]);
    return { state, connected: !!connection };
  } catch {
    // Unreadable storage: no status is better than a wrong one.
    return null;
  }
}

export function useWatchStatuses(): { statusOf: (session: PlannedSession, template: SessionTemplate) => WatchStatus; ready: boolean; reload: () => Promise<void> } {
  const { sessionLogs, plannedSessions, program, settings, templates } = useAppData();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  // The send reads the same choices of "Waar train je?"; other ones would give a wrong status.
  const places = useTrainingPlaces();

  const reload = useCallback(() => readSnapshot().then(setSnapshot), []);

  useEffect(() => {
    let alive = true;
    const again = () => {
      if (document.visibilityState === 'hidden') return;
      void readSnapshot().then((next) => {
        if (alive) setSnapshot(next);
      });
    };
    again();
    window.addEventListener(WATCH_STATE_EVENT, again);
    document.addEventListener('visibilitychange', again);
    return () => {
      alive = false;
      window.removeEventListener(WATCH_STATE_EVENT, again);
      document.removeEventListener('visibilitychange', again);
    };
  }, []);

  const paces = useMemo(() => pacesFromLogs(sessionLogs, judgmentOptions(settings, templates)).paces, [sessionLogs, settings, templates]);
  const logged = useMemo(() => new Set(sessionLogs.map((l) => l.plannedSessionId).filter((id): id is string => !!id)), [sessionLogs]);
  // The same rule for the short test as the send has (storage/integrations/watchWorkouts.ts), or the status is wrong.
  const today = todayISO();
  const shortTest = useMemo(() => watchShortTest(settings, plannedSessions, shortTestDone(today, sessionLogs)), [settings, plannedSessions, today, sessionLogs]);

  const statusOf = useCallback(
    (session: PlannedSession, template: SessionTemplate): WatchStatus => {
      if (!snapshot) return { kind: 'none' };
      const { state, connected } = snapshot;
      return watchStatusFor(session, template, {
        linked: connected && state.enabled,
        items: state.items,
        syncedAt: state.syncedAt,
        lastError: state.lastError,
        today: todayISO(),
        program,
        paces,
        namePrefix: settings.watchNamePrefix,
        hr: watchHrPlanFromSettings(settings, state.hrBasis),
        places,
        placeWorkout: settings.watchPlaceWorkout,
        walkHr: walkHrFromSettings(settings),
        ...(shortTest ? { shortTest } : {}),
        logged,
      });
    },
    [snapshot, program, paces, logged, settings, places, shortTest],
  );

  return { statusOf, ready: snapshot !== null, reload };
}
