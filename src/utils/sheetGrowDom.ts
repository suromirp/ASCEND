import { resolveMotion, type MotionMode } from '../engine/settings/motionSettings';
import { growKeyframes, growOpacity, growPlan, isFreshOrigin, type GrowPhase, type Rect } from '../components/planning/growPlan';

// A row with `data-sheet-from` grows into the sheet it opens and the sheet shrinks back on closing, drawn as a plain
// plane in the colour of the sheet. The calculation is in components/planning/growPlan.ts. When something fails the
// plane is removed and the normal sheet remains.

let installed = false;
let last: { el: Element; at: number } | null = null;

/**
 * A tap outside such a row clears the remembered one, so a sheet that does not come from a row never grows out of it.
 */
export function installSheetOrigin(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener(
    'click',
    (e) => {
      const target = e.target as Element | null;
      const el = target && typeof target.closest === 'function' ? target.closest('[data-sheet-from]') : null;
      last = el ? { el, at: performance.now() } : null;
    },
    { capture: true, passive: true },
  );
}

// The motion setting as it stands on <html>; `prefers-reduced-motion` counts as off.
function documentMotion(): MotionMode {
  const reduced = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return resolveMotion({ motion: document.documentElement.dataset.motion }, reduced);
}

const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
};

const viewportOf = () => ({ width: window.innerWidth, height: window.innerHeight });

export interface SheetGrow {
  /** Shrinks to the row and returns the duration in ms, or 0 when there is nothing to shrink to. */
  close: () => number;
  /** Removes the plane when the panel goes away. */
  dispose: () => void;
}

// The row that was just tapped, if it is still valid. The first sheet uses it up.
function takeOrigin(): Element | null {
  const origin = last;
  last = null;
  if (!origin) return null;
  const r = origin.el.getBoundingClientRect();
  return isFreshOrigin({ at: origin.at }, performance.now(), { isConnected: origin.el.isConnected, width: r.width, height: r.height }) ? origin.el : null;
}

/**
 * Call this as soon as the panel is in the document. Null when the sheet does not come from a row or there is nothing
 * to animate.
 */
export function startSheetGrow(panel: HTMLElement): SheetGrow | null {
  if (typeof document === 'undefined' || typeof panel.animate !== 'function') return null;
  const row = takeOrigin();
  if (!row) return null;
  if (documentMotion() !== 'full') return null;

  let veil: HTMLElement | null = null;
  const removeVeil = () => {
    veil?.remove();
    veil = null;
  };

  // The attribute goes first: it stops the slide of the panel, so the size measured below is the final one. It comes
  // off again when this fails.
  panel.setAttribute('data-grow', '');
  const play = (from: Rect, to: Rect, phase: GrowPhase): number => {
    const plan = growPlan('full', from, to, viewportOf(), phase);
    if (!plan) return 0;
    removeVeil();
    try {
      const el = document.createElement('div');
      el.setAttribute('aria-hidden', 'true');
      Object.assign(el.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        width: `${to.width}px`,
        height: `${to.height}px`,
        boxSizing: 'border-box',
        transformOrigin: '0 0',
        pointerEvents: 'none',
        zIndex: '60',
        opacity: '0',
        background: 'var(--color-card)',
        border: '1px solid var(--color-card-border)',
        borderRadius: '20px 20px 0 0',
        willChange: 'transform, opacity',
      });
      document.body.appendChild(el);
      veil = el;
      const move = el.animate(growKeyframes(plan.from, plan.to, phase), { duration: plan.durationMs, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'both' });
      el.animate(growOpacity(plan.durationMs, phase), { duration: plan.durationMs, easing: 'linear', fill: 'both' });
      const done = () => {
        if (veil === el) removeVeil();
      };
      move.addEventListener('finish', done);
      move.addEventListener('cancel', done);
      return plan.durationMs;
    } catch {
      removeVeil();
      return 0;
    }
  };

  try {
    if (!play(rectOf(row), rectOf(panel), 'open')) {
      panel.removeAttribute('data-grow');
      return null;
    }
  } catch {
    removeVeil();
    panel.removeAttribute('data-grow');
    return null;
  }

  return {
    close: () => {
      try {
        const r = row.getBoundingClientRect();
        if (!row.isConnected || r.width <= 0 || r.height <= 0) return 0;
        panel.setAttribute('data-grow', '');
        const ms = play(rectOf(row), rectOf(panel), 'close');
        if (!ms) panel.removeAttribute('data-grow');
        return ms;
      } catch {
        removeVeil();
        return 0;
      }
    },
    dispose: () => {
      removeVeil();
      panel.removeAttribute('data-grow');
    },
  };
}
