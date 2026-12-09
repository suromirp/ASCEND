// ASCEND: het verloop van een training in Forge, als blad. Alleen tonen; wat er in staat is afgeleid in
// engine/forgeLog.ts (`linesPerSet`): per set een regel met het eindresultaat en alle redenen in een zin.
// Tijdens de training komen de sets uit `workout`; in het logboek uit de gelogde sets (`logged`).
// Besluiten: docs/beslissingen/2026-10-28-forge-logboek.md, docs/beslissingen/2026-11-11-forge-verloop.md.

import { forgeLogEmptyText, lineMarks, linesPerSet, resolveForgeLogView, stateText, type ExerciseLines, type ForgeEvent, type SetLine } from '../../engine/forgeLog';
import { CHOICES } from '../../data/settingsChoices';
import type { WorkoutExercise } from '../../engine/forgeWorkout';
import type { ExerciseSetLog } from '../../models/training';
import { useAppData } from '../../state/useAppData';
import { useState } from 'react';
import { useSheetClose } from '../../utils/useSheetClose';
import { formatNumberNL } from '../../utils/number';
import { Portal } from '../Portal';
import { SheetHeader } from '../SheetHeader';
import { Card, InfoButton, Segmented, SheetGrip } from '../ui';
import { ForgeLogLegend, SetMark } from './ForgeLogMarks';
import { RirBubble } from './parts';

// De keuzes en hun namen komen uit de instelling Verloop toont.
const VIEWS = CHOICES.forgeVerloop.options.map((o) => ({ value: o.value, label: o.label }));

function result(l: SetLine): string {
  if (l.seconds !== undefined) return `${l.kg !== undefined && l.kg !== 0 ? `${stateText({ kg: l.kg })} × ` : ''}${formatNumberNL(l.seconds, 0)} s`;
  return stateText({ kg: l.kg, reps: l.reps });
}

function Line({ l }: { l: SetLine }) {
  const text = result(l);
  const dim = l.removed || l.done === false;
  const marks = lineMarks(l);
  // De schermlezer houdt het setnummer en de hele zin; op het scherm staan alleen de tekens.
  const spoken = [`Set ${l.set}`, l.removed ? 'weggehaald' : text, l.heaviest ? 'zwaarste set' : '', !l.removed && l.done === false ? (l.skipped ? 'niet gedaan' : 'nog niet afgevinkt') : '', l.open ? `nog niet opgelost. ${l.reason}` : l.reason].filter(Boolean).join('. ');
  return (
    <li className="border-t py-3 first:border-t-0" style={{ borderColor: 'var(--color-card-border)' }}>
      <span className="sr-only">{spoken}</span>
      <div className="flex min-h-6 items-center gap-3" aria-hidden="true">
        <span className={`w-8 shrink-0 font-sans text-sm tabular-nums leading-6 ${l.removed ? 'line-through' : ''}`} style={{ color: 'var(--color-ink-dim)' }}>{l.set}</span>
        <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 font-sans text-sm tabular-nums leading-6" style={{ color: dim ? 'var(--color-ink-dim)' : 'var(--color-ink)' }}>
          {!l.removed && text ? <span className={l.heaviest ? 'font-semibold' : undefined}>{text}</span> : null}
          {!l.removed && l.rir !== undefined && (
            <RirBubble rir={l.rir} hint={l.rirAssumed} label={l.rirAssumed ? `${l.rir} over, het doel, niet zelf gekozen` : `${l.rir} over`} />
          )}
        </p>
        {marks.length > 0 && (
          <span className="ml-auto flex shrink-0 items-center gap-1">
            {marks.map((m) => <SetMark key={m.id} mark={m} />)}
          </span>
        )}
      </div>
      {/* pl-11 is de breedte van het nummer (w-8) plus de tussenruimte (gap-3). */}
      {l.open && <p className="mt-1 pl-11 text-xs leading-snug" style={{ color: 'var(--color-warning)' }} aria-hidden="true">Past niet op dit toestel</p>}
    </li>
  );
}

function ForgeLogList({ groups, empty }: { groups: ExerciseLines[]; empty: string }) {
  if (groups.length === 0) {
    return <p className="mt-4 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{empty}</p>;
  }
  return (
    <div className="mt-2 flex flex-col">
      {groups.map((g) => (
        <section key={g.key} className="mt-3">
          <h3 className="text-sm font-semibold leading-snug" style={{ color: 'var(--color-ink)' }}>{g.exercise}</h3>
          <ol className="mt-1 flex flex-col">
            {g.lines.map((l) => <Line key={l.key} l={l} />)}
          </ol>
        </section>
      ))}
    </div>
  );
}

export function ForgeLogSheet({ events, workout, logged, eyebrow = 'Forge', title = 'Verloop van de training', onClose }: {
  events: ForgeEvent[];
  workout?: WorkoutExercise[];
  // In het logboek: de gelogde sets van deze training.
  logged?: ExerciseSetLog[];
  eyebrow?: string;
  title?: string;
  onClose: () => void;
}) {
  const { closing, requestClose, sheetRef } = useSheetClose(onClose);
  const { settings, updateSettings } = useAppData();
  const view = resolveForgeLogView(settings);
  const groups = linesPerSet(events, { workout, logged, view });
  const [legend, setLegend] = useState(false);
  return (
    <Portal>
      <div className={`fixed inset-0 z-[60] flex items-end justify-center bg-black/60 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`} onClick={requestClose}>
        <div ref={sheetRef} role="dialog" aria-modal="true" aria-label={title} className={`relative max-h-[85dvh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`} onClick={(e) => e.stopPropagation()}>
          <SheetGrip />
          <Card className="rounded-b-none border-b-0 pb-8">
            <div className="-mt-2"><SheetHeader eyebrow={eyebrow} title={title} onClose={requestClose} /></div>
            <div className="mt-3 flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <Segmented tall options={VIEWS} value={view} label="Verloop toont" onChange={(v) => void updateSettings({ forgeLogView: v })} />
              </div>
              {groups.length > 0 && <div className="pl-1"><InfoButton onClick={() => setLegend(true)} label="Uitleg van de tekens" /></div>}
            </div>
            <ForgeLogList groups={groups} empty={forgeLogEmptyText(workout)} />
          </Card>
        </div>
      </div>
      {legend && <ForgeLogLegend groups={groups} onClose={() => setLegend(false)} />}
    </Portal>
  );
}
