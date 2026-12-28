import { useEffect, useState } from 'react';
import { getWatchState, onWatchChange, type WatchActivityState } from '../../../storage/integrations/externalActivities';

/** What the app noted about the trainings of the watch; null until read. */
export function useWatchNotes(): WatchActivityState | null {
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
  return state;
}
