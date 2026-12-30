// Two small pictures that say what is kept: streets around a place, and a route by itself. Made up.

import { offlineText as text } from '../../text/offline';

const box = { width: 72, height: 72, viewBox: '0 0 72 72', className: 'shrink-0 rounded-xl', style: { background: 'var(--color-charcoal)' }, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function MapPicture() {
  return (
    <svg {...box} role="img" aria-label={text.pictureMap}>
      <path d="M0 0h30l-6 22L0 28z" fill="var(--color-nav-night-green)" />
      <path d="M46 72c2-12 12-16 26-16v16z" fill="var(--color-nav-night-water)" />
      <path d="M0 40 24 34 72 44M34 0l-6 34 8 38M50 0l4 40-8 32M0 58l33-4" stroke="var(--color-nav-night-road)" strokeWidth="2.5" />
      <path d="M24 34 0 40M24 34l30 6 18 4" stroke="var(--color-nav-night-main)" strokeWidth="4" />
      <circle cx="36" cy="37" r="6" fill="var(--color-ink)" stroke="var(--color-nav-me)" strokeWidth="4" />
    </svg>
  );
}

export function RoutePicture() {
  return (
    <svg {...box} role="img" aria-label={text.pictureRoute}>
      <path d="M0 22l22 6 24-10 26 4M22 28l-4 44M46 18l4 24 22 8M0 56l50-14" stroke="var(--color-nav-night-road)" strokeWidth="1.5" opacity=".5" />
      <path d="M30 58c-8 0-13-4-12-11 1-5-3-7-1-13 2-7 9-5 13-10 4-6 12-10 18-5 5 4 3 9 6 14 4 7-1 11-7 12-7 1-6 13-17 13z" stroke="var(--color-status)" strokeWidth="4" />
      <circle cx="30" cy="58" r="5.5" fill="var(--color-ink)" stroke="var(--color-nav-me)" strokeWidth="3" />
    </svg>
  );
}
