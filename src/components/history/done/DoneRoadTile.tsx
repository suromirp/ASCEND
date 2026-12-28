// "Je weg naar ...": a bar per week with what you did and what still stands, and the flag at the end.

import type { DoneRoad, RoadBar } from '../../../engine/history/done/doneRoad';
import { doneText as text } from '../../../text/doneScreen';
import { Icon } from '../../core/icons';
import { Card, Eyebrow } from '../../core/ui';

const dim = { color: 'var(--color-ink-dim)' };
const ink = { color: 'var(--color-ink)' };
const DONE = 'color-mix(in srgb, var(--color-ink-dim) 62%, var(--color-card))';
const PLANNED = 'color-mix(in srgb, var(--color-ink-dim) 24%, var(--color-card))';
const BAR_ROOM = 84;
const FLAG_WIDTH = 18;

function Diamond({ filled }: { filled: boolean }) {
  return <span aria-hidden="true" className="block h-2 w-2 shrink-0 rotate-45 border" style={{ borderColor: 'var(--color-ink-dim)', background: filled ? 'var(--color-ink-dim)' : 'transparent' }} />;
}

function Bar({ bar }: { bar: RoadBar }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col items-center justify-end">
      {bar.now && <span className="mb-1 whitespace-nowrap text-xs font-semibold leading-4" style={ink}>{text.road.now}</span>}
      {bar.test && <span className="mb-1.5"><Diamond filled={bar.test === 'done'} /></span>}
      <span className="flex w-full flex-col overflow-hidden rounded-[3px]" style={{ minHeight: 2, background: PLANNED }}>
        <span style={{ height: bar.planned * BAR_ROOM }} />
        <span style={{ height: bar.done * BAR_ROOM, background: bar.now ? 'var(--color-ink)' : DONE }} />
      </span>
    </span>
  );
}

function Bars({ bars }: { bars: NonNullable<DoneRoad['bars']> }) {
  const { list, flag, axis } = bars;
  const right = flag ? FLAG_WIDTH : 0;
  return (
    <div className="mt-3" role="img" aria-label={bars.label}>
      {flag && <p className="truncate text-right text-xs font-semibold leading-4" style={ink} aria-hidden="true">{flag.text}</p>}
      <div className="relative mt-1 flex items-end" style={{ height: BAR_ROOM + 34, gap: list.length > 24 ? 2 : 3, paddingRight: right }} aria-hidden="true">
        {list.map((b) => <Bar key={b.week} bar={b} />)}
        {flag && (
          <span className="absolute bottom-0 top-0" style={{ right: FLAG_WIDTH - 8, width: 1.5, background: 'var(--color-ink)' }}>
            <svg width="12" height="10" viewBox="0 0 12 10" className="absolute left-0 top-0"><path d="M0 0h12L9 4.5 12 9H0z" fill="var(--color-ink)" /></svg>
          </span>
        )}
      </div>
      <div className="relative mt-1.5 h-4 text-xs leading-4 tabular-nums" style={{ ...dim, marginRight: right }} aria-hidden="true">
        {axis.map((a) => <span key={a.at} className="absolute whitespace-nowrap" style={a.end ? { right: 0 } : { left: `${a.at * 100}%` }}>{a.text}</span>)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={dim} aria-hidden="true">
        <span>{bars.unit}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: DONE }} />{text.road.done}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: PLANNED }} />{text.road.planned}</span>
        {bars.hasTests && <span className="flex items-center gap-1.5"><Diamond filled={false} />{text.road.test}</span>}
      </div>
    </div>
  );
}

export function DoneRoadTile({ road }: { road: DoneRoad }) {
  const { left, count, bars } = road;
  return (
    <Card>
      <Eyebrow tone="var(--color-ink-dim)">{road.title}</Eyebrow>
      {(left || count) && (
        <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3" style={dim}>
          {left && <p className="text-sm"><span className="text-xl font-semibold tabular-nums" style={ink}>{left.value}</span> {left.unit}</p>}
          {count && <p className="text-sm"><span className="font-semibold tabular-nums" style={ink}>{count.value}</span> {count.unit}</p>}
        </div>
      )}
      {!left && count && (
        <div className="mt-3 flex flex-wrap gap-2" aria-hidden="true">
          {Array.from({ length: count.total }, (_, i) => (
            <span key={i} className="flex h-6 w-6 items-center justify-center rounded-full" style={{ background: i < count.done ? 'var(--color-ink)' : PLANNED, color: 'var(--color-card)' }}>
              {i < count.done && <Icon name="vinkje" size={14} strokeWidth={2.6} />}
            </span>
          ))}
        </div>
      )}
      {bars && <Bars bars={bars} />}
      {road.notes.map((n) => <p key={n} className="mt-2 text-sm leading-snug" style={dim}>{n}</p>)}
    </Card>
  );
}
