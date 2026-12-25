import { Link } from 'react-router-dom';

// On the light sky, so in the dark ink for light surfaces and at the same height as the gear.
export function AppMark() {
  return (
    <Link
      to="/"
      aria-label="ASCEND, naar Vandaag"
      className="flex h-11 items-center gap-2"
      style={{ color: 'var(--color-on-light)' }}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M3.92 16.99 L8.09 8.65 L9.49 10.04 L12 5.01 L14.51 10.04 L15.91 8.65 L20.08 16.99" />
      </svg>
      <span className="text-xs font-semibold leading-4 tracking-[0.16em]">ASCEND</span>
    </Link>
  );
}
