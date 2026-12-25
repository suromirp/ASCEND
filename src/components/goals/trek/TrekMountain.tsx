import { useId } from 'react';
import type { TrekMountainView } from '../../../engine/goals/trekGoalView';

// Your road from now to the day you leave, as a path up one mountain: orange while you run, yellow once you hike, dots
// for the last part up to the trek itself. The path is a drawing; the numbers stand on it and the exact line is in the
// chart below. It has its own colours for the dark mountain, so it stands outside `.on-light`.

const W = 412;
const H = 350;
const SUMMIT = [255, 44] as const;
const NOW = [37, 283] as const;
const FIRST = [198, 206] as const;
const TOP = [255, 128] as const;

const RUN = `M${NOW.join(' ')}Q144 285 247 265Q288 248 165 243Q66 233 99 224Q140 209 ${FIRST.join(' ')}`;
const HIKE = `M${FIRST.join(' ')}Q272 199 227 179Q173 162 227 152Q272 142 ${TOP.join(' ')}`;
const LAST = `M${TOP.join(' ')}Q235 93 ${SUMMIT.join(' ')}`;

const mix = (color: string, part: number, other: string) => `color-mix(in srgb, var(--color-${color}) ${part}%, var(--color-${other}))`;

interface TagProps { title: string; sub?: string; warn?: boolean; light?: boolean }

function Tag({ title, sub, warn = false, light = false }: TagProps) {
  return (
    <div
      className="shrink-0 whitespace-nowrap rounded-[10px] px-2 py-1 tabular-nums"
      style={{ background: light ? 'var(--color-light-card)' : 'var(--color-bg)', color: light ? 'var(--color-on-light)' : 'var(--color-ink)', boxShadow: warn ? 'inset 3px 0 0 var(--color-warning)' : undefined }}
    >
      <p className="text-sm font-semibold leading-tight">{title}</p>
      {sub && <p className="text-xs" style={{ color: warn ? 'var(--color-warning)' : light ? 'var(--color-on-light-dim)' : 'var(--color-ink-dim)' }}>{sub}</p>}
    </div>
  );
}

// A tag beside its point. With large letters it moves to the left before it would run off the screen.
const TagAt = ({ x, y, ...tag }: TagProps & { x: number; y: number }) => (
  <div className="absolute inset-x-1 flex" style={{ top: `${(y / H) * 100}%` }}>
    <span className="min-w-0" style={{ flex: `0 1 ${(x / W) * 100}%` }} />
    <Tag {...tag} />
  </div>
);

const Dot = ({ at, color }: { at: readonly [number, number]; color: string }) => <circle cx={at[0]} cy={at[1]} r={5.5} fill={`var(--color-${color})`} stroke="var(--color-bg)" strokeWidth={2} />;

export function TrekMountain({ view, stale }: { view: TrekMountainView; stale: boolean }) {
  const id = useId();
  const { summit, now, first, top, runs, drawn } = view;
  const run = runs ? 'var(--color-sport-run)' : 'var(--color-sport-mountain)';
  return (
    <div role="img" aria-label={view.label} className="relative w-full overflow-hidden" style={{ aspectRatio: `${W} / ${H}`, minHeight: '18.5rem', background: 'var(--color-sky-bottom)' }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--color-bg)', stopOpacity: 0 }} />
            <stop offset="1" style={{ stopColor: 'var(--color-bg)' }} />
          </linearGradient>
        </defs>
        <path d="M0 350V196L52 118L96 176L150 92L206 170L262 120L318 178L366 104L412 160V350Z" fill={mix('mountain-back', 38, 'sky-bottom')} />
        <path d="M0 350V262L58 192L112 244L168 172L238 240L300 196L356 236L412 188V350Z" fill={mix('mountain-back', 85, 'sky-bottom')} />
        <path d={`M-60 350L124 207L157 224L${SUMMIT.join(' ')}L354 201L383 184L502 350Z`} fill="var(--color-mountain-front)" />
        <path d={`M-60 350L124 207L157 224L${SUMMIT.join(' ')}L263 112L229 160L259 224L225 350Z`} fill={mix('mountain-front', 70, 'mountain-back')} />
        <path d={`M${SUMMIT.join(' ')}L218 103L237 89L249 114L265 86L285 103Z`} fill="var(--color-snow)" />
        <path d="M0 258H412V350H0Z" fill={`url(#${id})`} />
        <g strokeWidth={3} strokeLinecap="round" className="transition-opacity duration-150" opacity={stale ? 0.6 : 1}>
          {drawn ? (
            <>
              <path d={RUN} stroke={run} />
              <path d={HIKE} stroke={first || !runs ? 'var(--color-sport-mountain)' : run} />
              <path d={LAST} stroke="var(--color-sport-mountain)" strokeDasharray="1 7" />
              {now && <Dot at={NOW} color="ink" />}
              {first && <Dot at={FIRST} color="sport-mountain" />}
              {top && <Dot at={TOP} color={first || !runs ? 'sport-mountain' : 'sport-run'} />}
            </>
          ) : <path d={`${RUN}${HIKE}${LAST}`} stroke="var(--color-light-card)" strokeDasharray="1 7" />}
        </g>
        <path d={`M${SUMMIT[0]} ${SUMMIT[1] + 1}V14`} stroke="var(--color-on-light)" strokeWidth={2.5} strokeLinecap="round" />
        <path d={`M${SUMMIT[0] + 1} 14L${SUMMIT[0] + 21} 21L${SUMMIT[0] + 1} 28Z`} fill="var(--color-sport-mountain)" stroke="var(--color-sport-mountain-on-light)" />
      </svg>
      <div className={`transition-opacity duration-150 ${stale ? 'opacity-60' : ''}`}>
        {now && <div className="absolute bottom-1.5 left-3 flex"><Tag {...now} /></div>}
        {first && <TagAt x={FIRST[0] + 12} y={FIRST[1] - 12} {...first} />}
        {top && <TagAt x={TOP[0] + 10} y={TOP[1] - 6} {...top} />}
      </div>
      {summit && <TagAt x={SUMMIT[0] + 22} y={6} {...summit} light />}
    </div>
  );
}
