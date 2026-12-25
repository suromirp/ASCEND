import { useNavigate } from 'react-router-dom';
import { Card } from '../../core/ui';
import { ChevronGlyph } from '../../today/yourDay/glyphs';

// Three lines, each opening its own screen under /stand. Attention is only an amber dot before the fixed word, with
// the same limits as on Vandaag (standingPage.ts#standingWarnings).

export interface SummaryLine { id: string; label: string; word: string; fact: string; to: string; warn: boolean }

export function StandingSummary({ lines }: { lines: SummaryLine[] }) {
  const navigate = useNavigate();
  return (
    <Card className="!p-0">
      <ul aria-label="Je stand in drie regels">
        {lines.map((l) => (
          <li key={l.id} className="border-t first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
            <button
              type="button"
              onClick={() => navigate(l.to, { state: { from: 'stand' } })}
              aria-label={`${l.label}: ${l.word}, ${l.fact}${l.warn ? ', let op' : ''}. Open ${l.label}.`}
              data-standing-line={l.id}
              className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 text-left"
            >
              <span className="flex w-[104px] shrink-0 items-center gap-2 text-sm" style={{ color: 'var(--color-ink-dim)' }}>
                {l.warn && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
                {l.label}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-semibold leading-snug" style={{ color: 'var(--color-ink)' }}>{l.word}</span>
                <span className="text-xs leading-snug tabular-nums text-pretty" style={{ color: 'var(--color-ink-dim)' }}>{l.fact}</span>
              </span>
              <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><ChevronGlyph /></span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
