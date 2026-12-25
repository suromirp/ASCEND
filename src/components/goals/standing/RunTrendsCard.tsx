// A row opens the same sheet as after a run, with the trend instead of one run. The row Efficiëntie is left out
// (useRunTrendRows.ts), because it reads the same aerobicTrend as the card "Tempo bij zone 2".

import { useState } from 'react';
import type { TrendRow } from '../../../engine/running/runTrends';
import { hasRunTrendPoints } from '../../../engine/goals/standingPage';
import { zone2RunsText } from '../../../text/zone2Runs';
import { useRunTrendRows } from './useRunTrendRows';
import { Card } from '../../core/ui';
import { ChevronGlyph } from '../../today/yourDay/glyphs';
import { RunInsightSheet } from '../../running/RunInsightSheet';
import { Sparkline } from './Sparkline';

export function RunTrendsCard() {
  const rows = useRunTrendRows();
  const [open, setOpen] = useState<TrendRow | null>(null);
  if (rows.length === 0) return null;
  const growing = rows.every((r) => r.word === 'Te weinig gegevens');
  if (growing && !hasRunTrendPoints(rows)) return null;
  return (
    <>
      {growing && <p className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{zone2RunsText.trendsGrowing}. {zone2RunsText.trendsWhy}</p>}
      <Card className="flex flex-col !py-2">
        {rows.map((r, i) => (
          <button
            key={r.key}
            type="button"
            onClick={() => setOpen(r)}
            className="flex min-h-[44px] w-full items-center gap-4 py-3 text-left"
            style={{ borderTop: i === 0 ? undefined : '1px solid var(--color-card-border)' }}
            aria-label={`${r.title}: ${r.word}. Toon waarom`}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="text-sm" style={{ color: 'var(--color-ink-dim)' }}>{r.title}</span>
              {r.word !== 'Te weinig gegevens' && <Sparkline points={r.points} />}
            </span>
            {growing ? (
              <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><ChevronGlyph /></span>
            ) : r.word === 'Te weinig gegevens' ? (
              <span className="w-24 shrink-0 text-right text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{r.word}</span>
            ) : (
              <span className="w-24 shrink-0 text-right font-display text-lg" style={{ color: 'var(--color-ink)' }}>{r.word}</span>
            )}
          </button>
        ))}
      </Card>
      {open && <RunInsightSheet model={open.model} onClose={() => setOpen(null)} />}
    </>
  );
}
