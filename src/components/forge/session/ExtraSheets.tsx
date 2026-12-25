// Adding an exercise to a running strength training: the button, the search sheet, and the one question after
// "Afronden". The engine ranks the exercises and decides what fits.

import { useMemo, useState } from 'react';
import { MUSCLE_LABEL } from '../../../models/exercise';
import type { Exercise } from '../../../models/exercise';
import { extraChoices, moreQuestionText, type MoreQuestion } from '../../../engine/forge/session/sessionExtras';
import { topMuscles } from '../../../engine/forge/muscles/muscleVolume';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';
import { Icon } from '../../core/icons';
import { PrimaryButton, SecondaryButton } from '../../core/ui';
import { ForgeSheet, MenuRow } from './parts';

const MAX_REST = 40;
const SAVE_MS = 10_000;

/** Secondary and not mint. The tap target is 48 px. */
export function AddExtraButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="px-4 pt-3">
      <button
        type="button"
        onClick={onClick}
        data-testid="forge-oefening-erbij"
        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border text-sm font-medium"
        style={{ borderColor: 'var(--color-control-border)', color: 'var(--color-ink)', background: 'transparent' }}
      >
        <Icon name="plus" size={18} /> Oefening erbij
      </button>
    </div>
  );
}

const muscles = (e: Exercise) => topMuscles(e).map((m) => MUSCLE_LABEL[m]).join(', ');

/** Without a search word the rest of the list is cut short; with one everything that matches is there. */
export function AddExtraSheet({ inWorkout, light, onPick, onClose }: { inWorkout: readonly string[]; light?: boolean; onPick: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const choices = useMemo(() => extraChoices(inWorkout, query, light), [inWorkout, query, light]);
  const rest = query.trim() ? choices.rest : choices.rest.slice(0, MAX_REST);
  const hidden = choices.rest.length - rest.length;
  const heading = (text: string) => <div className="pb-1 pt-3 text-xs font-semibold" style={{ color: 'var(--color-ink-dim)' }}>{text}</div>;
  return (
    <ForgeSheet title="Oefening erbij" sub="Alleen vandaag. Je plan blijft zoals het is." onClose={onClose}>
      {(close) => (
        <div className="flex flex-col">
          <label htmlFor="forge-erbij-zoek" className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Zoek een oefening</label>
          <input
            id="forge-erbij-zoek"
            type="search"
            value={query}
            maxLength={40}
            autoComplete="off"
            onChange={(e) => setQuery(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-xl border px-3 text-base"
            style={{ background: 'var(--color-charcoal)', borderColor: 'var(--color-control-border)', color: 'var(--color-ink)' }}
          />
          {choices.near.length > 0 && heading('Past bij deze training')}
          {choices.near.map((e) => <MenuRow key={e.id} title={e.name} sub={muscles(e)} onClick={() => { onPick(e.id); close(); }} />)}
          {rest.length > 0 && heading(choices.near.length > 0 ? 'Andere oefeningen' : 'Oefeningen')}
          {rest.map((e) => <MenuRow key={e.id} title={e.name} sub={muscles(e)} onClick={() => { onPick(e.id); close(); }} />)}
          {hidden > 0 && <p className="pt-3 text-xs" style={{ color: 'var(--color-ink-dim)' }}>en nog {hidden} andere. Zoek op naam voor meer.</p>}
          {choices.near.length === 0 && rest.length === 0 && <p className="pt-3 text-xs" style={{ color: 'var(--color-ink-dim)' }}>Niets gevonden.</p>}
        </div>
      )}
    </ForgeSheet>
  );
}

/**
 * The question after "Afronden". Yes is the "Akkoord"; no and closing leave the plan as it is. When nothing fits or
 * it already belongs to the training, the sheet says so and only has "Begrepen".
 */
export function MoreSheet({ question, onYes, onDone }: { question: MoreQuestion; onYes: () => Promise<unknown>; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const text = moreQuestionText(question);
  const canAsk = question.fits.length > 0;
  async function yes(close: () => void) {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    try {
      await withTimeout(onYes(), SAVE_MS);
      close();
    } catch (err) {
      setFailed(err instanceof TimeoutError ? 'Bewaren duurt te lang. Je plan bleef zoals het was. Je training staat in je logboek.' : 'Bewaren lukte niet. Je plan bleef zoals het was. Je training staat in je logboek.');
      setBusy(false);
    }
  }
  return (
    <ForgeSheet title={text.title} sub={text.sub} onClose={onDone}>
      {(close) => (
        <div className="flex flex-col gap-3">
          {text.fullLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.fullLine}</p>}
          {text.planLine && <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.planLine}</p>}
          {failed && <p role="status" className="text-xs leading-snug" style={{ color: 'var(--color-warning)' }}>{failed}</p>}
          {canAsk && !failed ? (
            <div className="flex gap-3">
              <SecondaryButton onClick={close} disabled={busy}>Nee</SecondaryButton>
              <PrimaryButton fullWidth={false} onClick={() => void yes(close)} disabled={busy}>{busy ? 'Bewaren…' : 'Ja'}</PrimaryButton>
            </div>
          ) : (
            <SecondaryButton onClick={close}>{failed ? 'Sluiten' : 'Begrepen'}</SecondaryButton>
          )}
        </div>
      )}
    </ForgeSheet>
  );
}
