// ASCEND: onder in het blad Oudere lopen ophalen (I-327): Zoeken, het voorbeeld met Annuleren of Toevoegen, en
// daarna de details per loop met een teller. Alleen weergave; het rekenen staat in engine/oldRunsImport.ts, het
// ophalen en schrijven in storage/oldRuns.ts. Elke stap heeft een tijdsgrens en een zin als uitkomst.
import { useEffect, useRef, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { oldRunDetailLine, oldRunsAddedLine, oldRunsLastLine, oldRunsPreviewLine, oldRunsRange, resolveOldRunsMonths, type OldRunDetailTally, type OldRunsPlan } from '../../../engine/oldRunsImport';
import { addOldRuns, fetchOldRunDetails, lookForOldRuns, type OldRunsAdded } from '../../../storage/oldRuns';
import { getWatchState } from '../../../storage/externalActivities';
import { formatDateNL, todayISO } from '../../../utils/dates';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';
import { PrimaryButton, SecondaryButton } from '../../ui';

const LOOK_TIMEOUT_MS = 60_000;
const ADD_TIMEOUT_MS = 20_000;

type Step =
  | { kind: 'idle' }
  | { kind: 'looking' }
  | { kind: 'preview'; plan: OldRunsPlan }
  | { kind: 'adding' }
  | { kind: 'details'; added: string; tally: OldRunDetailTally; finished: boolean }
  | { kind: 'done'; text: string }
  | { kind: 'error'; text: string };

export function OldRunsPanel() {
  const { settings, refresh } = useAppData();
  const [step, setStep] = useState<Step>({ kind: 'idle' });
  const [last, setLast] = useState<string | undefined>(undefined);
  const alive = useRef(true);
  const months = resolveOldRunsMonths(settings.oldRunsMonths);
  const range = oldRunsRange(todayISO(), months);
  const canAdd = step.kind === 'preview' && step.plan.add.length > 0;
  const busy =step.kind === 'looking' || step.kind === 'adding' || (step.kind === 'details' && !step.finished);

  useEffect(() => {
    alive.current = true;
    void getWatchState().then((s) => alive.current && setLast(oldRunsLastLine(s.oldRuns))).catch(() => undefined);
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

  async function add(plan: OldRunsPlan) {
    show({ kind: 'adding' });
    let added: OldRunsAdded;
    try {
      added = await withTimeout(addOldRuns(plan), ADD_TIMEOUT_MS);
    } catch (err) {
      show({ kind: 'error', text: err instanceof TimeoutError ? 'Het opslaan duurt lang. Kijk zo in je logboek; zoek je opnieuw, dan komt er niets dubbel bij.' : 'Toevoegen lukte niet. Er is niets toegevoegd.' });
      return;
    }
    void refresh().catch(() => undefined);
    const addedLine = oldRunsAddedLine(added.added.length, added.skipped);
    if (added.added.length === 0) {
      show({ kind: 'done', text: addedLine });
      return;
    }
    setLast(undefined);
    const start: OldRunDetailTally = { done: 0, total: added.added.length, withSeries: 0, withStrap: 0, failed: 0 };
    show({ kind: 'details', added: addedLine, tally: start, finished: false });
    const tally = await fetchOldRunDetails(added.added, {
      onStep: (t) => show({ kind: 'details', added: addedLine, tally: t, finished: false }),
      stopped: () => !alive.current,
    });
    show({ kind: 'details', added: addedLine, tally, finished: true });
    void refresh().catch(() => undefined);
  }

  const dim = { color: 'var(--color-ink-dim)' };
  return (
    <div className="mt-4 flex flex-col gap-3" data-row="oude-lopen-ophalen">
      <div role="status" aria-live="polite" className="flex flex-col gap-1">
        {step.kind === 'idle' && <p className="text-sm leading-snug" style={dim}>{`De app kijkt van ${formatDateNL(range.from)} tot ${formatDateNL(range.to)}. De laatste week komt al vanzelf binnen.`}</p>}
        {step.kind === 'looking' && <p className="text-sm leading-snug" style={dim}>Even kijken bij intervals.icu…</p>}
        {step.kind === 'preview' && <p className="text-sm leading-snug">{oldRunsPreviewLine(step.plan)}</p>}
        {step.kind === 'adding' && <p className="text-sm leading-snug" style={dim}>Bezig met toevoegen…</p>}
        {step.kind === 'details' && (
          <>
            <p className="text-sm leading-snug">{step.added}</p>
            <p className="text-sm leading-snug" style={dim}>{oldRunDetailLine(step.tally, step.finished)}</p>
          </>
        )}
        {step.kind === 'done' && <p className="text-sm leading-snug">{step.text}</p>}
        {step.kind === 'error' && <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{step.text}</p>}
        {step.kind === 'idle' && last && <p className="text-xs leading-snug" style={dim}>{last}</p>}
      </div>

      {/* Eén gevulde knop (regel 5): Toevoegen bij een voorbeeld met lopen, anders Zoeken. */}
      {(step.kind !== 'details' || step.finished) && (
        <div className="flex gap-2">
          {canAdd && <SecondaryButton className="flex-1" onClick={() => show({ kind: 'idle' })}>Annuleren</SecondaryButton>}
          <PrimaryButton fullWidth={!canAdd} className={canAdd ? 'flex-1' : ''} onClick={() => (canAdd ? void add(step.plan) : void look())} disabled={busy}>
            {canAdd ? 'Toevoegen' : step.kind === 'idle' || step.kind === 'looking' ? 'Zoeken' : 'Opnieuw zoeken'}
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}
