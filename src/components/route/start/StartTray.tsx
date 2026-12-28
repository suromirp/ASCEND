// The panel under the map of the start screen: a grip you drag or tap, and three sizes. Under the finger the panel
// follows it; let go and it rests at the nearest size. It only holds the size; what
// each size shows is up to the screen. Pure rules: engine/route/startTray.ts.

import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { useMotionMode } from '../../core/motion';
import { DRAG_START_PX, heldHeight, releasedSize, sizeAtHeight, tappedSize, type TraySize } from '../../../engine/route/startTray';
import { routeStartText as text } from '../../../text/routeStart';
import { haptics } from '../../../utils/haptics';

// `footer` stays under the part that scrolls, so the main button is always on the screen. `over`: the panel lies over
// the map, as a sheet with round corners.
// In rem, so it grows with large letters; never so high that the map is gone.
const HEIGHT: Record<TraySize, string> = { strip: '', half: 'h-[min(28rem,58vh)]', open: 'h-[min(36rem,72vh)]' };

export function StartTray({ size, onSize, children, footer, over = false }: { size: TraySize; onSize: (next: TraySize) => void; children?: ReactNode; footer?: ReactNode; over?: boolean }) {
  // Where the finger went down, how high the panel was then, and whether this touch already moved it: then lifting is no tap.
  const drag = useRef<{ y: number; height: number; rest: Record<TraySize, number>; from: TraySize; y0: number; dy: number; moved: boolean; at: number } | undefined>(undefined);
  const body = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // How high the strip was when last seen: the lowest the panel goes under a finger.
  const stripHeight = useRef<number | undefined>(undefined);
  // The height under the finger; without a finger the size decides.
  const [held, setHeld] = useState<number>();
  const motion = useMotionMode();
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    // Only a finger, a pen or the main mouse button drags.
    if (e.button !== 0) return;
    const height = body.current?.getBoundingClientRect().height ?? 0;
    // The same heights as the classes below, in pixels of this phone and its letter size.
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const vh = window.innerHeight;
    const half = Math.min(28 * rem, 0.58 * vh);
    if (size === 'strip' && height > 0) stripHeight.current = height;
    const rest = { strip: stripHeight.current ?? Math.min(half, 5.5 * rem), half, open: Math.min(36 * rem, 0.72 * vh) };
    drag.current = { y: e.clientY, height, rest, from: size, y0: e.clientY, dy: 0, moved: false, at: e.timeStamp };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    // A mouse that moves without a button held is no drag.
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      drag.current = undefined;
      setHeld(undefined);
      return;
    }
    if (!d.moved) {
      if (Math.abs(e.clientY - d.y) < DRAG_START_PX) return;
      // From here the panel follows: it starts where the finger is now, without a jump.
      d.moved = true;
      d.y = e.clientY;
    }
    const dy = e.clientY - d.y;
    // For the step on letting go the whole way of the finger counts.
    d.dy = e.clientY - d.y0;
    const height = heldHeight(d.height, dy, d.rest);
    setHeld(height);
    const next = sizeAtHeight(height, d.rest, size);
    if (next !== size) {
      haptics.tap();
      onSize(next);
    }
  };
  // Lifting the finger keeps what this touch did until the click that may follow it; the next touch starts fresh.
  const cancel = () => {
    drag.current = undefined;
    setHeld(undefined);
  };
  // Let go: the panel rests at the size it shows.
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (d?.moved) {
      const next = releasedSize(d.from, size, d.dy, e.timeStamp - d.at);
      if (next !== size) {
        haptics.tap();
        onSize(next);
      }
      // The content starts at its top again, as after a tap.
      scroller.current?.scrollTo({ top: 0 });
    }
    setHeld(undefined);
  };
  const under = 'calc(var(--edge-bottom) + 12px)';
  return (
    <div className={`relative shrink-0 border-t${over ? ' rounded-t-2xl' : ''}`} style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }} data-tray-size={size}>
      <button
        type="button"
        aria-label={text.grip[size]}
        aria-expanded={size !== 'strip'}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        // The click is the tap, and the keyboard: a swipe that moved the panel ends without one.
        onClick={(e) => {
          const swiped = e.detail !== 0 && drag.current?.moved;
          drag.current = undefined;
          if (swiped) return;
          haptics.tap();
          onSize(tappedSize(size));
        }}
        // 44 px to hold, of which the upper part lies over the edge of the map: it never covers what is in the panel.
        className="absolute left-1/2 top-[-20px] z-10 flex h-11 w-40 -translate-x-1/2 touch-none items-start justify-center pt-[28px]"
      >
        <span aria-hidden className="h-1 w-10 rounded-full" style={{ background: 'var(--color-control-border)' }} />
      </button>
      {/* The padding is inside the part that scrolls, so a row that runs to the edge of the screen is not cut off. */}
      {/* Above the strip the panel has one height whatever it holds, so the switch at its top stays at one place. */}
      <div ref={body} data-no-sheet-drag="" className={`flex flex-col gap-2 pt-6 ${held === undefined ? HEIGHT[size] : ''}${held === undefined && motion === 'full' ? ' transition-[height] duration-200 ease-out' : ''}`} style={{ ...(footer ? {} : { paddingBottom: under }), ...(held === undefined ? {} : { height: `${held}px` }) }}>
        {children && <div ref={scroller} className={`overflow-y-auto overscroll-contain px-4 pb-2 ${size === 'strip' && held === undefined ? '' : 'min-h-0 flex-1'}`}>{children}</div>}
        {/* With its own ground: it stays in place while the panel comes up behind it (useMapGrow.ts). */}
        {footer && <div data-grow-foot="" className="relative mt-auto flex shrink-0 flex-col gap-2 px-4" style={{ paddingBottom: under, background: 'var(--color-card)' }}>{footer}</div>}
      </div>
    </div>
  );
}
