// What shows while searching, in place of the map and at the same height so nothing jumps. With
// full motion the bar runs on time: one slowing movement to about 90 percent of the limit, and
// 300 ms ease-out to each new step. In calm and off it stands still at the step.

import { routeWayText } from '../../text/routeWay';
import { useEffect, useRef, useState } from 'react';
import { BAR_STOP_FACTOR, searchBarShare, searchStepFloor, searchStepShare, searchStepText, STEP_SLIDE_MS, type SearchStep } from '../../engine/route/routeSearchSteps';
import { ROUTE_MAP_HEIGHT } from '../../engine/route/routeSheet';
import { useMotionMode } from '../core/motion';
import { Icon } from '../core/icons';

// Writes the width straight on the element, so no render per frame. A new search is a new
// element (key).
function useTimedBar(on: boolean, limitMs: number, floor: number) {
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

// `height` is a lower fixed height (the Briefing). `limitMs` is the limit of the whole search
// (position and searching), for the timed bar.
export function RouteSearching({ steps, current, limitLine, height, limitMs, compact = false }: { steps: SearchStep[]; current: SearchStep; limitLine: string; height?: string; limitMs: number;
  // In the panel of the start screen: smaller, so the panel keeps the size it has with a route.
  compact?: boolean }) {
  const motion = useMotionMode();
  const at = steps.indexOf(current);
  const timed = motion === 'full';
  // The limit is fixed at the start, or the curve would jump once your position arrives.
  const [limit] = useState(limitMs);
  const bar = useTimedBar(timed, limit, searchStepFloor(steps, current));
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex w-full flex-col justify-center overflow-hidden rounded-xl border ${compact ? 'gap-1.5 px-3 py-2' : 'gap-2.5 px-5 py-3'}`}
      style={{ height: ROUTE_MAP_HEIGHT, ...(height ? { height: 'auto', minHeight: height } : {}), borderColor: 'var(--color-card-border)', background: 'var(--color-charcoal)' }}
    >
      <p className={`font-medium leading-snug ${compact ? 'text-sm' : 'text-base'}`} style={{ color: 'var(--color-ink)' }}>{routeWayText.searchingTitle}</p>
      <div className="h-1 w-full overflow-hidden rounded-full" style={{ background: 'var(--color-track)' }}>
        <div
          ref={bar}
          data-bar={timed ? 'time' : 'step'}
          className="h-full rounded-full"
          // Full motion: width per frame from useTimedBar, starting at 0. Otherwise still at the
          // step, without a transition.
          style={{ width: timed ? '0%' : `${Math.round(searchStepShare(steps, current) * 100)}%`, background: 'var(--color-status)', transition: 'none' }}
        />
      </div>
      <ol className={`flex flex-col ${compact ? 'gap-0.5' : 'gap-1.5'}`}>
        {steps.map((step, i) => {
          const done = i < at;
          const now = i === at;
          return (
            <li key={step} className={`flex items-center gap-2 leading-snug ${compact ? 'text-xs' : 'text-sm'}`} style={{ color: now ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>
              <span className="flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden>
                {done ? <Icon name="vinkje" size={16} /> : <span className="h-1.5 w-1.5 rounded-full" style={{ background: now ? 'var(--color-ink)' : 'var(--color-track)' }} />}
              </span>
              <span>{searchStepText(step)}{done ? '' : now ? '…' : ''}</span>
            </li>
          );
        })}
      </ol>
      <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{limitLine}</p>
    </div>
  );
}
