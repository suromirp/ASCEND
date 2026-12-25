// One card at most, the oldest training first. A log is attached to the training only after Akkoord. There is no filled
// mint button here: the one mint accent on Vandaag belongs to the mission.

import { useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { askLine, declinedKey, lapsedLine, linkEyebrow, linkLine } from '../../engine/week/missedTraining';
import type { MissedTrainingState } from './useMissedTraining';
import { useLinkShortTest } from '../running/useLinkShortTest';
import type { PlannedSession } from '../../models/training';
import { todayISO } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';
import { Card, Eyebrow, SecondaryButton } from '../core/ui';
import { TextButton } from '../core/TextButton';

const SAVE_LIMIT_MS = 8000;

export function MissedTrainingCard({ state, onLogNow }: { state: MissedTrainingState; onLogNow: (session: PlannedSession) => void }) {
  const { skipMissed, linkMissedLog, rememberMissed: remember } = useAppData();
  const today = todayISO();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Once the short test has been read, the space of its line stays reserved, for this proposal only.
  const [reservedFor, setReservedFor] = useState<string | null>(null);
  const { item, lapsed, missedSettings } = state;
  // The proposal says it when the link changes which short test of the week counts.
  const shortTest = useLinkShortTest(item?.kind === 'link' ? item.log : undefined, item?.kind === 'link' ? item.session.id : undefined, today);
  if (!item && lapsed) {
    return (
      <Card data-missed-lapsed="">
        <Eyebrow>Vervallen</Eyebrow>
        <p className="mt-1 text-base" style={{ color: 'var(--color-ink)' }}>{lapsedLine(lapsed.kind, lapsed.sessions)}</p>
      </Card>
    );
  }
  if (!item) return null;

  const run = (action: () => Promise<boolean | number>) => {
    setBusy(true);
    setNote(null);
    void withTimeout(action(), SAVE_LIMIT_MS, 'Opslaan')
      .then((done) => {
        if (!done) setNote('Dat lukte niet, de training is intussen veranderd. Kijk even in je week.');
      })
      .catch(() => setNote('Opslaan duurde te lang. Er is niets veranderd; probeer het zo nog eens.'))
      .finally(() => setBusy(false));
  };

  if (item.kind === 'link') {
    // The buttons stay off while the short test is read, so its line never appears above buttons that already work.
    const reading = shortTest.state === 'busy';
    const key = `${item.log.id}|${item.session.id}`;
    if (reading && reservedFor !== key) setReservedFor(key);
    const reserve = reservedFor === key;
    return (
      <Card data-missed={item.session.id}>
        <Eyebrow>{linkEyebrow(item.log)}</Eyebrow>
        <p className="mt-1 text-base" style={{ color: 'var(--color-ink)' }}>{linkLine(item.session, item.template, item.log, today)}</p>
        <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Met Akkoord telt die training als gedaan. Alleen de koppeling is nieuw, de cijfers blijven zoals ze waren.</p>
        {/* The slot keeps the height of three lines, also when the line is short or missing, so the buttons do not
            move. */}
        <div className={reserve ? 'mt-1 min-h-15' : 'mt-1'} data-link-short-test-slot={reserve ? '' : undefined}>
          {shortTest.state === 'line' && <p className="text-sm" data-link-short-test="" style={{ color: 'var(--color-ink)' }}>{shortTest.line}</p>}
          {reading && <p className="text-sm" role="status" data-link-short-test="bezig" style={{ color: 'var(--color-ink-dim)' }}>Even kijken wat dit met je korte test doet.</p>}
        </div>
        <div className="mt-3 flex gap-2">
          <SecondaryButton disabled={busy || reading} onClick={() => remember((m) => ({ ...m, declined: [...m.declined, declinedKey(item.log.id, item.session.id)], declinedOn: { ...m.declinedOn, [declinedKey(item.log.id, item.session.id)]: today } }))}>Liever niet</SecondaryButton>
          <SecondaryButton disabled={busy || reading} onClick={() => run(() => linkMissedLog(item.log.id, item.session.id))}>{busy ? 'Bezig…' : 'Akkoord'}</SecondaryButton>
        </div>
        {note && <p className="mt-2 text-sm" role="status" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>}
      </Card>
    );
  }

  return (
    <Card data-missed={item.session.id}>
      <Eyebrow>Gemist</Eyebrow>
      <p className="mt-1 font-display text-xl" style={{ color: 'var(--color-ink)' }}>Niet gedaan?</p>
      <p className="mt-1 text-base" style={{ color: 'var(--color-ink)' }}>{askLine(item.session, item.template)}</p>
      <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Je hebt hier nog niets voor gelogd. Ging hij niet door, dan komt hij op overgeslagen; verder verandert er niets.</p>
      <div className="mt-3 flex gap-2">
        <SecondaryButton disabled={busy} onClick={() => run(() => skipMissed([item.session.id], 'answer'))}>{busy ? 'Bezig…' : 'Niet gedaan'}</SecondaryButton>
        <SecondaryButton disabled={busy} onClick={() => onLogNow(item.session)}>Toch gedaan</SecondaryButton>
      </div>
      <div className="mt-1 flex justify-end">
        <TextButton tone="dim" disabled={busy} onClick={() => remember((m) => ({ ...m, notNow: [...m.notNow, item.session.id], notNowOn: today }))}>Niet nu</TextButton>
      </div>
      {note && <p className="mt-2 text-sm" role="status" style={{ color: 'var(--color-ink-dim)' }}>{note}</p>}
      {missedSettings.choice === 'auto' && <p className="mt-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Een test, een wedstrijd of iets wat je zelf vastzette gaat nooit vanzelf op overgeslagen.</p>}
    </Card>
  );
}
