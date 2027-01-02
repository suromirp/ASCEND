// The address you searched, as a pin over the map, and a dotted line to the spot you tapped. Drawn over the map and moved
// along with it, like the labels of the routes, so the map needs no picture for it.

import { useEffect, useRef, type RefObject } from 'react';
import type { RoutePoint } from '../../../models/route';
import type { RouteMapView } from '../routeMapView';

export function AddressPin({ at, tap, view, onMoveRef }: { at: RoutePoint; tap?: RoutePoint; view: RefObject<RouteMapView | undefined>; onMoveRef: RefObject<(() => void) | undefined> }) {
  const pin = useRef<SVGGElement>(null);
  const line = useRef<SVGLineElement>(null);
  useEffect(() => {
    const place = () => {
      const a = view.current?.project(at);
      const b = tap && view.current?.project(tap);
      if (pin.current) {
        pin.current.style.visibility = a ? 'visible' : 'hidden';
        if (a) pin.current.setAttribute('transform', `translate(${a.x} ${a.y})`);
      }
      if (!line.current) return;
      line.current.style.visibility = a && b ? 'visible' : 'hidden';
      if (!a || !b) return;
      line.current.setAttribute('x1', String(a.x));
      line.current.setAttribute('y1', String(a.y));
      line.current.setAttribute('x2', String(b.x));
      line.current.setAttribute('y2', String(b.y));
    };
    onMoveRef.current = place;
    place();
    return () => {
      if (onMoveRef.current === place) onMoveRef.current = undefined;
    };
  }, [at, tap, view, onMoveRef]);
  return (
    <svg aria-hidden="true" data-address-pin="" className="pointer-events-none absolute inset-0 h-full w-full">
      <line ref={line} stroke="var(--color-status)" strokeWidth="2" strokeDasharray="1 6" strokeLinecap="round" style={{ visibility: 'hidden' }} />
      {/* The tip of the pin is the address. */}
      <g ref={pin} style={{ visibility: 'hidden' }}>
        <path d="M0 0C-3.5-6-13-12.5-13-21.5a13 13 0 0 1 26 0C13-12.5 3.5-6 0 0Z" fill={tap ? 'var(--color-ink-dim)' : 'var(--color-status)'} stroke="var(--color-bg)" strokeWidth="2" />
        <circle cx="0" cy="-21" r="4.5" fill="var(--color-bg)" />
      </g>
    </svg>
  );
}
