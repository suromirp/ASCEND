// The quiet rows under the map of the Briefing: weather, watch, fuel and the like.

import { Fragment } from 'react';
import type { BriefingRow } from '../../../engine/today/briefing/briefingModel';
import { indoorText } from '../../../text/indoor';
import { ChevronGlyph } from '../yourDay/glyphs';

// "Let op" is an amber dot before the fixed word, never an amber word.
export function BriefingRows({ rows, onOpen }: { rows: BriefingRow[]; onOpen: (row: BriefingRow) => void }) {
  return (
    <ul className="overflow-hidden rounded-2xl border" style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}>
      {rows.map((row) => {
        const inner = (
          <>
            <span className="flex w-[88px] shrink-0 items-center gap-2 text-sm" style={{ color: 'var(--color-ink-dim)' }}>
              {row.tone === 'warn' && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
              {row.label}
            </span>
            <span className="min-w-0 flex-1 text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
              {/* The watch row holds two sentences: each wraps as a whole, never halfway into the next. */}
              {row.id === 'watch' ? row.line.split(/(?<=\.) /).map((s, i) => <Fragment key={s}>{i > 0 && ' '}<span className="inline-block">{s}</span></Fragment>) : row.line}
            </span>
            {row.opens && <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><ChevronGlyph /></span>}
          </>
        );
        const cls = 'flex min-h-[44px] w-full items-center gap-3 px-4 py-2.5 text-left';
        return (
          <li key={row.id} className="border-t first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }} data-briefing-row={row.id}>
            {row.opens ? (
              <button type="button" onClick={() => onOpen(row)} data-sheet-from={row.id === 'weather' || row.id === 'spots' ? undefined : ''} aria-label={`${row.label}: ${row.line}${row.tone === 'warn' ? `, ${indoorText.letOp}` : ''}`} className={cls}>{inner}</button>
            ) : (
              <div className={cls}>{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
