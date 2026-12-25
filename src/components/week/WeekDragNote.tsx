import { Portal } from '../core/Portal';

/**
 * The sentence shown while dragging. With the finger in the bottom third of the screen it moves to the top
 * (`position="top"`), so the finger never covers it. `live` holds the same sentence, or the outcome of the drop,
 * for the screen reader.
 */
export function WeekDragNote({ text, tone, position, live }: { text?: string; tone?: 'ok' | 'warn' | 'none'; position?: 'top' | 'bottom'; live: string }) {
  return (
    <>
      <p className="sr-only" aria-live="polite" aria-atomic="true">{live}</p>
      {text && (
        <Portal>
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4"
            style={position === 'top' ? { top: 'calc(env(safe-area-inset-top) + 12px)' } : { bottom: 'calc(var(--edge-bottom) + 84px)' }}
          >
            <div
              className="w-full max-w-md rounded-2xl border px-4 py-3 text-sm leading-snug"
              style={{
                background: 'var(--color-card)',
                color: 'var(--color-ink)',
                borderColor: tone === 'warn' ? 'var(--color-warning)' : tone === 'none' ? 'var(--color-control-border)' : 'var(--color-action)',
              }}
            >
              {text}
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}
