// The course of a training as a sheet. During the training the sets come from `workout`, in the logbook from the
// logged sets (`logged`).

import { forgeLogEmptyText, stateText } from '../../../engine/forge/session/forgeLog/forgeLogText';
import { lineMarks } from '../../../engine/forge/session/forgeLog/forgeLogMarks';
import { linesPerSet, resolveForgeLogView } from '../../../engine/forge/session/forgeLog/forgeLogLines';
import type { ExerciseLines, SetLine } from '../../../engine/forge/session/forgeLog/forgeLogShape';
import type { ForgeEvent } from '../../../models/forgeLog';
import { CHOICES } from '../../../data/settingsChoices';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import type { ExerciseSetLog } from '../../../models/sessionMeasures';
import { useAppData } from '../../../state/useAppData';
import { useState } from 'react';
import { useSheetClose } from '../../../utils/useSheetClose';
import { formatNumberNL } from '../../../utils/number';
import { Portal } from '../../core/Portal';
import { SheetHeader } from '../../core/SheetHeader';
import { Card, InfoButton, Segmented, SheetGrip } from '../../core/ui';
import { ForgeLogLegend, SetMark } from './ForgeLogMarks';
import { RirBubble } from './parts';

// The choices and their names come from the setting "Verloop toont".
const VIEWS = CHOICES.forgeVerloop.options.map((o) => ({ value: o.value, label: o.label }));

function result(l: SetLine): string {
  if (l.seconds !== undefined) return `${l.kg !== undefined && l.kg !== 0 ? `${stateText({ kg: l.kg })} × ` : ''}${formatNumberNL(l.seconds, 0)} s`;
  return stateText({ kg: l.kg, reps: l.reps });
}

function Line({ l }: { l: SetLine }) {
  const text = result(l);
  const dim = l.removed || l.done === false;
  const marks = lineMarks(l);
  // The screen reader keeps the set number and the whole sentence; the screen only has the marks.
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
      {/* pl-11 is the width of the number (w-8) plus the gap (gap-3). */}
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
  // In the logbook: the logged sets of this training.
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
