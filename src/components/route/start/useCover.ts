// How high the panel over the map is, so the map keeps its route and its buttons in the part that shows.

import { useEffect, useRef, useState } from 'react';

export function useCover() {
  const box = useRef<HTMLDivElement>(null);
  const [cover, setCover] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => setCover(el.offsetHeight));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return { box, cover };
}
