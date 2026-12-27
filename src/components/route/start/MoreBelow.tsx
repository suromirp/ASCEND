// A soft edge at the foot of the panel while there is more to scroll to, for large letters and short screens, where a
// row can end exactly at the main button. It sticks to the bottom of the scrolling part and takes no room.

import { useEffect, useRef, useState } from 'react';

export function MoreBelow() {
  const end = useRef<HTMLSpanElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = end.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver(([entry]) => setMore(!entry.isIntersecting), { root: el.closest('.overflow-y-auto') });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <>
      <div aria-hidden="true" data-more-below={more} className="pointer-events-none sticky -bottom-2 -mt-10 h-8 shrink-0" style={{ opacity: more ? 1 : 0, background: 'linear-gradient(to top, var(--color-card), transparent)' }} />
      <span ref={end} aria-hidden="true" className="-mt-2 block h-px shrink-0" />
    </>
  );
}
