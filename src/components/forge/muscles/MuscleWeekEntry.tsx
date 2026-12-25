// The entry to Week per spier. On Week a row, only in a week with strength done or planned; on Forge a card at the
// top with the judgement and four thin bars, all of it one tap target.
import { useState } from 'react';
import { Card, Eyebrow } from '../../core/ui';
import { SheetRow } from '../../core/SheetRows';
import type { MuscleWeekView } from '../../../engine/forge/muscles/muscleWeek';
import { MuscleBar } from './MuscleBar';
import { SameWidth } from './SameWidth';
import { longestText } from '../../../utils/longestText';
import { MuscleWeekSheet } from './MuscleWeekSheet';
import { useMuscleWeek } from './useMuscleWeek';

const WEEK_ENTRY_TITLE = 'Kracht per spier';
const NO_WEEK_CARD_LINE = 'Nog geen krachtweek.';
const MISSED_WEEK_CARD_LINE = 'Geen krachttraining deze week.';

// A group as one small bar: the sets and the target of its muscles added up.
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
  // Only a week with something to show: a missed strength training alone would give an empty row.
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
                    <SameWidth widest={longestText(bars.map((x) => x.title))} className="min-w-28 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{b.title}</SameWidth>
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
