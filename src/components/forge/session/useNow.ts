import { useEffect, useState } from 'react';
import { clock } from './forgeWorkoutHelpers';

/** The time, refreshed. Only the part that uses it draws again, so never call it for the whole table. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(clock);
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
