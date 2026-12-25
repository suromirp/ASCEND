// "Benen B vandaag, een dag na je voetbal. Een dag later?" A quiet card below the mission: the filled mint button
// stays on the mission card, so Akkoord is outlined here. Only Akkoord moves the training, with undo as for any
// proposal. Liever niet does not ask again for this cause.

import { useState } from 'react';
import { TextButton } from '../../core/TextButton';
import { Card, SecondaryButton } from '../../core/ui';
import { SPORT_REST_FAILED, useSportRestToday } from './useSportRest';
import { PROPOSAL_LINE } from '../../../data/proposalLine';

export function SportRestOfferCard() {
  const { offer, answer } = useSportRestToday();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<'accepted' | 'declined' | null>(null);
  if (!offer) return null;
  const tap = async (choice: 'accepted' | 'declined') => {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    try {
      await answer(choice);
    } catch (err) {
      console.error('Het voorstel na een sport kon niet worden beantwoord:', err);
      setFailed(choice);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="flex flex-col gap-3" data-sport-rest-offer>
      <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{offer.line}</p>
      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{PROPOSAL_LINE}</p>
      {failed && (
        <div className="flex flex-col" role="status">
          <p className="text-sm leading-snug" style={{ color: 'var(--color-warning)' }}>{SPORT_REST_FAILED}</p>
          <TextButton disabled={busy} onClick={() => void tap(failed)}>Opnieuw proberen</TextButton>
        </div>
      )}
      <div className="flex items-center gap-3">
        <TextButton tone="dim" disabled={busy} onClick={() => void tap('declined')}>Liever niet</TextButton>
        <SecondaryButton disabled={busy} onClick={() => void tap('accepted')}>{busy ? 'Bezig…' : 'Akkoord'}</SecondaryButton>
      </div>
    </Card>
  );
}
