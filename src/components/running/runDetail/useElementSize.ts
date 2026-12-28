import { useCallback, useRef, useState } from 'react';

// The charts draw in real pixels, so they need their width. Before the first measure `first` stands in.
export function useElementSize(first = 360): [ref: (node: HTMLElement | null) => void, width: number, height: number] {
  const [size, setSize] = useState({ w: first, h: 0 });
  const stop = useRef<(() => void) | undefined>(undefined);
  const ref = useCallback((node: HTMLElement | null) => {
    stop.current?.();
    stop.current = undefined;
    if (!node) return;
    const read = () => {
      const { offsetWidth: w, offsetHeight: h } = node;
      if (w > 0) setSize((now) => (now.w === w && now.h === h ? now : { w, h }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const seen = new ResizeObserver(read);
    seen.observe(node);
    stop.current = () => seen.disconnect();
  }, []);
  return [ref, size.w, size.h];
}
