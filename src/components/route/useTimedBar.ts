import { useEffect, useRef } from 'react';
import { BAR_STOP_FACTOR, searchBarShare, STEP_SLIDE_MS } from '../../engine/route/routeSearchSteps';

// Writes the width straight on the element, so no render per frame. A new search is a new
// element (key).
export function useTimedBar(on: boolean, limitMs: number, floor: number) {
  const bar = useRef<HTMLDivElement>(null);
  const start = useRef<number | undefined>(undefined);
  const step = useRef({ from: 0, to: floor, at: 0 });
  useEffect(() => {
    const now = typeof performance === 'undefined' ? Date.now() : performance.now();
    if (step.current.to !== floor) {
      const s = step.current;
      // From where the floor is now to the new one, in 300 ms.
      const t = Math.min(1, (now - s.at) / STEP_SLIDE_MS);
      step.current = { from: s.from + (s.to - s.from) * (1 - (1 - t) ** 3), to: floor, at: now };
    }
  }, [floor]);
  useEffect(() => {
    if (!on || typeof requestAnimationFrame !== 'function') return;
    let frame = 0;
    const tick = (now: number) => {
      if (start.current === undefined) {
        start.current = now;
        step.current = { ...step.current, at: now };
      }
      const s = step.current;
      const share = searchBarShare(now - start.current, limitMs, { from: s.from, to: s.to, sinceStepMs: now - s.at });
      if (bar.current) bar.current.style.width = `${(share * 100).toFixed(2)}%`;
      // Past twice the limit the bar sits practically at the cap, so the frame loop stops.
      if (now - start.current < BAR_STOP_FACTOR * limitMs) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [on, limitMs]);
  return bar;
}
