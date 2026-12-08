// ASCEND: onder in het blad Oudere lopen ophalen (I-327): Zoeken, het voorbeeld met Annuleren of Toevoegen (of
// Details ophalen voor lopen die ze nog missen), daarna de details per loop met een teller, en Ongedaan maken voor
// de laatste keer. Alleen weergave; het rekenen staat in engine/oldRunsImport.ts, het ophalen en schrijven in
// storage/oldRuns.ts. Elke stap heeft een tijdsgrens en een zin als uitkomst.
import { useEffect, useRef, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { oldRunDetailLine, oldRunsAddedLine, oldRunsLastLine, oldRunsPreviewLine, oldRunsRange, oldRunsUndoLine, resolveOldRunsMonths, type OldRunDetailTally, type OldRunsPlan } from '../../../engine/oldRunsImport';
import type { ExternalActivity } from '../../../engine/activityImport';
import { addOldRuns, fetchOldRunDetails, LOOK_TIMEOUT_MS, lookForOldRuns, undoOldRuns, type OldRunsAdded, type OldRunsUndo } from '../../../storage/oldRuns';
import { getWatchState, type OldRunsNote } from '../../../storage/externalActivities';
import { formatDateNL, todayISO } from '../../../utils/dates';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';
import { TextButton } from '../../TextButton';
import { PrimaryButton, SecondaryButton } from '../../ui';

const ADD_TIMEOUT_MS = 20_000;
const UNDO_TIMEOUT_MS = 20_000;

type Step =
  | { kind: 'idle' }
  | { kind: 'looking' }
  | { kind: 'preview'; plan: OldRunsPlan }
  | { kind: 'adding' }
  | { kind: 'details'; added?: string; tally: OldRunDetailTally; finished: boolean }
  | { kind: 'undoing' }
  | { kind: 'done'; text: string }
  | { kind: 'error'; text: string };

export function OldRunsPanel() {
  const { settings, refresh } = useAppData();
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const [note, setNote] = useState<OldRunsNote | undefined>(undefined);
  const alive = useRef(true);
  const months = resolveOldRunsMonths(settings.oldRunsMonths);
  const range = oldRunsRange(todayISO(), months);
  const busy = step.kind === 'looking' || step.kind === 'adding' || step.kind === 'undoing' || (step.kind === 'details' && !step.finished);
  const preview = step.kind === 'preview' ? step.plan : undefined;
  const canAdd = !!preview && preview.add.length > 0;
  const canFetch = !!preview && preview.add.length === 0 && preview.missingDetails.length > 0;
  const canUndo = !busy && step.kind !== 'preview' && (note?.logs.length ?? 0) > 0;

  const readNote = () => void getWatchState().then((s) => alive.current && setNote(s.oldRuns)).catch(() => undefined);
  useEffect(() => {
    alive.current = true;
    readNote();
    return () => {
      alive.current = false;
    };
  }, []);

  const show = (next: Step) => {
    if (alive.current) setStep(next);
  };

  async function look() {
    show({ kind: 'looking' });
    try {
      const result = await withTimeout(lookForOldRuns({ months }), LOOK_TIMEOUT_MS);
      if (result.status === 'ok') show({ kind: 'preview', plan: result.plan });
      else if (result.status === 'error') show({ kind: 'error', text: result.message });
      else if (result.status === 'off') show({ kind: 'error', text: 'Trainingen van je horloge staan uit. Zet ze aan bij Gebruik van je horloge.' });
      else show({ kind: 'error', text: 'Garmin is niet gekoppeld.' });
    } catch (err) {
      show({ kind: 'error', text: err instanceof TimeoutError ? 'Dat duurde te lang. Er is niets veranderd: probeer het zo nog eens.' : 'Zoeken lukte niet. Er is niets veranderd.' });
    }
  }

  // De details, één voor één. Wat niet aan de beurt komt, biedt de volgende Zoeken weer aan.
  async function details(activities: ExternalActivity[], added?: string) {
    const start: OldRunDetailTally = { done: 0, total: activities.length, withSeries: 0, withStrap: 0, failed: 0 };
    show({ kind: 'details', added, tally: start, finished: false });
    const tally = await fetchOldRunDetails(activities, {
      onStep: (t) => show({ kind: 'details', added, tally: t, finished: false }),
      stopped: () => !alive.current,
    });
    show({ kind: 'details', added, tally, finished: true });
    void refresh().catch(() => undefined);
  }

  async function add(plan: OldRunsPlan) {
    show({ kind: 'adding' });
    let added: OldRunsAdded;
    try {
      added = await withTimeout(addOldRuns(plan), ADD_TIMEOUT_MS);
    } catch (err) {
      show({ kind: 'error', text: err instanceof TimeoutError ? 'Het opslaan duurt lang. Kijk zo in je logboek; zoek je opnieuw, dan komt er niets dubbel bij.' : 'Toevoegen lukte niet. Er is niets toegevoegd.' });
      return;
    }
    readNote();
    void refresh().catch(() => undefined);
    const addedLine = oldRunsAddedLine(added.added.length, added.skipped);
    const ids = new Set(added.added.map((a) => a.externalId));
    const todo = [...added.added, ...plan.missingDetails.filter((a) => !ids.has(a.externalId))];
    if (todo.length === 0) {
      show({ kind: 'done', text: addedLine });
      return;
    }
    await details(todo, addedLine);
  }

  async function undo() {
    show({ kind: 'undoing' });
    let result: OldRunsUndo;
    try {
      result = await withTimeout(undoOldRuns(), UNDO_TIMEOUT_MS);
    } catch (err) {
      show({ kind: 'error', text: err instanceof TimeoutError ? 'Het weghalen duurt lang. Kijk zo in je logboek wat er nog staat.' : 'Ongedaan maken lukte niet. Er is niets weggehaald.' });
      return;
    }
    readNote();
    void refresh().catch(() => undefined);
    show({ kind: 'done', text: oldRunsUndoLine(result.removed, result.kept) });
  }

  function primary() {
    if (preview && canAdd) void add(preview);
    else if (preview && canFetch) void details(preview.missingDetails);
    else void look();
  }
  const primaryLabel = canAdd
    ? 'Toevoegen'
    : canFetch && preview
      ? `Details ophalen voor ${preview.missingDetails.length} ${preview.missingDetails.length === 1 ? 'loop' : 'lopen'}`
      : step.kind === 'idle' || step.kind === 'looking' ? 'Zoeken' : 'Opnieuw zoeken';

  const dim = { color: 'var(--color-ink-dim)' };
  const last = oldRunsLastLine(note);
  return (
    <div className="mt-4 flex flex-col gap-3" data-row="oude-lopen-ophalen">
      <div role="status" aria-live="polite" className="flex flex-col gap-1">
        {step.kind === 'idle' && <p className="text-sm leading-snug" style={dim}>{`De app kijkt van ${formatDateNL(range.from)} tot ${formatDateNL(range.to)}. De laatste week komt al vanzelf binnen.`}</p>}
        {step.kind === 'looking' && <p className="text-sm leading-snug" style={dim}>Even kijken bij intervals.icu…</p>}
        {preview && <p className="text-sm leading-snug">{oldRunsPreviewLine(preview, months)}</p>}
        {step.kind === 'adding' && <p className="text-sm leading-snug" style={dim}>Bezig met toevoegen…</p>}
        {step.kind === 'undoing' && <p className="text-sm leading-snug" style={dim}>Bezig met weghalen…</p>}
        {step.kind === 'details' && (
          <>
            {step.added && <p className="text-sm leading-snug">{step.added}</p>}
            <p className="text-sm leading-snug" style={dim}>{oldRunDetailLine(step.tally, step.finished)}</p>
          </>
        )}
        {step.kind === 'done' && <p className="text-sm leading-snug">{step.text}</p>}
        {step.kind === 'error' && <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{step.text}</p>}
        {step.kind === 'idle' && last && <p className="text-xs leading-snug" style={dim}>{last}</p>}
      </div>

      {/* Eén gevulde knop (regel 5): Toevoegen, Details ophalen of Zoeken, naar wat er nu kan. */}
      {(step.kind !== 'details' || step.finished) && (
        <div className="flex gap-2">
          {(canAdd || canFetch) && <SecondaryButton className="flex-1" onClick={() => show({ kind: 'idle' })}>Annuleren</SecondaryButton>}
          <PrimaryButton fullWidth={!(canAdd || canFetch)} className={canAdd || canFetch ? 'flex-1' : ''} onClick={primary} disabled={busy}>
            {primaryLabel}
          </PrimaryButton>
        </div>
      )}
      {canUndo && note && (
        <div className="flex flex-col items-start gap-1">
          <p className="text-xs leading-snug" style={dim}>{`Ongedaan maken haalt de ${note.logs.length === 1 ? 'loop' : `${note.logs.length} lopen`} van de laatste keer weer weg. Een loop die je koppelde of veranderde, blijft staan.`}</p>
          <TextButton tone="dim" onClick={() => void undo()} className="-ml-1 px-1">Ongedaan maken</TextButton>
        </div>
      )}
    </div>
  );
}
