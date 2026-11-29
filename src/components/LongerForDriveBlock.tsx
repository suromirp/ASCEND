// ASCEND: het voorstel Maak hem langer en rijd (I-185) onder de adviesregel in de Briefing. Rekent niets: of het er
// staat en wat het schrijft komt uit engine/longerForDrive.ts. Akkoord gaat via commitPlanChange (met Ongedaan
// maken); Liever niet onthoudt de keuze per training in de instellingen. Ontwerp: docs/visie/Ontwerp langer en rijd.md.

import { useState } from 'react';
import { useAppData } from '../state/AppDataContext';
import { longerForDriveProposal, longerForDriveText, withLongerDecline, type LongerForDriveOffer } from '../engine/longerForDrive';
import type { PlaceAdvice } from '../engine/placeAdvice';
import { makeId } from '../utils/id';
import { withTimeout } from '../utils/withTimeout';
import { TextButton } from './TextButton';

// Opslaan wacht hoogstens zo lang; daarna een zichtbare uitkomst.
const SAVE_MS = 8000;

const LONGER_TEXT = {
  accept: 'Akkoord',
  decline: 'Liever niet',
  failed: 'Het opslaan lukte niet. Probeer het nog eens.',
  kept: (minutes: number) => `Begrepen, hij blijft ${minutes} minuten.`,
  title: 'Langer voor de rit',
} as const;

// De regel na Liever niet. Staat in de Briefing zelf (onKept), want met de keuze bewaard verdwijnt het aanbod en dit blok.
export function LongerKeptLine({ minutes }: { minutes: number }) {
  return <p role="status" className="mt-2 text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{LONGER_TEXT.kept(minutes)}</p>;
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
        // Bewaard is het aanbod weg en dit blok ook; de Briefing houdt de regel Begrepen (onKept). Mislukt het, dan blijft het blok met de foutregel.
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
    <div className="mt-2 flex flex-col" role="group" aria-label={LONGER_TEXT.title} data-longer-for-drive="">
      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>{text.line}</p>
      {text.key && <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.key}</p>}
      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{text.sub}</p>
      {failed && <p role="status" className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{LONGER_TEXT.failed}</p>}
      <div className="flex gap-4">
        <TextButton tone="ink" disabled={busy} onClick={() => void answer('accept')}>{LONGER_TEXT.accept}</TextButton>
        <TextButton tone="dim" disabled={busy} onClick={() => void answer('decline')}>{LONGER_TEXT.decline}</TextButton>
      </div>
    </div>
  );
}
