// De melding na een maximale hartslag die zich bijstelde naar je bron (I-424 stap 2, besluit
// docs/beslissingen/2026-12-13-drempel-en-max-stellen-zich-bij.md): het oude en het nieuwe getal, de bron en de
// datum, één zin waarom, en één tik Terugzetten. Een rustige kaart onder de missie, zonder mint: het getal is al
// veranderd, hier valt niets te beslissen behalve terug. Blijft staan tot Begrepen of Terugzetten.

import { useState } from 'react';
import { useAppData } from '../state/AppDataContext';
import { ackNotice, maxNotice, undoMaxNotice } from '../engine/sourceAnchors';
import { syncWatchWorkouts } from '../storage/watchWorkouts';
import { todayISO } from '../utils/dates';
import { withTimeout } from '../utils/withTimeout';
import { TextButton } from './TextButton';
import { Card, Eyebrow } from './ui';

const LIMIT_MS = 10_000;

export function HeartAnchorNotice() {
  const { settings, updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const notice = maxNotice(settings);
  if (!notice) return null;
  const save = async (kind: 'undo' | 'seen') => {
    if (busy) return;
    const patch = kind === 'undo' ? undoMaxNotice(settings, notice, todayISO()) : ackNotice(notice);
    if (!patch) {
      setFailed('Terugzetten kan niet: het vorige getal past niet meer bij je drempel. Er is niets veranderd.');
      return;
    }
    setBusy(true);
    setFailed(null);
    try {
      await withTimeout(updateSettings(patch), LIMIT_MS);
      // De workouts op je horloge volgen het getal dat terug is; een fout daar staat in de status van je horloge.
      if (kind === 'undo') void syncWatchWorkouts({ force: true }).catch(() => undefined);
    } catch {
      setFailed(kind === 'undo' ? 'Terugzetten lukte niet. Er is niets veranderd.' : 'Bewaren lukte niet. Probeer het opnieuw.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="flex flex-col gap-2" data-heart-anchor-notice>
      <Eyebrow>{notice.title}</Eyebrow>
      <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{notice.line}</p>
      <p className="text-sm leading-snug" style={{ color: 'var(--color-ink-dim)' }}>{notice.why}</p>
      {failed && <p className="text-sm leading-snug" role="alert" style={{ color: 'var(--color-warning)' }}>{failed}</p>}
      <div className="flex items-center gap-3">
        <TextButton tone="dim" disabled={busy} onClick={() => void save('undo')}>{busy ? 'Bezig…' : 'Terugzetten'}</TextButton>
        <TextButton tone="ink" disabled={busy} onClick={() => void save('seen')}>Begrepen</TextButton>
      </div>
    </Card>
  );
}
