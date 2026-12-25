import { useEffect, useRef, type ReactNode } from 'react';
import { haptics } from '../../../utils/haptics';
import { reducedMotion } from '../../../utils/motion';

export interface DockItem {
  key: string;
  /** What it is about, above your answer. */
  title: string;
  value?: string;
  /** In place of the answer. */
  empty: string;
  picture: ReactNode;
  open: boolean;
  onToggle: () => void;
  question: string;
  children: ReactNode;
}

/** The answers that shape the trek, side by side. One opens below them, with its question above the choices. */
export function TrekDock({ items }: { items: readonly DockItem[] }) {
  const tray = useRef<HTMLElement>(null);
  const open = items.find((i) => i.open);
  const key = open?.key;
  useEffect(() => {
    if (key) tray.current?.scrollIntoView?.({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [key]);
  return (
    <div className="flex flex-col gap-2">
      <div className="-mx-2 grid grid-cols-[repeat(auto-fit,minmax(3.9rem,1fr))] gap-1">
        {items.map((i) => (
          <button
            key={i.key}
            type="button"
            aria-expanded={i.open}
            onClick={() => { haptics.tap(); i.onToggle(); }}
            className="flex min-w-0 flex-col items-center gap-1 rounded-2xl border pb-2 pt-2.5 text-center text-xs font-semibold tracking-tight tabular-nums transition-colors duration-150"
            style={{ background: 'var(--color-card)', borderColor: i.open ? 'var(--color-ink)' : 'var(--color-card-border)', color: i.value ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}
          >
            <span aria-hidden style={{ color: i.value ? 'var(--color-sport-mountain)' : 'var(--color-ink-dim)' }}>{i.picture}</span>
            <span className="max-w-full break-words">
              <span className="block font-normal" style={{ color: 'var(--color-ink-dim)' }}>{i.title} </span>
              {i.value ?? <span className="font-normal">{i.empty}</span>}
            </span>
          </button>
        ))}
      </div>
      {open && (
        <section key={open.key} ref={tray} aria-label={open.question} className="mx-row-in flex scroll-mb-3 flex-col gap-3 rounded-2xl border p-4" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
          <h3 className="text-base font-semibold" style={{ color: 'var(--color-ink)' }}>{open.question}</h3>
          {open.children}
        </section>
      )}
    </div>
  );
}
