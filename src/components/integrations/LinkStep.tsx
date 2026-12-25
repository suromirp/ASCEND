import type { ReactNode } from 'react';

/** One numbered step on the page that links a watch. */
export function LinkStep({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs" style={{ borderColor: 'var(--color-action)', color: 'var(--color-action)' }}>{n}</span>
      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{children}</p>
    </div>
  );
}
