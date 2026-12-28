import type { RowPicture, PictureColor, AnswerPicture } from '../../../engine/goals/standing/answerTypes';
import { standingText } from '../../../text/standing';
import { Icon } from '../../core/icons';
import { LineChart } from '../../core/stage/LineChart';

// The pictures of "Je stand": one large one below the answer, and a small one in a row. The words beside them say the
// same, so all of them are hidden from a screen reader.

const INK = { color: 'var(--color-ink)' };
const DIM = { color: 'var(--color-ink-dim)' };
const TRACK = 'var(--color-track)';
// On the dark card the track itself hardly shows, and here it carries your goal.
const SCALE = 'color-mix(in srgb, var(--color-ink-dim) 30%, transparent)';
const COLOR: Record<PictureColor, string> = {
  run: 'var(--color-chart-run)', strength: 'var(--color-chart-strength)', mountain: 'var(--color-sport-mountain)', progress: 'var(--color-progress)', warning: 'var(--color-warning)',
};

// What is there but small stays visible.
const least = (share: number) => (share > 0 ? Math.max(share, 0.08) : 0.06);

export function SmallPicture({ picture }: { picture: RowPicture }) {
  switch (picture.kind) {
    case 'bars': return (
      <span className="flex h-8 w-20 items-end justify-end gap-1" aria-hidden="true">
        {picture.shares.map((s, i) => <span key={i} className="w-3 rounded-sm" style={{ height: `${least(s) * 100}%`, background: s > 0 ? COLOR[picture.color] : TRACK, opacity: s === 0 || i === picture.shares.length - 1 ? 1 : 0.5 }} />)}
      </span>
    );
    case 'part': return (
      <span className="relative block h-2.5 w-20 overflow-hidden rounded-full" style={{ background: TRACK }} aria-hidden="true">
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${picture.share * 100}%`, background: COLOR[picture.color] }} />
      </span>
    );
    case 'split': return (
      <span className="flex h-2.5 w-20 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
        <span style={{ width: `${picture.share * 100}%`, background: COLOR.run }} />
        <span className="flex-1" style={{ background: COLOR.strength }} />
      </span>
    );
    case 'legs': return (
      <span className="flex w-20 gap-1" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => <span key={i} className="h-3 flex-1 rounded-sm" style={{ background: i >= picture.level ? TRACK : picture.warn ? COLOR.warning : 'var(--color-status)' }} />)}
      </span>
    );
  }
}

/** The time you can expect as a range, with your own goal as a mark in it or beside it. */
function TimeBand({ p }: { p: Extract<AnswerPicture, { kind: 'time' }> }) {
  return (
    <div className="mt-4" aria-hidden="true">
      <span className="relative block h-5 text-sm font-semibold tabular-nums" style={INK}><span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${p.mark}%` }}>{p.goal}</span></span>
      <span className="relative mt-1.5 block h-3 rounded-full" style={{ background: SCALE }}>
        <span className="absolute inset-y-0 rounded-full" style={{ left: `${p.from}%`, width: `${p.width}%`, background: COLOR.run }} />
        <span className="absolute -top-1 h-5 w-1 -translate-x-1/2 rounded-full" style={{ left: `${p.mark}%`, background: p.out ? COLOR.warning : 'var(--color-ink)' }} />
      </span>
      {/* Two labels that would meet stand to the left and the right of the range. */}
      <span className="relative mt-1.5 block h-5 text-sm tabular-nums" style={DIM}>
        <span className={`absolute whitespace-nowrap ${p.width < 26 ? '-translate-x-full pr-1' : '-translate-x-1/2'}`} style={{ left: `${p.width < 26 ? p.from + p.width / 2 : p.from}%` }}>{p.lo}</span>
        <span className={`absolute whitespace-nowrap ${p.width < 26 ? 'pl-1' : '-translate-x-1/2'}`} style={{ left: `${p.width < 26 ? p.from + p.width / 2 : p.from + p.width}%` }}>{p.hi}</span>
      </span>
    </div>
  );
}

function Lifts({ p }: { p: Extract<AnswerPicture, { kind: 'lifts' }> }) {
  return (
    <div className="mt-3 flex flex-col gap-3">
      {p.lifts.map((l) => (
        <div key={l.name}>
          <span className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate font-medium" style={INK}>{l.name}</span><span className="shrink-0 font-semibold tabular-nums" style={INK}>{l.now}</span></span>
          <span className="relative mt-1 block h-2.5 rounded-full" style={{ background: TRACK }} aria-hidden="true">
            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${l.share * 100}%`, background: COLOR.strength }} />
            {l.was !== undefined && <span className="absolute -inset-y-1 w-0.5 rounded-full" style={{ left: `${l.was * 100}%`, background: 'var(--color-ink)' }} />}
          </span>
        </div>
      ))}
      {p.note && <span className="text-xs" style={DIM}>{p.note}</span>}
    </div>
  );
}

/** Minutes per week, this week last; the line is what your week asks. */
function WeekColumns({ p }: { p: Extract<AnswerPicture, { kind: 'weeks' }> }) {
  const top = Math.max(...p.minutes, p.asks, 1) * 1.2;
  // The number beside the line stands where no bar runs through it; the head of the card says it too.
  const side = [p.minutes[0], p.minutes[p.minutes.length - 1]].findIndex((m) => m <= p.asks);
  return (
    <div className="mt-3" role="img" aria-label={p.label}>
      <div className="relative flex h-28 items-end gap-2">
        {p.minutes.map((m, i) => <span key={i} className="flex-1 rounded-md" style={{ height: `${Math.max((m / top) * 100, 2)}%`, background: m > 0 ? COLOR.progress : TRACK, opacity: i === p.minutes.length - 1 ? 1 : 0.5 }} />)}
        <span className="absolute inset-x-0 border-t-2 border-dashed" style={{ bottom: `${(p.asks / top) * 100}%`, borderColor: 'var(--color-ink-dim)' }}>{side >= 0 && <span className={`absolute bottom-0.5 text-xs tabular-nums ${side ? 'right-0' : 'left-0'}`} style={DIM}>{standingText.minutes(p.asks)}</span>}</span>
      </div>
      <div className="mt-1.5 flex gap-2">{p.minutes.map((m, i) => <span key={i} className="flex-1 whitespace-nowrap text-center text-xs tabular-nums" style={i === p.minutes.length - 1 ? INK : DIM}>{i === p.minutes.length - 1 ? standingText.week.now(m) : m}</span>)}</div>
    </div>
  );
}

function Days({ p }: { p: Extract<AnswerPicture, { kind: 'days' }> }) {
  return (
    <div className="mt-3 flex justify-between" aria-hidden="true">
      {standingText.week.days.map((d, i) => (
        <span key={d} className="flex flex-col items-center gap-1.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full" style={p.done[i] ? { background: COLOR.progress, color: 'var(--color-card)' } : { boxShadow: 'inset 0 0 0 2px var(--color-card-border)' }}>{p.done[i] && <Icon name="vinkje" size={16} />}</span>
          <span className="text-xs" style={i === p.today ? INK : DIM}>{d}</span>
        </span>
      ))}
    </div>
  );
}

export function LargePicture({ picture: p }: { picture: AnswerPicture }) {
  switch (p.kind) {
    case 'line': return (
      <div className="mt-2"><LineChart
        label={[p.label, p.now?.label].filter(Boolean).join('. ')} sport={p.sport} values={p.values} planned={p.planned} startLabel={p.startLabel} endLabel={p.endLabel}
        axis={p.axis} goal={p.goal} peak={p.now} marks={p.now ? [p.now.index] : []}
      /></div>
    );
    case 'time': return <TimeBand p={p} />;
    case 'lifts': return <Lifts p={p} />;
    case 'weeks': return <WeekColumns p={p} />;
    case 'days': return <Days p={p} />;
  }
}
