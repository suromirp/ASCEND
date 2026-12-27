// The panel under the map of the start screen: a grip you swipe or tap, and three sizes. It only holds the size; what
// each size shows is up to the screen. Pure rules: engine/route/startTray.ts.

import { useRef, type PointerEvent, type ReactNode } from 'react';
import { SWIPE_STEP_PX, swipedSize, tappedSize, type TraySize } from '../../../engine/route/startTray';
import { routeStartText as text } from '../../../text/routeStart';
import { haptics } from '../../../utils/haptics';

// `footer` stays under the part that scrolls, so the main button is always on the screen. `over`: the panel lies over
// the map, as a sheet with round corners.
// In rem, so it grows with large letters; never so high that the map is gone.
const HEIGHT: Record<TraySize, string> = { strip: '', half: 'h-[min(28rem,58vh)]', open: 'h-[min(36rem,72vh)]' };

export function StartTray({ size, onSize, children, footer, over = false }: { size: TraySize; onSize: (next: TraySize) => void; children?: ReactNode; footer?: ReactNode; over?: boolean }) {
  // Where the finger went down, and whether this touch already moved the panel: then lifting it is no tap.
  const drag = useRef<{ y: number; moved: boolean } | undefined>(undefined);
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    // Only a finger, a pen or the main mouse button drags.
    if (e.button !== 0) return;
    drag.current = { y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    // A mouse that moves without a button held is no drag.
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      drag.current = undefined;
      return;
    }
    const dy = e.clientY - d.y;
    if (Math.abs(dy) < SWIPE_STEP_PX) return;
    // Each step starts again from here, so one long swipe goes from the strip to open.
    drag.current = { y: e.clientY, moved: true };
    const next = swipedSize(size, dy);
    if (next !== size) {
      haptics.tap();
      onSize(next);
    }
  };
  // Lifting the finger keeps what this touch did until the click that may follow it; the next touch starts fresh.
  const cancel = () => {
    drag.current = undefined;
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
      <div data-no-sheet-drag="" className={`flex flex-col gap-2 pt-6 ${HEIGHT[size]}`} style={footer ? undefined : { paddingBottom: under }}>
        {children && <div className={`overflow-y-auto overscroll-contain px-4 pb-2 ${size === 'strip' ? '' : 'min-h-0 flex-1'}`}>{children}</div>}
        {/* With its own ground: it stays in place while the panel comes up behind it (useMapGrow.ts). */}
        {footer && <div data-grow-foot="" className="relative mt-auto flex shrink-0 flex-col gap-2 px-4" style={{ paddingBottom: under, background: 'var(--color-card)' }}>{footer}</div>}
      </div>
    </div>
  );
}
