// The screen grows out of the quiet map of the Briefing and shrinks back into it: the screen is clipped to that map,
// the camera moves along and the panel comes up from below, all from one clock. Only with full motion; calm and off
// stand at their end state at once. Without enough of that map in view the screen fades.
// While it closes the screen (RouteStartScreen.tsx) catches every tap, so a double tap starts nothing below.

import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { GROW_MS, GROW_STEP_MS, growClip, growEase, SHRINK_MS, type Box } from '../../../engine/route/mapGrow';
import { useMotionMode } from '../../core/motion';
import type { MapShare } from '../mapShare';

// The screen stays this much longer than the way back takes, so its last step comes before it is taken down.
const LAND_MS = 50;
// Without motion the screen is out of sight at once and stays this long to catch a double tap.
const CATCH_MS = 200;
// The grip of the panel sticks out this far above it.
const GRIP_PX = 20;
// One frame: the first painted one has already moved.
const FIRST_MS = 16;

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });
// The bar of the Briefing: a map under it is nothing to grow from.
const floor = () => document.querySelector('[data-briefing-bar]')?.getBoundingClientRect().top;

// The panel comes up from below; its foot with the main button does not move, it stands where the bar of the
// Briefing has its button.
function look(screen: HTMLElement, spot: Box, p: number) {
  screen.style.clipPath = p >= 1 ? '' : growClip(spot, viewport(), p);
  const tray = screen.querySelector<HTMLElement>('[data-grow-tray]');
  if (!tray) return;
  const down = p >= 1 ? 0 : Math.round((tray.offsetHeight + GRIP_PX) * (1 - p));
  tray.style.transform = down ? `translateY(${down}px)` : '';
  const foot = tray.querySelector<HTMLElement>('[data-grow-foot]');
  if (foot) foot.style.transform = down ? `translateY(${-down}px)` : '';
}

// Out of sight, while it stays to catch taps.
function hide(screen: HTMLElement) {
  // With reduced motion every element has a tiny transition (index.css), which still paints one frame of the screen
  // without its map.
  screen.style.transition = 'none';
  screen.style.opacity = '0';
}

// Calls `frame` from 0 to 1 over `ms`; a slow frame counts for at most `step`. A frame that throws ends it through
// `failed`. Returns how to stop.
function drive(ms: number, step: number, frame: (p: number) => void, failed: () => void): () => void {
  let done = FIRST_MS;
  let last = performance.now();
  let next = 0;
  const run = () => {
    try {
      frame(growEase(done / ms));
      return true;
    } catch (err) {
      console.warn('The map could not move with the screen.', err);
      failed();
      return false;
    }
  };
  const tick = () => {
    const now = performance.now();
    done = Math.min(ms, done + Math.min(now - last, step));
    last = now;
    if (run() && done < ms) next = requestAnimationFrame(tick);
  };
  if (run()) next = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(next);
}

export function useMapGrow(share: MapShare | undefined, screen: RefObject<HTMLDivElement | null>, again: boolean) {
  const full = useMotionMode() === 'full';
  // Decided as the screen opens: is there a map to grow from. Coming back from a sheet does not grow again.
  const [from] = useState(() => (full && !again ? share?.origin(viewport(), floor()) : undefined));
  const [shrinking, setShrinking] = useState(false);
  const stop = useRef<() => void>(undefined);
  // Whatever started it, no step runs after the screen is gone.
  useLayoutEffect(() => () => stop.current?.(), []);

  // After the map moved into the screen (its own layout effect) and before the first paint.
  useLayoutEffect(() => {
    const el = screen.current;
    if (!from || !el || !share) return;
    const camera = share.opening();
    stop.current = drive(GROW_MS, GROW_STEP_MS, (p) => {
      look(el, from, p);
      camera(p);
      if (p >= 1) share.release();
    }, () => {
      look(el, from, 1);
      share.release();
    });
    return () => stop.current?.();
  }, [from, share, screen]);

  function shrink() {
    // Whatever goes wrong here, the screen still closes.
    try {
      const el = screen.current;
      if (el && !full) {
        stop.current?.();
        share?.handBack();
        hide(el);
        return;
      }
      const to = full && el ? share?.origin(viewport(), floor()) : undefined;
      if (!el || !to || !share) return;
      stop.current?.();
      const camera = share.closing(to);
      stop.current = drive(SHRINK_MS, Infinity, (p) => {
        look(el, to, 1 - p);
        camera(p);
        // The quiet map has the map again: the page below shows at rest. The screen only still catches taps.
        if (p >= 1) hide(el);
      }, () => {
        hide(el);
      });
      setShrinking(true);
    } catch (err) {
      console.warn('The screen could not shrink into the map.', err);
    }
  }

  return {
    shrink,
    closeMs: full ? SHRINK_MS + LAND_MS : CATCH_MS,
    fade: (closing: boolean) => {
      if (!full || again && !closing) return '';
      // On the way back only the map travels: the buttons, labels and source line of this screen would lie in the
      // middle of the quiet map, which shows its own at the last step.
      if (closing) return shrinking ? '[&_[data-on-map]]:opacity-0 [&_[data-route-labels]]:opacity-0' : 'animate-backdrop-out';
      return from ? '' : 'animate-backdrop-in';
    },
  };
}
