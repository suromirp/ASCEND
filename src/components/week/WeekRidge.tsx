import { useId } from 'react';
import type { DayLoad } from '../../engine/week/weekProfile';
import { ridgeSentence } from '../../engine/week/weekProfile';
import { SPLIT_NOTE } from '../../engine/goals/standing';
import { goalsText } from '../../text/goals';
import { weekdayLongNL } from '../../utils/dates';
import { Card, Eyebrow } from '../core/ui';

// "Belasting per dag" as a mountain ridge. The height is minutes times effort, the same measure as on Stand. The ridge
// of last week lies behind it, so you see without a number whether this week is heavier or lighter. The letters of the
// days stand in HTML below the drawing, so they never get smaller than 12 px when the drawing narrows.

const W = 326;
const H = 96;
const TOP = 20;
const BASE = 88;

export function WeekRidge({ days, previous, next, today }: { days: DayLoad[]; previous: DayLoad[]; next?: DayLoad; today: string }) {
  const gradientId = useId();
  const max = Math.max(1, ...days.map((d) => d.load), ...previous.map((d) => d.load));
  const x = (i: number) => ((i + 0.5) / 7) * W;
  const y = (load: number) => BASE - (load / max) * (BASE - TOP);
  const pts = days.map((d, i) => ({ x: x(i), y: y(d.load), d }));
  const prev = previous.map((d, i) => ({ x: x(i), y: y(d.load) }));
  const line = (p: { x: number; y: number }[]) => p.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' ');
  const area = (p: { x: number; y: number }[]) => `M${p[0].x.toFixed(1)} ${BASE} ${p.map((q) => `L${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' ')} L${p[p.length - 1].x.toFixed(1)} ${BASE} Z`;
  // A solid line up to and including today, dashed after that.
  const lastSolid = pts.reduce((last, p, i) => (p.d.date <= today ? i : last), -1);
  const solid = lastSolid >= 1 ? pts.slice(0, lastSolid + 1) : [];
  const dashed = pts.slice(Math.max(0, lastSolid));
  const hasPrevious = previous.some((d) => d.load > 0);
  const hasLegDay = days.some((d) => d.legTemplate && d.load > 0);

  const body = (
    <>
      <div className="flex flex-col gap-1">
        <Eyebrow>Belasting per dag</Eyebrow>
        <p className="flex items-center gap-4 whitespace-nowrap text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          {hasLegDay && (
            <span className="flex items-center gap-1.5">
              <svg viewBox="0 0 12 12" width="10" height="10" fill="var(--color-ink-dim)" aria-hidden="true"><path d="M6 1.5l5 9H1z" /></svg>
              zware beendag
            </span>
          )}
          {hasPrevious && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3 border-t" style={{ borderColor: 'var(--color-ink-dim)' }} aria-hidden="true" />
              vorige week
            </span>
          )}
        </p>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Belasting per dag, van maandag tot en met zondag">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--color-progress)" stopOpacity=".22" />
            <stop offset="1" stopColor="var(--color-progress)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`M0 ${(TOP + BASE) / 2}H${W}`} stroke="var(--color-card-border)" strokeDasharray="2 4" />
        {hasPrevious && (
          <>
            <path d={area(prev)} fill="var(--color-ink-dim)" fillOpacity=".07" />
            <path d={line(prev)} stroke="var(--color-ink-dim)" strokeOpacity=".5" strokeWidth="1.2" fill="none" strokeLinejoin="round" />
          </>
        )}
        <path d={area(pts)} fill={`url(#${gradientId})`} />
        {solid.length > 1 && <path d={line(solid)} stroke="var(--color-progress)" strokeWidth="2" fill="none" strokeLinejoin="round" strokeLinecap="round" />}
        {dashed.length > 1 && <path d={line(dashed)} stroke="var(--color-progress)" strokeWidth="2" strokeDasharray="4 4" fill="none" strokeLinejoin="round" strokeLinecap="round" />}
        <path d={`M0 ${BASE}H${W}`} stroke="var(--color-card-border)" />
        {pts.map(({ x: px, y: py, d }) => {
          const isToday = d.date === today;
          const done = d.date <= today;
          return (
            <g key={d.date}>
              {d.legTemplate && d.load > 0 && <path d={`M${px - 5.5} ${py - 5} L${px} ${py - 13.5} L${px + 5.5} ${py - 5}Z`} fill="var(--color-ink-dim)" stroke="var(--color-card)" strokeWidth="1" />}
              {isToday && <circle cx={px} cy={py} r="8" fill="var(--color-status)" fillOpacity=".22" />}
              {isToday ? (
                <circle cx={px} cy={py} r="4.2" fill="var(--color-status)" />
              ) : d.load === 0 ? (
                <circle cx={px} cy={py} r="2.6" fill="var(--color-bg)" stroke="var(--color-ink-dim)" strokeWidth="1.4" />
              ) : done ? (
                <circle cx={px} cy={py} r="3.2" fill="var(--color-progress)" stroke="var(--color-progress)" strokeWidth="1.4" />
              ) : (
                <circle cx={px} cy={py} r="3.2" fill="var(--color-card)" stroke="var(--color-progress)" strokeWidth="1.4" />
              )}
            </g>
          );
        })}
      </svg>

      <div className="grid grid-cols-7 text-center text-xs tabular-nums" aria-hidden="true">
        {days.map((d) => (
          <span key={d.date} className={d.date === today ? 'font-bold' : 'font-medium'} style={{ color: d.date === today ? 'var(--color-status)' : 'var(--color-ink-dim)' }}>
            {weekdayLongNL(d.date).charAt(0).toUpperCase()}
          </span>
        ))}
      </div>

      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{ridgeSentence(days, today, { before: previous.at(-1), after: next })}</p>
      <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Hoogte: minuten maal zwaarte.{days.some((d) => d.split) ? ` ${SPLIT_NOTE}` : ''}{days.some((d) => d.usual) ? ` ${goalsText.load.ridgeNote}` : ''}</p>
    </>
  );
  return <Card className="flex flex-col gap-2">{body}</Card>;
}
