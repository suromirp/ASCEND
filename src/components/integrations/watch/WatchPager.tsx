// A tap on a dot scrolls smoothly only with motion on "Normaal"; "Rustig", "Uit" and reduced motion jump to the end
// state.

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { WatchModel } from '../../../data/watchModels';
import { pageDotLabel, pageScrollBehavior } from '../../../engine/integrations/watchFields';
import { useMotionMode } from '../../core/motion';
import { WatchFace } from './WatchFace';

export function WatchPager({
  model,
  pages,
  page,
  onPageChange,
  selected,
  onPick,
  contentKey,
}: {
  model: WatchModel;
  pages: readonly (readonly string[])[];
  page: number;
  onPageChange: (page: number) => void;
  selected?: { page: number; cell: number };
  onPick: (page: number, cell: number) => void;
  // Changes when another kind or version is shown; the strip then jumps to the page at once.
  contentKey: string;
}) {
  const motion = useMotionMode();
  const strip = useRef<HTMLDivElement>(null);
  const settle = useRef<number | undefined>(undefined);
  const pageNow = useRef(page);
  // A layout effect, and before the jump below: after "Pagina erbij" the jump must know the new page.
  useLayoutEffect(() => {
    pageNow.current = page;
  }, [page]);

  const jump = useCallback((index: number, behavior: ScrollBehavior) => {
    const el = strip.current;
    if (el) el.scrollTo({ left: index * el.clientWidth, behavior });
  }, []);

  useLayoutEffect(() => {
    // Only for other contents or another number of pages, not for every swipe.
    jump(Math.min(pageNow.current, pages.length - 1), 'auto');
  }, [contentKey, pages.length, jump]);

  useEffect(() => () => window.clearTimeout(settle.current), []);

  const onScroll = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const el = strip.current;
      if (!el || el.clientWidth === 0) return;
      const index = Math.min(pages.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)));
      if (index !== page) onPageChange(index);
    }, 60);
  };

  const current = Math.min(page, pages.length - 1);
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        ref={strip}
        onScroll={onScroll}
        className="flex w-full snap-x snap-mandatory overflow-x-auto"
        style={{ scrollbarWidth: 'none', overscrollBehaviorX: 'contain' }}
      >
        {pages.map((fields, p) => (
          <div key={p} className="w-full flex-none snap-center px-1 py-2">
            <WatchFace model={model} fields={fields} page={p} selected={selected?.page === p ? selected.cell : undefined} onPick={(cell) => onPick(p, cell)} />
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1">
        {pages.map((_, p) => (
          <button
            key={p}
            type="button"
            aria-label={pageDotLabel(p, pages.length)}
            aria-current={p === current ? 'true' : undefined}
            className="flex h-11 w-11 items-center justify-center"
            onClick={() => {
              onPageChange(p);
              jump(p, pageScrollBehavior(motion));
            }}
          >
            <span aria-hidden className="block h-2.5 w-2.5 rounded-full" style={{ background: p === current ? 'var(--color-ink)' : 'var(--color-card-border)' }} />
          </button>
        ))}
      </div>
      <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{pageDotLabel(current, pages.length)}</p>
    </div>
  );
}
