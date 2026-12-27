// The labels of the other loops on the map (engine/route/routeAlternatives.ts). A tap chooses that loop. They are real
// buttons over the map and move along with it, so the map needs no font and the label can be read aloud.

import { useEffect, useRef, type RefObject } from 'react';
import type { RoutePoint, RouteStyle } from '../../models/route';
import { clearLabelSpot, dropsLabel, runsOffMap, type RouteLabel, type Zone } from '../../engine/route/routeAlternatives';
import { ROUTE_STYLE_NAME } from '../../engine/route/sessionRoute';
import { runRouteText as text } from '../../text/runRoute';
import type { RouteMapView } from './routeMapView';

const NO_ENDS: readonly RoutePoint[] = [];

export function RouteLabels({ labels, view, onChoose, onMoveRef, bottom = 0, top = 0, ends = NO_ENDS }: {
  labels: RouteLabel[];
  view: RefObject<RouteMapView | undefined>;
  onChoose: (style: RouteStyle) => void;
  // The map calls this on every move, outside React.
  onMoveRef: RefObject<(() => void) | undefined>;
  // A panel covers this much of the bottom of the map: no label lies there.
  bottom?: number;
  // The controls stand in this much of the top: no label there.
  top?: number;
  // The start and end of your loop: no label over their rings.
  ends?: readonly RoutePoint[];
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const place = () => {
      const el = box.current;
      if (!el) return;
      // What lies on the map as well: the buttons, the attribution and the labels placed before.
      const frame = el.getBoundingClientRect();
      const taken: Zone[] = [...(el.parentElement?.querySelectorAll('[data-on-map]') ?? [])].map((e) => {
        const r = e.getBoundingClientRect();
        return { x: r.left - frame.left, y: r.top - frame.top, w: r.width, h: r.height };
      });
      if (top > 0) taken.push({ x: 0, y: 0, w: el.clientWidth, h: top });
      labels.forEach((label, i) => {
        const button = el.children[i] as HTMLElement | undefined;
        if (!button) return;
        const p = view.current?.project(label.at);
        const { clientWidth: w, clientHeight: h } = el;
        const inside = !!p && !runsOffMap(label.points.map((q) => view.current?.project(q)), { w, h });
        button.style.visibility = inside ? 'visible' : 'hidden';
        // `p` is there when `inside`.
        if (!inside || !p) return;
        const size = { w: button.offsetWidth, h: button.offsetHeight };
        const on = (points: readonly RoutePoint[]) => points.flatMap((q) => view.current?.project(q) ?? []);
        const spot = clearLabelSpot({ at: p, along: on(label.points), middle: view.current?.project(label.middle) ?? p, box: { w, h }, label: size, taken, ends: on(ends) });
        if (!spot || dropsLabel(label, { ...spot, ...size }, taken)) {
          button.style.visibility = 'hidden';
          return;
        }
        const { x, y } = spot;
        taken.push({ x, y, ...size });
        button.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      });
    };
    onMoveRef.current = place;
    place();
    return () => {
      if (onMoveRef.current === place) onMoveRef.current = undefined;
    };
  }, [labels, view, onMoveRef, bottom, top, ends]);

  return (
    <div ref={box} className="pointer-events-none absolute inset-x-0 top-0" style={{ bottom }} data-route-labels="">
      {/* The place in the row is the key: after a choice the same button names the other loop and keeps the focus. */}
      {labels.map((label, i) => (
        <button
          key={i}
          type="button"
          aria-label={text.chooseLoop(ROUTE_STYLE_NAME[label.style], label.lines.join(', '))}
          onClick={() => onChoose(label.style)}
          className="pointer-events-auto absolute left-0 top-0 flex min-h-[44px] min-w-[44px] items-center justify-center"
          // It moves with the map: a transition on its place would let it fly there from the corner.
          style={{ visibility: 'hidden', transition: 'none' }}
        >
          <span className="rounded-lg border px-2 py-1 text-center text-xs font-medium tabular-nums leading-tight" style={{ background: 'var(--color-card)', borderColor: 'var(--color-route-other)', color: 'var(--color-ink)' }}>
            {label.lines.map((line) => <span key={line} className="block whitespace-nowrap">{line}</span>)}
          </span>
        </button>
      ))}
    </div>
  );
}
