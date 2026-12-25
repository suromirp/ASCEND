import type { ReactNode } from 'react';
import { Portal } from '../core/Portal';

/**
 * The floating copy of the row you hold. It lives in a Portal, so the card of the week does not clip it. The border
 * takes the colour of the day below, because on a narrow screen the row covers almost the whole target. With a day
 * (`settled`) it slides to a fixed place above that day, so the label stays visible. Without a day it follows the
 * finger with no transition. In "Rustig" and "Uit" it jumps to the end state.
 */
export function WeekDragGhost({ left, width, top, settled = false, tone, children }: { left: number; width: number; top: number; settled?: boolean; tone?: 'ok' | 'warn' | 'none'; children: ReactNode }) {
  const border = tone === 'warn' ? 'var(--color-warning)' : tone === 'none' ? 'var(--color-control-border)' : 'var(--color-action)';
  return (
    <Portal>
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed z-[60] overflow-hidden rounded-2xl border ${settled ? 'mx-ghost-settled' : ''}`}
        style={{
          left,
          width,
          top: 0,
          transform: `translateY(${top}px)`,
          background: 'var(--color-raised)',
          borderColor: border,
          borderWidth: 2,
          boxShadow: '0 8px 24px color-mix(in srgb, var(--color-shadow) 55%, transparent)',
        }}
      >
        {children}
      </div>
    </Portal>
  );
}
