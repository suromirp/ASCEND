// The wind along the route of this training: a small picture of the route with the pieces into the wind drawn thick,
// and the kilometres beside it. Nothing when the wind is weak, unknown, or the training has no route.

import { WIND_SKETCH } from '../../engine/weather/routeWindParts';
import type { RouteWindView } from '../../engine/weather/routeWindParts';
import { windWord } from '../../engine/route/routeWind';
import { Card } from '../core/ui';
import { weatherPageText } from '../../text/weatherPage';


export function WindOnRoute({ view }: { view: RouteWindView }) {
  const T = weatherPageText.routeWind;
  const { width, height } = WIND_SKETCH;
  const dim = { color: 'var(--color-ink-dim)' };
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[15px] font-semibold" style={{ color: 'var(--color-ink)' }}>{T.title}</p>
        <p className="shrink-0 text-[13px] tabular-nums" style={dim}>{T.from(windWord(view.fromDeg), view.kmh)}</p>
      </div>
      <div className="flex items-center gap-4">
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden className="shrink-0 rounded-xl" style={{ background: 'var(--color-surface)' }}>
          <path d={view.sketch.line} fill="none" stroke="var(--color-picture)" strokeWidth={3} strokeDasharray="1 6" strokeLinecap="round" strokeLinejoin="round" />
          {view.sketch.against.map((d) => <path key={d} d={d} fill="none" stroke="var(--color-ink)" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />)}
          <circle cx={view.sketch.start.x} cy={view.sketch.start.y} r={5} fill="var(--color-card)" stroke="var(--color-ink)" strokeWidth={2} />
          {/* The arrow flies with the wind: it points where the wind goes. */}
          <g transform={`translate(${width - 18} 18) rotate(${view.fromDeg + 180})`} stroke="var(--color-ink-dim)" strokeWidth={1.8} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M0 8V-8M-4.5 -3.5 0 -8l4.5 4.5" />
          </g>
        </svg>
        <ul className="flex min-w-0 flex-col gap-3">
          {view.parts.map((part) => (
            <li key={`${part.kind}-${part.fromKm}`} className="flex items-center gap-2.5">
              {part.kind === 'against'
                ? <span aria-hidden className="block h-1 w-[18px] shrink-0 rounded-full" style={{ background: 'var(--color-ink)' }} />
                : <span aria-hidden className="block w-[18px] shrink-0 border-t-[3px] border-dotted" style={{ borderColor: 'var(--color-picture)' }} />}
              <span className="min-w-0 text-[15px] leading-tight" style={{ color: 'var(--color-ink)' }}>
                {part.kind === 'against' ? T.against : T.with}
                <span className="block text-[13px] tabular-nums" style={dim}>{part.fromKm === part.toKm ? T.km(part.fromKm) : T.kms(part.fromKm, part.toKm)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
