import { useCallback, useEffect, useRef } from 'react';

// Dragging with a finger or mouse, shared by the goals and the trainings in Week. The list itself knows what a place
// or day is and passes that in `locate`. Dragging is not a layer for the back button.

const EDGE_TOP = 90;
const EDGE_BOTTOM = 130;
const EDGE_STEP = 10;

// How many pixels the page scrolls per frame near its top or bottom edge. For an own box (a sheet) the edges of that
// box count, and they are narrower: `edges`.
export function edgeScroll(y: number, top: number, height: number, edges: { top: number; bottom: number } = { top: EDGE_TOP, bottom: EDGE_BOTTOM }): number {
  if (y < top + edges.top) return -EDGE_STEP;
  if (y > height - edges.bottom) return EDGE_STEP;
  return 0;
}

export const BOX_EDGES = { top: 40, bottom: 40 };

export interface VerticalDragHandlers<T> {
  // Which target belongs to this height on the screen.
  locate: (y: number) => T;
  // Every movement and every frame while scrolling: the target, and how far the finger went (including the scroll).
  onChange: (target: T, dy: number) => void;
  // Let go: the target the finger was on.
  onDrop: (target: T) => void;
  // Cancelled by the browser or the app (pointercancel): nothing changes.
  onCancel: () => void;
  // Picks up only after this many pixels of vertical movement; letting go earlier is a tap and not a drag. 0 is at
  // once.
  threshold?: number;
  // Picked up (the threshold is reached); not called with a threshold of 0.
  onPickUp?: () => void;
  // Let go without reaching the threshold.
  onTap?: () => void;
  // The box that scrolls, as an element or a selector; the page (#app-scroll) by default. A sheet is its own box: the
  // scrolling at the edges is then inside it.
  scroller?: HTMLElement | string | null;
}

interface StartEvent { button?: number; clientY: number; preventDefault: () => void }

export function useVerticalDrag() {
  const cleanup = useRef<(() => void) | null>(null);
  const abort = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  const start = useCallback(<T,>(e: StartEvent, h: VerticalDragHandlers<T>) => {
    if (e.button !== undefined && e.button > 0) return;
    e.preventDefault();
    // A new drag while one is still running (a second finger): the old one is ended cleanly, so that no floating row
    // stays behind.
    abort.current?.();
    const custom = h.scroller !== undefined;
    const scroller = typeof h.scroller === 'string' ? document.querySelector<HTMLElement>(h.scroller) : custom ? h.scroller : document.getElementById('app-scroll');
    const startY = e.clientY;
    const startScroll = scroller?.scrollTop ?? 0;
    const threshold = h.threshold ?? 0;
    let lastY = startY;
    let raf = 0;
    let picked = false;
    const update = () => {
      const dy = lastY - startY + ((scroller?.scrollTop ?? 0) - startScroll);
      h.onChange(h.locate(lastY), dy);
    };
    const loop = () => {
      if (scroller) {
        const box = scroller.getBoundingClientRect();
        scroller.scrollTop += custom ? edgeScroll(lastY, box.top, box.bottom, BOX_EDGES) : edgeScroll(lastY, box.top, window.innerHeight);
        update();
      }
      raf = requestAnimationFrame(loop);
    };
    const pick = () => {
      picked = true;
      h.onPickUp?.();
      raf = requestAnimationFrame(loop);
      update();
    };
    const move = (ev: globalThis.PointerEvent) => {
      lastY = ev.clientY;
      if (!picked) {
        if (Math.abs(lastY - startY) > threshold) pick();
        return;
      }
      update();
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      cleanup.current = null;
      abort.current = null;
    };
    const up = () => {
      stop();
      if (!picked) { h.onTap?.(); return; }
      h.onDrop(h.locate(lastY));
    };
    const cancel = () => { stop(); if (picked || threshold === 0) h.onCancel(); };
    cleanup.current = stop;
    abort.current = cancel;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    if (threshold === 0) pick();
  }, []);

  // Stops a running drag without doing anything (another week, a sheet that opens).
  const cancel = useCallback(() => { cleanup.current?.(); }, []);

  return { start, cancel };
}
