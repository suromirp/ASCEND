// Racedag for a 10 km: one row in the last week before the race and the day after, with the sheet behind it. No mint,
// because the mission keeps the one accent of the screen. All text comes from engine/goals/raceDay.ts.

import { useState } from 'react';
import { RACE_DAY_TEXT, type RaceDayView } from '../../engine/goals/raceDay';
import { useRaceDay } from './useRaceDay';
import { Icon } from '../core/icons';
import { Eyebrow } from '../core/ui';
import { Sheet } from '../settings/Sheet';
import { TextButton } from '../core/TextButton';

export function RaceDaySheet({ view, onClose }: { view: RaceDayView; onClose: () => void }) {
  return (
    <Sheet eyebrow={view.sheet.eyebrow} title={view.sheet.title} line={view.sheet.line} onClose={onClose}>
      {(close) => (
        <div className="flex flex-col gap-4 pb-2">
          {view.sheet.sections.map((s) => (
            <section key={s.label} className="flex flex-col gap-1">
              <Eyebrow>{s.label}</Eyebrow>
              {s.lines.map((line) => (
                <p key={line} className="text-sm leading-relaxed tabular-nums" style={{ color: 'var(--color-ink)' }}>{line}</p>
              ))}
            </section>
          ))}
          <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>{RACE_DAY_TEXT.textOnly}</p>
          <TextButton tone="dim" onClick={close} className="self-center">Sluiten</TextButton>
        </div>
      )}
    </Sheet>
  );
}

/** The same row on Vandaag and in the sheet of the goal. */
export function RaceDayRow({ view, onOpen }: { view: RaceDayView; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-race-day={view.review ? 'terugblik' : view.phase}
      className="flex min-h-[56px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left"
      style={{ background: 'var(--color-card)', borderColor: 'var(--color-card-border)' }}
      aria-label={`${view.row.eyebrow}: ${view.row.title}, ${view.row.line}`}
    >
      <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="lopen" size={22} /></span>
      <span className="min-w-0 flex-1">
        <Eyebrow as="span">{view.row.eyebrow}</Eyebrow>
        <span className="mt-0.5 block break-words font-display text-base" style={{ color: 'var(--color-ink)' }}>{view.row.title}</span>
        <span className="block text-xs tabular-nums" style={{ color: 'var(--color-ink-dim)' }}>{view.row.line}</span>
      </span>
      <span className="shrink-0" style={{ color: 'var(--color-ink-dim)' }}><Icon name="verder" size={18} /></span>
    </button>
  );
}

export function RaceDayLine() {
  const view = useRaceDay();
  const [open, setOpen] = useState(false);
  if (!view) return null;
  return (
    <>
      <RaceDayRow view={view} onOpen={() => setOpen(true)} />
      {open && <RaceDaySheet view={view} onClose={() => setOpen(false)} />}
    </>
  );
}
