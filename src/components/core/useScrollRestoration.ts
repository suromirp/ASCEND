import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { pageMemory, scrollKey } from '../../utils/pageMemory';
import { restoreScroll, type RestoreHandle } from '../../utils/scrollRestore';

// The page scrolls in <main> (App.tsx) and not in the window, and <main> stays when the page changes. Without this a
// new page would take over the scroll height of the previous one. So every step in the history has its own height:
// forward starts at the top, back (also after a reload) returns to the old height once the page is long enough, and
// the same page with another step stays where it is.
export function useScrollRestoration(scroller: RefObject<HTMLElement | null>, ready: boolean): void {
  const location = useLocation();
  const navigationType = useNavigationType();
  const keyRef = useRef('');
  const pathRef = useRef<string | null>(null);
  // While restoring, the height in between (cut off) is not stored.
  const trackingRef = useRef(true);
  const restoreRef = useRef<RestoreHandle | null>(null);
  const tokenRef = useRef(0);

  useEffect(() => {
    const el = scroller.current;
    if (!el || !ready) return;
    const onScroll = () => {
      if (trackingRef.current && keyRef.current) pageMemory.set(keyRef.current, Math.round(el.scrollTop));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scroller, ready]);

  // Before the first paint of the step.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !ready) return;
    const key = scrollKey(location);
    const samePath = pathRef.current === location.pathname;
    pathRef.current = location.pathname;
    keyRef.current = key;
    tokenRef.current++;
    restoreRef.current?.cancel();
    restoreRef.current = null;

    let target: number | null = null;
    if (navigationType === 'POP') target = pageMemory.get<number>(key) ?? 0;
    else if (!samePath) target = 0;
    if (target === null) {
      trackingRef.current = true;
      return;
    }

    trackingRef.current = false;
    const token = ++tokenRef.current;
    restoreRef.current = restoreScroll(el, target, () => {
      // Only the last request switches storing on again.
      if (tokenRef.current === token) trackingRef.current = true;
    });
    // Per step, not per new location object.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, ready]);
}
