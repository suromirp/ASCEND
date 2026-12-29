// A sheet at the bottom that follows the finger between closed and open and is never dragged away. `--p` on the sheet
// goes from 0 (closed) to 1 (open); what grows has the class `pull-size`, and a part with `data-still` does not drag.

import { useLayoutEffect, useRef, type PointerEvent } from 'react';

const TAP_PX = 8;
// A quick flick counts, however short: pixels per millisecond over the last moment before you let go.
const FLICK = 0.3;
const FLICK_MS = 80;
// This share of the way is enough to go on by itself.
const ENOUGH = 0.33;

export function usePullSheet({ open, travel, onToggle, still = false }: {
  open: boolean;
  /** How many pixels lie between closed and open. */
  travel: number;
  onToggle: (open: boolean) => void;
  /** There is nothing to pull up. */
  still?: boolean;
}) {
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; y: number; from: number; p: number; trail: { y: number; t: number }[]; moved: boolean } | null>(null);

  const place = (p: number, moving: boolean) => {
    sheet.current?.style.setProperty('--p', String(p));
    sheet.current?.setAttribute('data-moving', String(moving));
  };
  useLayoutEffect(() => place(open ? 1 : 0, false), [open]);

  const onPointerDown = (e: PointerEvent) => {
    if (still || (e.target as HTMLElement).closest('[data-still]')) return;
    const from = open ? 1 : 0;
    drag.current = { id: e.pointerId, y: e.clientY, from, p: from, trail: [{ y: e.clientY, t: e.timeStamp }], moved: false };
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.abs(e.clientY - d.y) < TAP_PX) return;
    if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
    d.moved = true;
    d.trail = [...d.trail, { y: e.clientY, t: e.timeStamp }].filter((q) => e.timeStamp - q.t <= FLICK_MS);
    d.p = Math.max(0, Math.min(1, d.from + (d.y - e.clientY) / travel));
    place(d.p, true);
  };
  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId || !d.moved) return;
    const [first] = d.trail.filter((q) => e.timeStamp - q.t <= FLICK_MS);
    const speed = first ? (first.y - e.clientY) / Math.max(16, e.timeStamp - first.t) : 0;
    const next = Math.abs(speed) > FLICK ? speed > 0 : d.from === 0 ? d.p > ENOUGH : d.p > 1 - ENOUGH;
    place(next ? 1 : 0, false);
    if (next !== open) onToggle(next);
  };
  return { sheet, pull: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp } };
}
