import { useCallback, useRef, useState } from 'react';

// The height of an element, also when it changes (an outcome line above the button).
export function useHeight<T extends HTMLElement>(): [(el: T | null) => void, number | undefined] {
  const [height, setHeight] = useState<number | undefined>();
  const observer = useRef<ResizeObserver | undefined>(undefined);
  // One function for the whole life of the page, so that React calls it only on mount and unmount.
  const ref = useCallback((el: T | null) => {
    observer.current?.disconnect();
    observer.current = undefined;
    if (!el) return;
    const measure = () => setHeight((h) => (h === el.offsetHeight ? h : el.offsetHeight));
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      observer.current = new ResizeObserver(measure);
      observer.current.observe(el);
    }
  }, []);
  return [ref, height];
}
