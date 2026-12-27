// The proposal "Maak hem langer en rijd" under the advice line of the Briefing.
// engine/route/longerForDrive.ts decides whether it shows and what it says. Akkoord goes through
// commitPlanChange; "Liever niet" is remembered per training in the settings.

import { useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { longerForDriveProposal, longerForDriveText, withLongerDecline, type LongerForDriveOffer } from '../../engine/route/longerForDrive';
import type { PlaceAdvice } from '../../engine/route/placeAdvice';
import { makeId } from '../../utils/id';
import { withTimeout } from '../../utils/withTimeout';
import { OfferTile } from '../today/briefing/PanelParts';

// Saving waits at most this long, then shows an outcome.
const SAVE_MS = 8000;

const LONGER_TEXT = {
  accept: 'Akkoord',
  decline: 'Liever niet',
  failed: 'Het opslaan lukte niet. Probeer het nog eens.',
  kept: (minutes: number) => `Begrepen, hij blijft ${minutes} minuten.`,
  title: 'Langer voor de rit',
} as const;

// The line after "Liever niet" lives in the Briefing itself (onKept): once the choice is saved
// the offer and this block disappear.
export function LongerKeptLine({ minutes }: { minutes: number }) {
  return <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{LONGER_TEXT.kept(minutes)}</p>;
}

export function LongerForDriveBlock({ offer, advice, onKept }: { offer: LongerForDriveOffer; advice: PlaceAdvice; onKept: (minutes: number) => void }) {
  const { commitPlanChange, updateSettings, settings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const text = longerForDriveText(offer, advice);

  async function answer(choice: 'accept' | 'decline') {
    setBusy(true);
    setFailed(false);
    try {
      if (choice === 'accept') {
        const ok = await withTimeout(commitPlanChange(longerForDriveProposal(offer, new Date().toISOString(), makeId('planchange')), LONGER_TEXT.title), SAVE_MS);
        if (!ok) setFailed(true);
      } else {
        // Once saved the offer is gone and so is this block; the Briefing keeps the line
        // "Begrepen" (onKept). On failure the block stays with the error line.
        await withTimeout(updateSettings({ routeLongerDeclined: withLongerDecline(settings.routeLongerDeclined, offer.sessionId) }), SAVE_MS);
        onKept(offer.fromMinutes);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <OfferTile
      name="langer-voor-de-rit"
      icon="auto"
      title={LONGER_TEXT.title}
      decline={LONGER_TEXT.decline}
      accept={LONGER_TEXT.accept}
      busy={busy}
      problem={failed ? LONGER_TEXT.failed : null}
      onDecline={() => void answer('decline')}
      onAccept={() => void answer('accept')}
    >
      <p style={{ color: 'var(--color-ink)' }}>{text.line}</p>
      {text.key && <p>{text.key}</p>}
      <p>{text.sub}</p>
    </OfferTile>
  );
}
