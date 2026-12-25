import { useEffect, useMemo, useRef } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useEasyPace } from '../../state/useEasyPace';
import { planMissed, resolveMissedSettings } from '../../engine/week/missedTraining';
import { todayISO } from '../../utils/dates';
import { useTrainingPlaces } from '../route/useTrainingPlaces';
import { adviceBusyIds, catchUpWaiting } from '../../engine/today/adviceShared';

// Gives the planning time to settle after the app opens.
const AUTO_DELAY_MS = 1500;

/**
 * The state of the card about a missed training, apart from where the card stands. The automatic skipping runs
 * here, so it also works when the card stands below the mission.
 */
export function useMissedTraining() {
  const { plannedSessions, sessionLogs, templates, settings, advice, skipMissed, missedMemory: memory, rememberMissed, openDraftId, program } = useAppData();
  const today = todayISO();
  const autoRunning = useRef(false);

  const places = useTrainingPlaces();
  const easyPace = useEasyPace();
  const missedSettings = resolveMissedSettings(settings);
  // A training that already stands in an advice on Vandaag gets no second card. That includes a catch-up held back by
  // an open calmer return, or the automatic skipping would skip it silently.
  const busyIds = useMemo(() => adviceBusyIds(advice), [advice]);
  const plan = useMemo(
    () => (memory ? planMissed({ plannedSessions, logs: sessionLogs, templates, today, settings: missedSettings, memory, busy: busyIds, illnessEpisodes: settings.illnessEpisodes, leavePeriods: settings.leavePeriods, places, easyPace, openDraftId, programStart: program?.startDate }) : undefined),
    // `missedSettings` is derived from `settings`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [memory, plannedSessions, sessionLogs, templates, today, settings, busyIds, places, easyPace, openDraftId],
  );

  // Skip first, and remember that ASCEND did it only when that worked. After "Ongedaan maken" it does not come back.
  const autoIds = plan?.autoSkip.map((m) => m.session.id).join(',') ?? '';
  useEffect(() => {
    if (!autoIds || autoRunning.current) return;
    const ids = autoIds.split(',');
    const timer = setTimeout(() => {
      autoRunning.current = true;
      void skipMissed(ids, 'auto')
        .then((n) => {
          if (n > 0) rememberMissed((m) => ({ ...m, auto: [...m.auto, ...ids] }));
        })
        .catch(() => undefined)
        .finally(() => {
          autoRunning.current = false;
        });
    }, AUTO_DELAY_MS);
    return () => clearTimeout(timer);
  }, [autoIds, skipMissed, rememberMissed]);

  // While the advice to catch up stands on Vandaag, the question "Niet gedaan?" waits, or two cards use two words for
  // the same thing. It also waits while the catch-up is held back by a calmer return: after "Liever niet" on that return,
  // the catch-up comes back.
  const catchUpShown = catchUpWaiting(advice);
  return { item: catchUpShown ? undefined : plan?.item, lapsed: catchUpShown ? undefined : plan?.lapsed, missedSettings };
}

export type MissedTrainingState = ReturnType<typeof useMissedTraining>;
