// The screen grows out of the quiet map of the Briefing and shrinks back into it: the screen is clipped to that map,
// the camera moves along and the panel comes up from below, all from one clock. Only with full motion; calm and off
// stand at their end state at once. Without enough of that map in view the screen fades.

import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { GROW_MS, GROW_STEP_MS, growClip, growEase, SHRINK_MS, type Box } from '../../../engine/route/mapGrow';
import { useMotionMode } from '../../core/motion';
import type { MapShare } from '../mapShare';

// The grip of the panel sticks out this far above it.
const GRIP_PX = 20;
// One frame: the first painted one has already moved.
const FIRST_MS = 16;

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });
// The bar of the Briefing: a map under it is nothing to grow from.
const floor = () => document.querySelector('[data-briefing-bar]')?.getBoundingClientRect().top;

function look(screen: HTMLElement, spot: Box, p: number) {
  screen.style.clipPath = p >= 1 ? '' : growClip(spot, viewport(), p);
  const tray = screen.querySelector<HTMLElement>('[data-grow-tray]');
  if (tray) tray.style.transform = p >= 1 ? '' : `translateY(calc((100% + ${GRIP_PX}px) * ${1 - p}))`;
}

// Calls `frame` from 0 to 1 over `ms`; a slow frame counts for at most `step`. Returns how to stop.
function drive(ms: number, step: number, frame: (p: number) => void): () => void {
  let done = FIRST_MS;
  let last = performance.now();
  let next = 0;
  const tick = () => {
    const now = performance.now();
    done = Math.min(ms, done + Math.min(now - last, step));
    last = now;
    frame(growEase(done / ms));
    if (done < ms) next = requestAnimationFrame(tick);
  };
  frame(growEase(done / ms));
  next = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(next);
}

export function useMapGrow(share: MapShare | undefined, screen: RefObject<HTMLDivElement | null>, again: boolean) {
  const full = useMotionMode() === 'full';
  // Decided as the screen opens: is there a map to grow from. Coming back from a sheet does not grow again.
  const [from] = useState(() => (full && !again ? share?.origin(viewport(), floor()) : undefined));
  const [shrinking, setShrinking] = useState(false);
  const stop = useRef<() => void>(undefined);

  // After the map moved into the screen (its own layout effect) and before the first paint.
  useLayoutEffect(() => {
    const el = screen.current;
    if (!from || !el || !share) return;
    const camera = share.opening();
    stop.current = drive(GROW_MS, GROW_STEP_MS, (p) => {
      look(el, from, p);
      camera(p);
      if (p >= 1) share.release();
    });
    return () => stop.current?.();
  }, [from, share, screen]);

  function shrink() {
    // Whatever goes wrong here, the screen still closes.
    try {
      const el = screen.current;
      const to = full && el ? share?.origin(viewport(), floor()) : undefined;
      if (!el || !to || !share) return;
      stop.current?.();
      const camera = share.closing(to);
      stop.current = drive(SHRINK_MS, Infinity, (p) => {
        look(el, to, 1 - p);
        camera(p);
      });
      setShrinking(true);
    } catch (err) {
      console.warn('The screen could not shrink into the map.', err);
    }
  }

  return {
    shrink,
    closeMs: full ? SHRINK_MS : 0,
    fade: (closing: boolean) => {
      if (!full || again && !closing) return '';
      // A tap during the way back is for the page below.
      if (closing) return shrinking ? 'pointer-events-none' : 'animate-backdrop-out pointer-events-none';
      return from ? '' : 'animate-backdrop-in';
    },
  };
}
