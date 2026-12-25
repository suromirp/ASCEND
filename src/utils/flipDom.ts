import { applyOverride, flipDeltas, flipDuration, isArmed, waitForClear, FLIP_FADE_MS, type FlipDelta, type FlipStyle, type Rect } from '../components/core/flip';

// A moved training slides to its new day; the calculation is in components/core/flip.ts. `armFlip` measures the rows
// just before an action that changes the plan, `playFlip` runs after the render. Without arming nothing moves, so a
// background sync never animates. Rows are matched by id, because a moved training stands in another element.

interface Armed {
  at: number;
  rects: Map<string, Rect>;
  days: Map<string, string>;
}

let armed: Armed | null = null;
let origin: { id: string; pageTop: number; at: number } | null = null;
let running: Animation[] = [];
// Number of the round: an old poll that still waits for a sheet stops as soon as a new round begins, after it has
// cleaned up its rows.
let round = 0;
let abandonPending: (() => void) | null = null;

const ROW = '[data-session-row]';
const EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';

const scroller = () => document.getElementById('app-scroll');

// Positions relative to the list and not to the page: an opening sheet can fix the page and shift the scroll height,
// which must not count as a move of the rows.
function base(): { top: number; left: number } {
  const root = document.querySelector<HTMLElement>('[data-week-day]')?.parentElement;
  const r = root?.getBoundingClientRect();
  if (r) return { top: r.top, left: r.left };
  const sc = scroller();
  return { top: -(sc?.scrollTop ?? 0), left: -(sc?.scrollLeft ?? 0) };
}

function measure(): { rects: Map<string, Rect>; days: Map<string, string> } {
  const b = base();
  const st = -b.top;
  const sl = -b.left;
  const rects = new Map<string, Rect>();
  const days = new Map<string, string>();
  for (const el of document.querySelectorAll<HTMLElement>(ROW)) {
    const id = el.dataset.sessionRow;
    if (!id) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    rects.set(id, { left: r.left + sl, top: r.top + st, width: r.width, height: r.height });
    days.set(id, el.closest<HTMLElement>('[data-week-day]')?.dataset.weekDay ?? '');
  }
  return { rects, days };
}

/** Just before an action that changes the plan. Without rows in view nothing will move. */
export function armFlip(): void {
  if (typeof document === 'undefined') return;
  try {
    const m = measure();
    armed = m.rects.size > 0 ? { at: performance.now(), ...m } : null;
  } catch {
    armed = null;
  }
}

/** After an action that failed nothing moved, so nothing may slide. */
export function disarmFlip(): void {
  armed = null;
  origin = null;
}

/** After dropping a floating row: the row starts where you let go, not at its old place. */
export function setFlipOrigin(id: string, viewportTop: number): void {
  if (typeof document === 'undefined') return;
  origin = { id, pageTop: viewportTop - base().top, at: performance.now() };
}

function stopRunning() {
  for (const a of running) a.cancel();
  running = [];
}

function sheetOpen(): boolean {
  return document.querySelector('.animate-sheet-in, .animate-sheet-out') !== null;
}

function rowEl(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-session-row="${CSS.escape(id)}"]`);
}

/**
 * Call this in a layout effect. When it sees no move yet, because of a render in between, the arming stays until it
 * expires.
 */
export function playFlip(style: FlipStyle): void {
  if (typeof document === 'undefined' || !armed) return;
  const now = performance.now();
  if (!isArmed(armed.at, now)) {
    armed = null;
    origin = null;
    return;
  }
  try {
    stopRunning();
    abandonPending?.();
    abandonPending = null;
    const mine = ++round;
    const after = measure();
    const startRects = origin && isArmed(origin.at, now) ? applyOverride(armed.rects, origin.id, origin.pageTop) : armed.rects;
    const deltas = flipDeltas(startRects, after.rects);
    if (deltas.size === 0) return;
    // Wait until a training really changed day. A render in between still has the old data; playing then would first
    // slide back to the old place.
    const dayChanged = [...after.days].some(([id, day]) => armed!.days.has(id) && armed!.days.get(id) !== day);
    if (!dayChanged) return;
    const before = armed;
    armed = null;
    origin = null;
    if (style === 'none') return;

    // Put the rows back before the first frame. The quiet style does not slide: only the row that changed day fades
    // in.
    const targets: { el: HTMLElement; id: string; delta: FlipDelta }[] = [];
    for (const [id, delta] of deltas) {
      const el = rowEl(id);
      if (!el) continue;
      if (style === 'fade' && before.days.get(id) === after.days.get(id)) continue;
      targets.push({ el, id, delta });
      if (style === 'slide') el.style.transform = `translate(${delta.dx}px, ${delta.dy}px)`;
      else el.style.opacity = '0';
    }
    if (targets.length === 0) return;

    const clear = () => {
      for (const t of targets) {
        t.el.style.removeProperty('transform');
        t.el.style.removeProperty('opacity');
        t.el.style.removeProperty('z-index');
      }
    };
    const play = () => {
      const live = targets.filter((t) => t.el.isConnected);
      for (const t of live) {
        t.el.style.removeProperty('transform');
        t.el.style.removeProperty('opacity');
        try {
          if (style === 'slide') {
            t.el.style.zIndex = '5';
            const a = t.el.animate(
              [{ transform: `translate(${t.delta.dx}px, ${t.delta.dy}px)` }, { transform: 'none' }],
              { duration: flipDuration(Math.hypot(t.delta.dx, t.delta.dy)), easing: EASING },
            );
            const done = () => t.el.style.removeProperty('z-index');
            a.addEventListener('finish', done);
            a.addEventListener('cancel', done);
            running.push(a);
          } else {
            running.push(t.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FLIP_FADE_MS, easing: 'ease-out' }));
          }
        } catch {
          t.el.style.removeProperty('z-index');
        }
      }
    };

    // Wait until the sheet of the proposal is gone; after the limit the rows simply stand in their final place.
    if (!sheetOpen()) {
      play();
      return;
    }
    abandonPending = clear;
    waitForClear({
      busy: sheetOpen,
      play: () => { abandonPending = null; play(); },
      giveUp: () => { abandonPending = null; clear(); },
      current: () => mine === round,
      now: () => performance.now(),
      later: (fn, ms) => { window.setTimeout(fn, ms); },
    });
  } catch {
    armed = null;
  }
}
