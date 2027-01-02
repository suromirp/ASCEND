// The same days twice: what stands there now, and what stands there after Akkoord. Shared by "Niet fit" and the
// proposal for your week.

import type { MoveDay } from '../../engine/today/notFit';
import { weekdayShortNL } from '../../utils/dates';
import { notFitText } from '../../text/notFit';

export function MoveDays({ days }: { days: MoveDay[] }) {
  const cols = { gridTemplateColumns: `3rem repeat(${days.length}, minmax(0, 1fr))` };
  const cell = (names: string[], key: string, lands: boolean, flat: boolean) => (
    <div
      key={key}
      className="flex min-h-[52px] flex-col justify-center rounded-xl border px-2 py-1.5 text-[13px] leading-tight"
      style={{ borderColor: lands ? 'var(--color-ink)' : 'transparent', background: flat ? 'transparent' : 'var(--color-charcoal)', color: names.length > 0 ? 'var(--color-ink)' : 'var(--color-ink-dim)', fontWeight: names.length > 0 ? 600 : 400 }}
    >
      {names.length > 0 ? names.map((n) => <span key={n} className="break-words">{n}</span>) : notFitText.rest}
    </div>
  );
  // Only the day a training lands on is marked, and only in the row after Akkoord.
  const lands = (d: MoveDay) => d.later.some((n) => !d.now.includes(n));
  return (
    <div className="flex flex-col gap-1.5" role="group" aria-label={`${notFitText.now}, ${notFitText.later}`}>
      <div className="grid gap-1.5 text-[13px]" style={{ ...cols, color: 'var(--color-ink-dim)' }}>
        <span />
        {days.map((d) => <span key={d.date}>{weekdayShortNL(d.date)} {Number(d.date.slice(8))}</span>)}
      </div>
      {(['now', 'later'] as const).map((side) => (
        <div key={side} className="grid items-center gap-1.5" style={cols}>
          <span className="text-[13px]" style={{ color: 'var(--color-ink-dim)' }}>{notFitText[side]}</span>
          {days.map((d) => cell(d[side], `${side}${d.date}`, side === 'later' && lands(d), side === 'now'))}
        </div>
      ))}
    </div>
  );
}
