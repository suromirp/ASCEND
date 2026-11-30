// ASCEND: de kaart Wat het betekent, op het moment na een training (CompletionMoment) en bovenaan het logblad
// (LogDetailSheet). Eén kaart met hoogstens vijf rijen: doel, week en benen, wat je test betekent, Beter en
// Let op van het loopinzicht, Telt mee voor en het advies. Wat in welke rij staat en in welke volgorde bepaalt
// engine/meaningCard.ts; dit bestand tekent alleen. Beter en Let op zijn een deel van deze kaart, geen tweede kaart
// (I-34 stap 3). Het blad Waarom (RunInsightSheet) blijft, ook voor Stand.
// Besluit: docs/beslissingen/2026-11-30-na-loop-logblad.md.

import { useState, type CSSProperties, type ReactNode } from 'react';
import type { CompletionLine } from '../engine/completionSummary';
import { READING_TEXT, INSIGHT_FAILED_TEXT, type MeaningCard as MeaningCardModel, type MeaningRow } from '../engine/meaningCard';
import type { InsightLine } from '../engine/runInsight';
import type { Advice } from '../engine/adviceShared';
import { RunInsightSheet } from './RunInsightSheet';
import { AdviceItem } from './CoachCard';
import { Card, InfoButton } from './ui';

const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

// `animated`: op het moment komen de rijen op, in het logblad staan ze er meteen.
export function MeaningCardView({ card, adviceItems = [], animated = false, className = '' }: { card: MeaningCardModel; adviceItems?: Advice[]; animated?: boolean; className?: string }) {
  const [open, setOpen] = useState<InsightLine | null>(null);
  if (card.rows.length === 0) return null;
  return (
    <>
      <Card className={`!py-1 ${className}`}>
        {card.rows.map((row, i) => (
          <RowView key={rowKey(row, i)} row={row} first={i === 0} at={animated ? 480 + i * 70 : undefined} adviceItems={adviceItems} onWhy={setOpen} />
        ))}
      </Card>
      {open && <RunInsightSheet model={open} notCompared={card.notCompared} onClose={() => setOpen(null)} />}
    </>
  );
}

function rowKey(row: MeaningRow, i: number): string {
  switch (row.kind) {
    case 'line': return `line-${row.id}`;
    case 'insight': return row.row.kind === 'line' ? `insight-${row.row.line.topic}` : 'insight-pacing';
    case 'advice': return `advice-${row.id}`;
    case 'testRow': return `test-${row.label}`;
    default: return `${row.kind}-${i}`;
  }
}

function RowView({ row, first, at, adviceItems, onWhy }: { row: MeaningRow; first: boolean; at?: number; adviceItems: Advice[]; onWhy: (line: InsightLine) => void }) {
  const frame = {
    className: `${at === undefined ? '' : 'completion-rise '}`,
    style: { borderTop: first ? undefined : '1px solid var(--color-card-border)', ...(at === undefined ? {} : delay(at)) } as CSSProperties,
  };
  switch (row.kind) {
    case 'line':
      return <LineRow frame={frame} id={row.id} text={row.text} note={row.note} />;
    case 'test':
      return <TextRow frame={frame} label="Dit betekent je test" note={row.note}>{row.headline}</TextRow>;
    case 'testRow':
      return <TextRow frame={frame} label={row.label} value={row.value} note={row.hint} />;
    case 'insight': {
      const r = row.row;
      const line = r.kind === 'line' ? r.line : undefined;
      return (
        <div className={`${frame.className}flex min-h-[52px] items-start gap-3 py-2.5`} style={frame.style}>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{line ? line.word : r.kind === 'pacing' ? r.word : ''}</span>
            <p className="text-[14.5px] leading-snug" style={{ color: 'var(--color-ink)' }}>{line ? line.text : r.kind === 'pacing' ? r.text : ''}</p>
          </div>
          {line && (
            <div className="flex min-h-[44px] min-w-[44px] items-center justify-center">
              <InfoButton onClick={() => onWhy(line)} label={`Waarom: ${line.title}`} />
            </div>
          )}
        </div>
      );
    }
    case 'insightNote':
      return <p className={`${frame.className}py-3 text-[14.5px] leading-snug`} style={{ ...frame.style, color: 'var(--color-ink)' }}>{row.text}</p>;
    case 'reading':
      // De plek van twee rijen, zodat er niets verspringt als het inzicht er is.
      return <p className={`${frame.className}flex min-h-[104px] items-center text-[14.5px] leading-snug`} style={{ ...frame.style, color: 'var(--color-ink-dim)' }} role="status">{READING_TEXT}</p>;
    case 'insightFailed':
      return <p className={`${frame.className}flex min-h-[52px] items-center py-2.5 text-[14.5px] leading-snug`} style={{ ...frame.style, color: 'var(--color-ink-dim)' }} role="status">{INSIGHT_FAILED_TEXT}</p>;
    case 'counted':
      return <TextRow frame={frame} label="Telt mee voor" note="Dit gaat mee in wat ASCEND van je weet.">{row.text}</TextRow>;
    case 'advice': {
      const a = adviceItems.find((x) => x.id === row.id);
      if (!a) return null;
      return (
        <div className={`${frame.className}py-2.5`} style={frame.style}>
          <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{a.title}</p>
          <div className="mt-1"><AdviceItem advice={a} compact /></div>
        </div>
      );
    }
  }
}

interface Frame { className: string; style: CSSProperties }

// Een rij in de kaart zonder eigen icoon: een kop, een waarde of zin, en de korte uitleg.
function TextRow({ label, value, note, frame, children }: { label: string; value?: string; note?: string; frame: Frame; children?: ReactNode }) {
  return (
    <div className={`${frame.className}flex min-h-[52px] flex-col justify-center gap-0.5 py-2.5 text-[14.5px] leading-snug`} style={{ ...frame.style, color: 'var(--color-ink)' }}>
      <p className="flex items-baseline justify-between gap-3">
        <span>{label}</span>
        {value && <span className="tabular-nums" style={{ color: 'var(--color-ink)' }}>{value}</span>}
      </p>
      {children && <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{children}</p>}
      {note && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>}
    </div>
  );
}

function LineRow({ id, text, note, frame }: { id: CompletionLine['id']; text: string; note?: string; frame: Frame }) {
  return (
    <div className={`${frame.className}flex min-h-[52px] items-center gap-3 py-2.5 text-[14.5px] leading-snug`} style={{ ...frame.style, color: 'var(--color-ink)' }}>
      <span className="shrink-0" style={{ color: id === 'goal' ? 'var(--color-action)' : id === 'week' ? 'var(--color-success-text)' : 'var(--color-ink-dim)' }}>
        <LineIcon id={id} />
      </span>
      <span>
        {text}
        {note && <span className="mt-0.5 block text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{note}</span>}
      </span>
    </div>
  );
}

function LineIcon({ id }: { id: CompletionLine['id'] }) {
  const paths: Record<CompletionLine['id'], ReactNode> = {
    goal: (
      <>
        <path d="M3 19l6-10 3.5 5.5 2.5-3.5L21 19z" />
        <path d="M15 11V5.5l3 1-3 1" />
      </>
    ),
    week: (
      <>
        <rect x="4" y="5" width="16" height="15" rx="2.5" />
        <path d="M4 10h16M9 3v4M15 3v4" />
      </>
    ),
    legs: (
      <>
        <path d="M3 18h18" />
        <path d="M6.5 18a5.5 5.5 0 0 1 11 0" />
        <path d="M12 6.5V8.5" />
        <path d="M5.6 10.1l1.3 1.3" />
        <path d="M18.4 10.1l-1.3 1.3" />
        <path d="M7 21h10" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[id]}
    </svg>
  );
}
