import { useLayoutEffect, useRef, type MouseEvent } from 'react';

// Taps do nothing this long after the search itself changed the screen.
const CHANGED_SCREEN_MS = 600;

/** For `onClickCapture`: swallows a tap that was already on its way when `brought` changed or `swapped` became true,
 * because it was meant for what stood there before. */
export function useHoldTap(brought: string, swapped: boolean): (e: MouseEvent) => void {
  const calmUntil = useRef(0);
  const before = useRef({ brought, swapped });
  useLayoutEffect(() => {
    if (before.current.brought !== brought || (swapped && !before.current.swapped)) calmUntil.current = performance.now() + CHANGED_SCREEN_MS;
    before.current = { brought, swapped };
  }, [brought, swapped]);
  return (e) => {
    if (performance.now() >= calmUntil.current) return;
    e.preventDefault();
    e.stopPropagation();
  };
}
