// On the map of a route over a hill: a triangle on the top and per way up how often you take it. They lie over the map
// and move along with it, like the labels of the other loops (RouteLabels.tsx), which keep clear of them.

import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { HillRoute } from '../../models/route';
import { Icon } from '../core/icons';
import type { RouteMapView } from './routeMapView';

export function HillMarks({ hill, view, onMoveRef }: { hill: Pick<HillRoute, 'top' | 'sides'>; view: RefObject<RouteMapView | undefined>; onMoveRef: RefObject<(() => void) | undefined> }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const el = box.current;
      if (!el) return;
      // Two numbers never lie over each other: zoomed out the first one stays.
      const placed: { x: number; y: number }[] = [];
      [hill.top, ...hill.sides.map((s) => s.at)].forEach((point, i) => {
        const mark = el.children[i] as HTMLElement | undefined;
        const p = view.current?.project(point);
        if (!mark) return;
        const shown = !!p && (i === 0 || !placed.some((q) => Math.abs(q.x - p.x) < mark.offsetWidth + 2 && Math.abs(q.y - p.y) < mark.offsetHeight + 2));
        mark.style.visibility = shown ? 'visible' : 'hidden';
        if (!shown || !p) return;
        placed.push(p);
        mark.style.transform = `translate(${Math.round(p.x - mark.offsetWidth / 2)}px, ${Math.round(p.y - mark.offsetHeight / 2)}px)`;
      });
    };
    onMoveRef.current = place;
    place();
    return () => {
      if (onMoveRef.current === place) onMoveRef.current = undefined;
    };
  }, [hill, view, onMoveRef]);
  const spot = 'absolute left-0 top-0';
  return (
    <div ref={box} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" data-hill-marks="">
      {/* A span around it: only an HTML element has an offsetWidth to centre with. */}
      <span data-on-map className={spot} style={{ visibility: 'hidden' }}>
        <svg width="18" height="16" viewBox="0 0 18 16" className="block"><path d="M9 1.5 16.5 14.5H1.5Z" fill="var(--color-ink)" stroke="var(--color-bg)" strokeWidth="1.5" strokeLinejoin="round" /></svg>
      </span>
      {hill.sides.map((s, i) => (
        <span key={i} data-on-map className={`${spot} whitespace-nowrap rounded-full border px-1.5 text-xs font-semibold leading-5 tabular-nums`} style={{ visibility: 'hidden', background: 'var(--color-card)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>{s.times}× <span className="inline-block align-[-2px]"><Icon name="omhoog" size={12} /></span></span>
      ))}
    </div>
  );
}
