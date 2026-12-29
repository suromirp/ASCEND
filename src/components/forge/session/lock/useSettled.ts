// What you tap on the lock screen needs the number a wheel stops on, so a wheel that still rolls from a swipe first
// comes to rest.

import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import type { Unsaid } from './LockWheel';

const LOOK_MS = 30;
// Longer than any flick; a finger that keeps a wheel turning does not hold up a set for ever.
const MOST_LOOKS = 80;

/** What waits is done in the order you tapped it; a second tap on the same thing takes the place of the first one. */
export function useSettled(unsaid: RefObject<Unsaid>): (what: 'tick' | 'choose', then: () => void) => void {
  const timer = useRef<number | undefined>(undefined);
  const waiting = useRef(new Map<string, () => void>());
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return useCallback((what, then) => {
    window.clearTimeout(timer.current);
    waiting.current.set(what, then);
    const look = (left: number) => {
      const wheels = [...unsaid.current.values()];
      if (left > 0 && wheels.some((w) => w.rolling())) {
        timer.current = window.setTimeout(() => look(left - 1), LOOK_MS);
        return;
      }
      flushSync(() => wheels.forEach((w) => w.say()));
      const all = [...waiting.current.values()];
      waiting.current.clear();
      // Each one sees the training as the one before it left it.
      all.forEach((one) => flushSync(one));
    };
    look(MOST_LOOKS);
  }, [unsaid]);
}
