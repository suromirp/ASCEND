// What you tap on the lock screen needs the number a wheel stops on, so a wheel that still rolls from a swipe first
// comes to rest.

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { Unsaid } from './LockWheel';

const LOOK_MS = 30;
// Longer than any flick; a finger that keeps a wheel turning does not hold up a set for ever.
const MOST_LOOKS = 80;

/** A second tap in that time takes the place of the first one. */
export function useSettled(unsaid: RefObject<Unsaid>): (then: () => void) => void {
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return useCallback((then: () => void) => {
    window.clearTimeout(timer.current);
    const look = (left: number) => {
      const wheels = [...unsaid.current.values()];
      if (left > 0 && wheels.some((w) => w.rolling())) {
        timer.current = window.setTimeout(() => look(left - 1), LOOK_MS);
        return;
      }
      flushSync(() => wheels.forEach((w) => w.say()));
      then();
    };
    look(MOST_LOOKS);
  }, [unsaid]);
}
