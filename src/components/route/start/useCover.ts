// How high something over the map is (the panel, the rows above it), so the map keeps its route, its buttons and
// its labels in the part that shows.

import { useEffect, useState } from 'react';

// `box` is a ref you give to the panel. The panel can come later than the screen (indoors first, or still searching)
// and can go and come back, so the element is state and each new one is measured again.
export function useCover() {
  const [el, box] = useState<HTMLDivElement | null>(null);
  const [cover, setCover] = useState(0);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => setCover(el.offsetHeight));
    watch.observe(el);
    return () => watch.disconnect();
  }, [el]);
  return { box, cover };
}
