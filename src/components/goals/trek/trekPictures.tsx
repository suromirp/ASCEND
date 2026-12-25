import type { ReactNode } from 'react';
import type { TrekDayKind } from '../../../data/trekDays';
import type { TrekShelter } from '../../../models/goals';

// The drawings on the cards of the trek screen. A chosen card is drawn in the yellow of mountain days.

const line = (on: boolean) => (on ? 'var(--color-sport-mountain)' : 'var(--color-ink-dim)');
const fill = (on: boolean) => `color-mix(in srgb, ${line(on)} 28%, transparent)`;

const TOP: Record<TrekDayKind, number> = { easy: 14, normal: 24, hard: 36 };

/** The same day, higher when it asks more. */
export function DayPicture({ kind, on }: { kind: TrekDayKind; on: boolean }) {
  const h = TOP[kind];
  const ridge = `M4 38L34 ${38 - h * 0.62}L48 ${38 - h * 0.42}L64 ${38 - h}L92 38`;
  return (
    <svg viewBox="0 0 96 40" className="mx-auto block w-full max-w-24">
      <path d={`${ridge}Z`} fill={fill(on)} />
      <path d={ridge} fill="none" stroke={line(on)} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Tent({ x, size, on }: { x: number; size: number; on: boolean }) {
  return (
    <g transform={`translate(${x} 36) scale(${size})`}>
      <path d="M-14 0L0-20L14 0H4L0-9L-4 0Z" fill={line(on)} />
      <path d="M0-20L14 0H4L0-9Z" fill="var(--color-bg)" fillOpacity={0.3} />
    </g>
  );
}

function Hut({ x, size, on }: { x: number; size: number; on: boolean }) {
  return (
    <g transform={`translate(${x} 36) scale(${size})`}>
      <path d="M-11 0V-10H11V0H3.5V-7H-3.5V0Z" fill={line(on)} />
      <path d="M-15-9.5L0-20.5L15-9.5Z" fill={line(on)} />
      <path d="M0-20.5L15-9.5H0Z" fill="var(--color-bg)" fillOpacity={0.3} />
    </g>
  );
}

const SLEEP: Record<TrekShelter, (on: boolean) => ReactNode> = {
  tent: (on) => <Tent x={48} size={1.5} on={on} />,
  hut: (on) => <Hut x={48} size={1.5} on={on} />,
  both: (on) => <><Hut x={29} size={1.15} on={on} /><Tent x={67} size={1.15} on={on} /></>,
};

export function SleepPicture({ shelter, on }: { shelter: TrekShelter; on: boolean }) {
  return (
    <svg viewBox="0 0 96 40" className="mx-auto block w-full max-w-24">
      <path d="M8 37.5H88" stroke="var(--color-control-border)" strokeWidth={1.5} strokeLinecap="round" />
      {SLEEP[shelter](on)}
    </svg>
  );
}

const DOCK = {
  days: <path d="M1 24L9 8L15 18L22 4L33 24Z" fill="currentColor" />,
  route: <path d="M2 22L11 11L16 15L23 5L32 22" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />,
  sleep: <path d="M3 24L17 3L31 24H21L17 14L13 24Z" fill="currentColor" />,
  pack: <path d="M12 6a5 4 0 0 1 10 0h-2.4a2.6 2 0 0 0-5.2 0ZM13 6H21a5 5 0 0 1 5 5V20a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V11a5 5 0 0 1 5-5ZM12 14V19H22V14Z" fill="currentColor" fillRule="evenodd" />,
  when: <path d="M7 6H27V23H7ZM7 11H27M12 3V8M22 3V8" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />,
};

/** The small drawing on a button of the dock (TrekDock.tsx). */
export const DockPicture = ({ of }: { of: keyof typeof DOCK }) => <svg viewBox="0 0 34 26" width={34} height={26} fill="none">{DOCK[of]}</svg>;
