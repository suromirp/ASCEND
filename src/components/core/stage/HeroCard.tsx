import type { ReactNode } from 'react';
import { Card, NumText, StatusPill } from '../ui';

// The one light card on the sky of a Stage. Its middle is 56 px high, so the card keeps its height from screen to
// screen; it only grows with the large letters of a phone. A number is Inter with its unit on the same baseline; a word or a sentence is Marcellus.
type HeroMain =
  // On one line: at 360 px there is room for "11:30" with "tot 12:30 uur", not for more. With large letters the unit
  // goes below the number.
  | { number: string | number; unit?: string }
  | { word: string }
  // At most two lines.
  | { sentence: string }
  // Not a result but a state, such as too little measured.
  | { state: string }
  | { counts: { label: string; value: number }[] };

const INK = { color: 'var(--color-ink)' };
const DIM = { color: 'var(--color-ink-dim)' };
const LABEL = 'text-sm font-medium';

function main(value: HeroMain): ReactNode {
  if ('number' in value) {
    return (
      <p className="flex min-h-14 flex-wrap items-baseline gap-x-1.5 whitespace-nowrap tabular-nums">
        <span className="text-[56px] font-semibold leading-[56px] tracking-[-0.04em]" style={INK}>{value.number}</span>
        {value.unit && <span className="text-xl font-medium leading-6" style={DIM}>{value.unit}</span>}
      </p>
    );
  }
  if ('word' in value) return <p className="font-display text-[40px] leading-[56px]" style={INK}><NumText>{value.word}</NumText></p>;
  if ('sentence' in value) return <p className="flex min-h-14 items-center text-balance font-display text-[28px] leading-[34px]" style={INK}><span><NumText>{value.sentence}</NumText></span></p>;
  if ('state' in value) return <div className="flex min-h-14 items-center"><StatusPill tone="neutral">{value.state}</StatusPill></div>;
  return (
    <dl className="flex">
      {value.counts.map((c, i) => (
        <div key={c.label} className={`flex min-w-0 flex-1 flex-col gap-1 ${i > 0 ? 'border-l pl-4' : ''}`} style={{ borderColor: 'var(--color-card-border)' }}>
          <dt className={LABEL} style={DIM}>{c.label}</dt>
          <dd className="text-[40px] font-semibold leading-[56px] tracking-[-0.03em] tabular-nums" style={c.value === 0 ? DIM : INK}>{c.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function HeroCard({ label, labelEnd, value, caption, bare = false }: {
  label?: string;
  // At the right of the label, such as a date.
  labelEnd?: string;
  value: HeroMain;
  caption?: string;
  // Straight on the sky, above a Stage with a `scene`.
  bare?: boolean;
}) {
  const inside = (
    <>
      {label && (
        <p className={`flex items-baseline justify-between gap-3 ${LABEL}`} style={DIM}>
          <span className="min-w-0">{label}</span>
          {labelEnd && <span className="shrink-0 tabular-nums">{labelEnd}</span>}
        </p>
      )}
      {main(value)}
      {caption && <p className="text-balance text-sm tabular-nums" style={DIM}>{caption}</p>}
    </>
  );
  return bare ? <div className="flex flex-col gap-1">{inside}</div> : <Card className="flex min-h-[136px] flex-col gap-1">{inside}</Card>;
}
