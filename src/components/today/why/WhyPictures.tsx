import type { CSSProperties } from 'react';
import type { WhyPicture, WhyTone } from '../../../engine/today/why/whyTraining';
import { coreText } from '../../../text/core';
import { whyText as text } from '../../../text/why';
import { formatDayMonthNL, todayISO } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';

// Built from boxes and not as one drawing that scales, so no letter gets smaller than 12 px on a narrow phone. Mint is
// always the training of this screen.

// The quiet blue has an edge, because the blue alone is too close to the card.
const QUIET = { background: 'var(--color-picture)', boxShadow: 'inset 0 0 0 1px var(--color-control-border)' };
const TONE: Record<WhyTone, CSSProperties> = {
  run: QUIET, easy: QUIET, hard: { background: 'var(--color-ink)' }, hike: { background: 'var(--color-sage)' },
  strength: { boxShadow: 'inset 0 0 0 2px var(--color-ink-dim)' }, other: { boxShadow: 'inset 0 0 0 1px var(--color-control-border)' },
};
const AHEAD = { boxShadow: 'inset 0 0 0 1.5px var(--color-control-border)' };
const NOW = 'var(--color-action)';
const number = (value: number) => formatNumberNL(value, 1);

type Of<K extends WhyPicture['kind']> = Extract<WhyPicture, { kind: K }>;

const ROOM = 140;
const VALUE_INSIDE = 30;

function Growth({ bars, limit, unit }: Of<'growth'>) {
  const top = Math.max(limit ?? 0, ...bars.map((b) => b.value));
  const px = (value: number) => Math.max(4, Math.round((value / top) * ROOM));
  const label = `${bars.map((b) => number(b.value)).join(', ')} ${unit}${limit ? `. ${text.picture.limit(limit)}` : ''}`;
  return (
    <div role="img" aria-label={label}>
      <div className="relative flex items-end justify-end gap-2.5" style={{ height: ROOM + 28 }}>
        {limit === undefined && <span className="absolute left-0 top-0 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{unit}</span>}
        {limit !== undefined && (
          <div className="absolute inset-x-0" style={{ bottom: px(limit) }}>
            <span className="absolute bottom-1 left-0 whitespace-nowrap text-xs" style={{ color: 'var(--color-warning)' }}>{text.picture.limit(limit)}</span>
            <span className="block border-t-2 border-dashed" style={{ borderColor: 'var(--color-warning)' }} />
          </div>
        )}
        {bars.map((b, i) => {
          const height = px(b.value);
          const inside = height >= VALUE_INSIDE;
          return (
            <div key={i} className="relative min-w-0 max-w-12 flex-1 rounded-md" style={{ height, ...(b.now ? { background: NOW } : b.ahead ? AHEAD : QUIET) }}>
              <span className={`absolute inset-x-0 text-center font-semibold tabular-nums ${number(b.value).length > 4 ? 'text-sm' : 'text-base'}`} style={{ ...(inside ? { top: 4 } : { bottom: height + 2 }), color: b.now && inside ? 'var(--color-on-action)' : 'var(--color-ink)' }}>{number(b.value)}</span>
            </div>
          );
        })}
      </div>
      <div className="relative mt-1.5 flex justify-end gap-2.5 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
        {bars.map((b, i) => <span key={i} className="min-w-0 max-w-12 flex-1 whitespace-nowrap text-center" style={b.now ? { color: 'var(--color-ink)' } : undefined}>{b.now && b.date === todayISO() ? text.picture.now : formatDayMonthNL(b.date)}</span>)}
      </div>
      {bars.some((b) => b.ahead) && (
        <p className="mt-1.5 flex items-center justify-end gap-1.5 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          <span className="h-3 w-3 rounded-sm" style={AHEAD} />{text.picture.planned}
        </p>
      )}
    </div>
  );
}

function Split({ parts }: Of<'split'>) {
  return (
    <div role="img" aria-label={parts.map((p) => [text.picture.tone[p.tone], coreText.minutes(p.minutes)].join(' ')).join(', ')} className="flex gap-1">
      {parts.map((p) => (
        <div key={p.tone} className="min-w-16" style={{ flexGrow: p.minutes, flexBasis: 0 }}>
          <span className="block h-16 rounded-md" style={TONE[p.tone]} />
          <span className="mt-2 block text-base font-semibold tabular-nums">{coreText.minutes(p.minutes)}</span>
          <span className="block text-xs" style={{ color: 'var(--color-ink-dim)' }}>{text.picture.tone[p.tone]}</span>
        </div>
      ))}
    </div>
  );
}

const HARD = 3;

/** How a run goes over its time: the higher, the harder. */
export function Pieces({ pieces, height = 112, label }: { pieces: readonly { seconds: number; intensity: number }[]; height?: number; label?: string }) {
  return (
    <div {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} className="flex items-end gap-0.5" style={{ height }}>
      {pieces.map((p, i) => (
        <span key={i} className="min-w-0.5 rounded-sm" style={{ flexGrow: p.seconds, flexBasis: 0, height: `${Math.min(4, Math.max(1, p.intensity)) * 25}%`, ...(p.intensity >= HARD ? TONE.hard : TONE.easy) }} />
      ))}
    </div>
  );
}

const DAY_ROOM = 92;

function Week({ days, today, heavyDay }: Of<'week'>) {
  const most = Math.max(60, ...days.map((d) => d.reduce((n, b) => n + b.minutes, 0)));
  const tones = [...new Set(days.flat().filter((b) => !b.now).map((b) => b.tone))];
  return (
    <div>
      <div role="img" aria-label={text.picture.week} className="grid grid-cols-7 gap-1.5">
        {days.map((blocks, i) => (
          <div key={i} className="flex flex-col justify-end gap-0.5" style={{ height: DAY_ROOM }}>
            {blocks.map((b, n) => <span key={n} className="block rounded-md" style={{ height: Math.max(8, (b.minutes / most) * (DAY_ROOM - 6)), ...(b.now ? { background: NOW } : TONE[b.tone]) }} />)}
            {blocks.length === 0 && <span className="block h-1 rounded-full" style={{ background: 'var(--color-track)' }} />}
          </div>
        ))}
        {days.map((_, i) => <span key={i} className={`text-center text-xs ${i === today ? 'font-semibold' : ''}`} style={{ color: i === today ? 'var(--color-ink)' : 'var(--color-ink-dim)' }}>{coreText.weekdaysShort[i]}</span>)}
      </div>
      {heavyDay !== undefined && (
        <div className="mt-1.5 grid grid-cols-7 gap-1.5 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
          <span className="flex items-center" style={{ gridColumn: `${heavyDay + 1} / ${today + 2}` }}>
            <span className="h-2 w-2 rounded-full" style={{ background: 'var(--color-ink-dim)' }} />
            <span className="h-0.5 flex-1" style={{ background: 'var(--color-ink-dim)' }} />
            <span className="h-2 w-2 rounded-full" style={{ background: 'var(--color-ink-dim)' }} />
          </span>
          <span className="col-span-7 row-start-2" style={{ textAlign: heavyDay > 3 ? 'right' : 'left', ...(heavyDay <= 3 ? { gridColumn: `${heavyDay + 1} / 8` } : {}) }}>{text.picture.legs}</span>
        </div>
      )}
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs" style={{ color: 'var(--color-ink-dim)' }}>
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: NOW }} />{text.picture.training}</li>
        {tones.map((tone) => (
          <li key={tone} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={TONE[tone]} />{text.picture.tone[tone]}</li>
        ))}
      </ul>
    </div>
  );
}

export function WhyPictureView({ picture }: { picture: WhyPicture }) {
  if (picture.kind === 'growth') return <Growth {...picture} />;
  if (picture.kind === 'split') return <Split {...picture} />;
  if (picture.kind === 'pieces') {
    const hard = Math.round(picture.pieces.filter((p) => p.intensity >= HARD).reduce((n, p) => n + p.seconds, 0) / 60);
    return <Pieces pieces={picture.pieces} label={[text.picture.tone.hard, coreText.minutes(hard)].join(' ')} />;
  }
  return <Week {...picture} />;
}
