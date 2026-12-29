import { useLayoutEffect, useRef, type MouseEvent } from 'react';

// Taps do nothing this long after the search itself changed the screen.
const CHANGED_SCREEN_MS = 600;

/** For `onClickCapture`: swallows a tap that was already on its way when `brought` changed, because it was meant for what
 * stood there before. */
export function useHoldTap(brought: string): (e: MouseEvent) => void {
  const calmUntil = useRef(0);
  const before = useRef(brought);
  useLayoutEffect(() => {
    if (before.current !== brought) calmUntil.current = performance.now() + CHANGED_SCREEN_MS;
    before.current = brought;
  }, [brought]);
  return (e) => {
    if (performance.now() >= calmUntil.current) return;
    e.preventDefault();
    e.stopPropagation();
  };
}
