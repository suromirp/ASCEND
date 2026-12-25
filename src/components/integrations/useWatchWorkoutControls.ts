import { useCallback, useEffect, useState } from 'react';
import type { WatchNamePrefix } from '../../engine/integrations/watchWorkout';
import { getWatchWorkoutState, setWatchWorkoutsEnabled, syncWatchWorkouts, type WatchWorkoutState } from '../../storage/integrations/watchWorkouts';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import type { Notice } from './NoticeLine';

// No button waits on intervals.icu longer than this.
export const WORK_TIMEOUT_MS = 60_000;

export interface WatchWorkoutControls {
  state: WatchWorkoutState | null;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  // Of the send switch and the name choice.
  notice: Notice | null;
  // Of the buttons in "Naar je horloge": their outcome does not belong under the switch.
  buttonNotice: Notice | null;
  setButtonNotice: (notice: Notice | null) => void;
  reload: () => Promise<void>;
  toggle: (on: boolean) => Promise<void>;
  changePrefix: (choice: WatchNamePrefix, save: (patch: { watchNamePrefix: WatchNamePrefix }) => Promise<unknown>) => Promise<void>;
}

// The state and switch of "Trainingen naar je horloge sturen", shared by the card "Verbonden" and the
// buttons in "Naar je horloge".
export function useWatchWorkoutControls(): WatchWorkoutControls {
  const [state, setState] = useState<WatchWorkoutState | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [buttonNotice, setButtonNotice] = useState<Notice | null>(null);

  const reload = useCallback(async () => {
    try {
      setState(await getWatchWorkoutState());
    } catch {
      setState(null);
    }
  }, []);
  useEffect(() => {
    void getWatchWorkoutState()
      .then(setState)
      .catch(() => setState(null));
  }, []);

  async function toggle(on: boolean) {
    setBusy(true);
    setNotice(null);
    setButtonNotice(null);
    try {
      const switched = await setWatchWorkoutsEnabled(on);
      if (switched.status === 'error') {
        setNotice({ tone: 'error', text: switched.message });
      } else if (on) {
        const result = await syncWatchWorkouts({ force: true });
        setNotice(
          result.status === 'error'
            ? { tone: 'error', text: result.message }
            : { tone: 'ok', text: 'Aan. De trainingen van de komende 7 dagen worden naar intervals.icu gestuurd en daarna naar je horloge.' },
        );
      } else {
        setNotice({ tone: 'ok', text: switched.removed > 0 ? 'Uit. De komende trainingen zijn weer uit je intervals.icu-agenda gehaald.' : 'Uit. Er gaan geen trainingen meer naar je horloge.' });
      }
    } finally {
      setBusy(false);
      await reload();
    }
  }

  // The name of what is already sent changes at the next round; with the switch on it runs at once.
  async function changePrefix(choice: WatchNamePrefix, save: (patch: { watchNamePrefix: WatchNamePrefix }) => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    setButtonNotice(null);
    try {
      await save({ watchNamePrefix: choice });
      if ((await getWatchWorkoutState()).enabled) {
        const result = await withTimeout(syncWatchWorkouts({ force: true }), WORK_TIMEOUT_MS);
        setNotice(result.status === 'error' ? { tone: 'error', text: result.message } : { tone: 'ok', text: 'De namen zijn bijgewerkt.' });
      }
    } catch (err) {
      setNotice({ tone: 'error', text: err instanceof TimeoutError ? 'Dat duurde te lang. De namen worden bij de volgende ronde bijgewerkt.' : 'Het opslaan is niet gelukt.' });
    } finally {
      setBusy(false);
      await reload();
    }
  }

  return { state, busy, setBusy, notice, buttonNotice, setButtonNotice, reload, toggle, changePrefix };
}
