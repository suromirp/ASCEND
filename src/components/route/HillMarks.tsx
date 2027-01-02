// On the map of a route over a hill: a triangle on the top and per way up how often you take it. They lie over the map
// and move along with it, like the labels of the other loops (RouteLabels.tsx), which keep clear of them. A mark that
// had to move aside keeps a short line to its own way up.

import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { HillRoute } from '../../models/route';
import { Icon } from '../core/icons';
import type { RouteMapView } from './routeMapView';

export function HillMarks({ hill, view, onMoveRef }: { hill: Pick<HillRoute, 'top' | 'sides'>; view: RefObject<RouteMapView | undefined>; onMoveRef: RefObject<(() => void) | undefined> }) {
  const box = useRef<HTMLDivElement>(null);
  const lines = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const place = () => {
      const el = box.current;
      if (!el) return;
      // Two marks never lie over each other: the later one moves aside, and hides only when there is no room around it.
      const placed: { x: number; y: number; w: number; h: number }[] = [];
      [hill.top, ...hill.sides.map((s) => s.at)].forEach((point, i) => {
        const mark = el.children[i] as HTMLElement | undefined;
        const p = view.current?.project(point);
        if (!mark) return;
        const { offsetWidth: w, offsetHeight: h } = mark;
        const free = p && [[0, 0], [0, h], [0, -h], [w, 0], [-w, 0], [w, h], [-w, h], [w, -h], [-w, -h]]
          .map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy, w, h }))
          .find((a) => !placed.some((b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 2));
        mark.style.visibility = free ? 'visible' : 'hidden';
        const line = lines.current?.children[i] as SVGElement | undefined;
        const aside = !!p && !!free && (free.x !== p.x || free.y !== p.y);
        if (line) line.style.visibility = aside ? 'visible' : 'hidden';
        if (line && aside) line.setAttribute('d', `M${p.x} ${p.y}L${free.x} ${free.y}`);
        if (!free) return;
        placed.push(free);
        mark.style.transform = `translate(${Math.round(free.x - w / 2)}px, ${Math.round(free.y - h / 2)}px)`;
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
    <>
    <svg ref={lines} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" stroke="var(--color-ink)" strokeWidth="1.5" strokeLinecap="round" data-hill-lines="">
      {[hill.top, ...hill.sides].map((_, i) => <path key={i} style={{ visibility: 'hidden' }} />)}
    </svg>
    <div ref={box} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden" data-hill-marks="">
      {/* A span around it: only an HTML element has an offsetWidth to centre with. */}
      <span data-on-map className={spot} style={{ visibility: 'hidden' }}>
        <svg width="18" height="16" viewBox="0 0 18 16" className="block"><path d="M9 1.5 16.5 14.5H1.5Z" fill="var(--color-ink)" stroke="var(--color-bg)" strokeWidth="1.5" strokeLinejoin="round" /></svg>
      </span>
      {hill.sides.map((s, i) => (
        <span key={i} data-on-map className={`${spot} whitespace-nowrap rounded-full border px-1.5 text-xs font-semibold leading-5 tabular-nums`} style={{ visibility: 'hidden', background: 'var(--color-card)', borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>{s.times}× <span className="inline-block align-[-2px]"><Icon name="omhoog" size={12} /></span></span>
      ))}
    </div>
    </>
  );
}
