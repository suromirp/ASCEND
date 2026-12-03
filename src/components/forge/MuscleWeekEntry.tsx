// ASCEND: de ingang van Forge week per spier (docs/ontwerp/Forge week per spier 2026-12-03.md, paragraaf 2). Op Week
// één rij in "Meer over deze week", alleen in een week met gedane of geplande kracht; op Forge één kaart bovenaan met het
// oordeel en vier dunne groepsbalken, de hele kaart is het tikdoel. Beide laten het blad uit zichzelf groeien
// (`data-sheet-from`).
import { useState } from 'react';
import { Card, Eyebrow } from '../ui';
import { SheetRow } from '../SheetRows';
import type { MuscleWeekView } from '../../engine/muscleWeek';
import { MuscleBar } from './MuscleBar';
import { MuscleWeekSheet } from './MuscleWeekSheet';
import { useMuscleWeek } from './useMuscleWeek';

export const WEEK_ENTRY_TITLE = 'Kracht per spier';
export const NO_WEEK_CARD_LINE = 'Nog geen krachtweek.';
export const MISSED_WEEK_CARD_LINE = 'Geen krachttraining deze week.';

// Een groep als één miniatuurbalk: de sets en het doel van haar spieren opgeteld.
function groupBars(view: MuscleWeekView) {
  const bars = view.groups.map((g) => {
    const rows = g.rows.filter((r) => !r.off);
    const done = rows.reduce((n, r) => n + r.done, 0);
    const planned = rows.reduce((n, r) => n + r.planned, 0);
    return { key: g.key, title: g.title, done, planned, target: rows.reduce((n, r) => n + r.target, 0) };
  });
  const scale = Math.max(1, ...bars.map((b) => Math.max(b.done + b.planned, b.target)));
  return { bars, scale };
}

export function MuscleWeekEntry({ place }: { place: 'week' | 'forge' }) {
  const [open, setOpen] = useState(false);
  const view = useMuscleWeek('week');
  // Alleen een week met iets om te tonen: een gemiste krachttraining alleen geeft een lege rij.
  const hasStrength = view.groups.length > 0;
  const sheet = open ? <MuscleWeekSheet onClose={() => setOpen(false)} /> : null;

  if (place === 'week') {
    if (!hasStrength && !open) return null;
    return (
      <>
        <SheetRow title={WEEK_ENTRY_TITLE} sub={view.verdict.line} onClick={() => setOpen(true)} sheetFrom />
        {sheet}
      </>
    );
  }

  const empty = view.groups.length === 0;
  const emptyLine = view.strip.some((c) => c.strengthIds.length > 0) ? MISSED_WEEK_CARD_LINE : NO_WEEK_CARD_LINE;
  const { bars, scale } = groupBars(view);
  return (
    <>
      <Card className="p-0">
        <button type="button" onClick={() => setOpen(true)} data-sheet-from="" aria-label={`Week per spier: ${empty ? emptyLine : `${view.verdict.word}. ${view.verdict.line}`}`} className="block min-h-[44px] w-full p-4 text-left">
          <Eyebrow>Week per spier</Eyebrow>
          {empty ? (
            <p className="mt-1 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{emptyLine}</p>
          ) : (
            <>
              <div className="mt-1 flex items-center gap-2">
                {view.verdict.warn && <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
                <p className="font-display text-xl leading-snug" style={{ color: 'var(--color-ink)' }}>{view.verdict.word}</p>
              </div>
              <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{view.verdict.line}</p>
              <div className="mt-3 flex flex-col gap-2.5" aria-hidden="true">
                {bars.map((b) => (
                  <div key={b.key} className="flex items-center gap-3">
                    <span className="w-28 shrink-0 truncate text-xs" style={{ color: 'var(--color-ink-dim)' }}>{b.title}</span>
                    <span className="min-w-0 flex-1">
                      <MuscleBar
                        segments={[...(b.done > 0 ? [{ kind: 'done' as const, value: b.done, selected: false }] : []), ...(b.planned > 0 ? [{ kind: 'planned' as const, value: b.planned, selected: false }] : [])]}
                        target={b.target}
                        scale={scale}
                      />
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </button>
      </Card>
      {sheet}
    </>
  );
}
