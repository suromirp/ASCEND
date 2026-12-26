// The screen grows out of the quiet map of the Briefing and shrinks back into it: the screen is clipped to that map,
// the camera frames the loops in it, and the panel comes up from below. Only with full motion; calm and off stand at
// their end state at once. Without a map to grow from the screen fades as before.

import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { GROW_EASING, GROW_MS, growClip, type Box } from '../../../engine/route/mapGrow';
import { useMotionMode } from '../../core/motion';
import type { MapShare } from '../mapShare';

const FADE_MS = 200;
// The grip of the panel sticks out this far above it.
const GRIP_PX = 20;

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

function animate(screen: HTMLElement, spot: Box, back: boolean): Animation[] {
  if (typeof screen.animate !== 'function') return [];
  const timing: KeyframeAnimationOptions = { duration: GROW_MS, easing: GROW_EASING, fill: back ? 'forwards' : 'none' };
  const clips = growClip(spot, viewport());
  const made = [screen.animate({ clipPath: back ? [clips[1], clips[0]] : clips }, timing)];
  const away = `translateY(calc(100% + ${GRIP_PX}px))`;
  const tray = screen.querySelector<HTMLElement>('[data-grow-tray]');
  if (tray) made.push(tray.animate({ transform: back ? ['translateY(0)', away] : [away, 'translateY(0)'] }, timing));
  return made;
}

export function useMapGrow(share: MapShare | undefined, screen: RefObject<HTMLDivElement | null>) {
  const full = useMotionMode() === 'full';
  // Decided as the screen opens: is there a map to grow from.
  const [from] = useState(() => (full ? share?.origin(viewport()) : undefined));
  const [shrinking, setShrinking] = useState(false);

  // The frame that waits for the first paint of the screen.
  const waiting = useRef(0);

  // After the map moved into the screen (its own layout effect) and before the first paint. Building the screen takes
  // a while on a phone, so the growth starts only once that first frame is there; otherwise it is over before you see it.
  useLayoutEffect(() => {
    if (!from || !screen.current) return;
    const made = animate(screen.current, from, false);
    if (made.length === 0) return;
    made.forEach((a) => a.pause());
    share?.frameAt(from, 0);
    share?.hold();
    waiting.current = requestAnimationFrame(() => {
      waiting.current = requestAnimationFrame(() => {
        made.forEach((a) => a.play());
        share?.enter(GROW_MS);
      });
    });
    return () => {
      cancelAnimationFrame(waiting.current);
      made.forEach((a) => a.cancel());
    };
  }, [from, share, screen]);

  function shrink() {
    if (!full || !screen.current) return;
    const to = share?.origin(viewport());
    if (!to) return;
    cancelAnimationFrame(waiting.current);
    if (animate(screen.current, to, true).length === 0) return;
    setShrinking(true);
    share?.frameAt(to, GROW_MS);
  }

  return {
    shrink,
    closeMs: !full ? 0 : from ? GROW_MS : FADE_MS,
    fade: (closing: boolean) => (!full || (closing ? shrinking : from) ? '' : closing ? 'animate-backdrop-out' : 'animate-backdrop-in'),
  };
}
