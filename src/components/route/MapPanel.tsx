// A screen that is a map with a panel over it. The panel is ordinary scrolling content on top of a map that stays in
// place, so it follows the finger by itself; the grip and a button to a block are the way without a swipe.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref, useImperativeHandle } from 'react';
import { PANEL_OVERLAP_PX, mapAbove, panelRest, raisedScroll } from '../../engine/today/briefing/panelRest';
import { briefingText as text } from '../../text/briefing';
import { haptics } from '../../utils/haptics';
import { useMotionMode } from '../core/motion';

// Below this the panel lies at rest.
const REST_PX = 2;
// While the screen opens, what the phone already knows (the weather, the watch) still comes in.
const OPENING_MS = 500;
// Room above a block that a button scrolls to.
const BLOCK_ROOM_PX = 24;
// `gap-3` between the blocks.
const BLOCK_GAP_PX = 12;

export interface MapPanelHandle {
  /** Down to rest, at once: the screen behind the map grows out of the whole map. */
  rest(): void;
  /** The block with this name (`data-panel-block`) in view, with the focus on it. */
  show(block: string): void;
}

/**
 * `behind`: what lies behind the panel and stays there. With `fits` it is as high as its own content instead of the
 * rest of the screen, and it moves along with the panel. Without `behind` the content is a plain page.
 * `lead`: a block above the rest that comes and goes; it takes its room from the map, so what is below it stays.
 * `moment`: the panel gets its height once for each moment, and changes only after something you did. What a search
 * brings in the meantime moves nothing.
 */
export function MapPanel({ behind, fits = false, lead, moment = '', children, ref }: { behind?: ReactNode; fits?: boolean; lead?: ReactNode; moment?: string; children?: ReactNode; ref?: Ref<MapPanelHandle> }) {
  const motion = useMotionMode();
  const scroller = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLElement>(null);
  const blocks = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const above = useRef<HTMLDivElement>(null);
  // The height of the map without and with the block above the rest.
  const [size, setSize] = useState<{ whole: number; map: number }>();
  // The panel may still get another height: while the screen opens, and once after something you did.
  const free = useRef({ until: 0, once: true });
  const [raised, setRaised] = useState(false);
  const pulls = !!behind && !fits;

  const measure = useCallback(() => {
    const box = scroller.current;
    const inside = blocks.current;
    if (!box || !inside || !panel.current || box.clientHeight === 0) return;
    const top = panel.current.getBoundingClientRect().top;
    const height = above.current?.getBoundingClientRect().height ?? 0;
    const taken = height > 0 ? Math.round(height) + BLOCK_GAP_PX : 0;
    // Never while the panel is up: the map and the words under the finger stay where they are.
    const fresh = box.scrollTop < REST_PX && (free.current.once || performance.now() < free.current.until);
    let whole: number | undefined;
    if (fresh) {
      free.current.once = false;
      const ends = [...inside.children].map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.bottom - top);
      whole = box.clientHeight - panelRest(box.clientHeight, ends, inside.getBoundingClientRect().bottom - top) + PANEL_OVERLAP_PX + taken;
    }
    setSize((now) => {
      const base = whole ?? now?.whole;
      if (base === undefined) return now;
      const next = { whole: base, map: mapAbove(base, taken) };
      return now && Math.abs(now.whole - next.whole) < 1 && Math.abs(now.map - next.map) < 1 ? now : next;
    });
  }, []);

  useLayoutEffect(() => { free.current.until = performance.now() + OPENING_MS; }, []);

  // Something you did, or a screen of another size (turned, unfolded): the height is chosen again.
  useLayoutEffect(() => {
    if (!pulls) return;
    free.current.once = true;
    measure();
    const again = () => { free.current.once = true; measure(); };
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [pulls, moment, measure]);

  useLayoutEffect(() => {
    if (!pulls) return;
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    if (scroller.current) watch.observe(scroller.current);
    if (blocks.current) watch.observe(blocks.current);
    return () => watch.disconnect();
  }, [pulls, measure]);

  // Before the screen shows it: a block that came above the numbers has taken its room from the map by then.
  useLayoutEffect(() => { if (pulls) measure(); });

  useEffect(() => {
    const box = scroller.current;
    if (!pulls || !box) return;
    const onScroll = () => {
      // What is in view keeps its place when a block below or above it goes away: the page never gets shorter than this.
      if (page.current) page.current.style.minHeight = `${Math.floor(box.scrollTop + box.clientHeight)}px`;
      setRaised(box.scrollTop >= REST_PX);
      measure();
    };
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => box.removeEventListener('scroll', onScroll);
  }, [pulls, measure]);

  const go = useCallback((top: number) => scroller.current?.scrollTo({ top, behavior: motion === 'full' ? 'smooth' : 'instant' }), [motion]);

  useImperativeHandle(ref, () => ({
    rest: () => scroller.current?.scrollTo({ top: 0, behavior: 'instant' }),
    show: (name) => {
      const box = scroller.current;
      const block = blocks.current?.querySelector<HTMLElement>(`[data-panel-block="${name}"]`);
      if (!box || !block) return;
      go(box.scrollTop + block.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom + BLOCK_ROOM_PX);
      block.focus({ preventScroll: true });
    },
  // The same handle as long as nothing changes, or a screen that keeps it in its state would draw forever.
  }), [go]);

  const grip = () => {
    const box = scroller.current;
    if (!box || !size) return;
    haptics.tap();
    go(raised ? 0 : raisedScroll(box.clientHeight - size.map + PANEL_OVERLAP_PX, box.clientHeight, box.scrollHeight - box.clientHeight));
  };

  if (!behind) {
    return (
      <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div ref={blocks} className="mx-auto flex max-w-md flex-col gap-3 px-4 pb-6 pt-2">{lead}{children}</div>
      </div>
    );
  }
  return (
    <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain" data-map-panel={raised ? 'up' : 'rest'}>
      <div ref={page} className={`flex min-h-full flex-col ${fits ? '' : 'relative'}`}>
        <div
          className={fits ? 'relative shrink-0' : 'sticky top-0 shrink-0 overflow-hidden'}
          style={fits ? { paddingBottom: PANEL_OVERLAP_PX } : { height: size ? size.map : '50vh' }}
        >
          {behind}
        </div>
        <section ref={panel} aria-label={text.panel} className="relative z-10 flex-1 rounded-t-2xl border-t" style={{ marginTop: -PANEL_OVERLAP_PX, background: 'var(--color-surface)', borderColor: 'var(--color-card-border)' }}>
          {!fits && (
            // 44 px to hold; it runs over the edge of the panel, so it takes no room from the first block.
            <button type="button" aria-expanded={raised} aria-label={raised ? text.gripDown : text.grip} onClick={grip} className="absolute left-1/2 top-[-18px] z-10 flex h-11 w-40 -translate-x-1/2 items-start justify-center pt-[27px]">
              <span aria-hidden className="h-1 w-10 rounded-full" style={{ background: 'var(--color-control-border)' }} />
            </button>
          )}
          <div ref={blocks} className="mx-auto flex max-w-md flex-col gap-3 px-4 pb-6 pt-6"><div ref={above} className="empty:hidden">{lead}</div>{children}</div>
        </section>
      </div>
    </div>
  );
}
