// ASCEND: "Sportschool wijzigen" op een krachtlog (I-415, engine/gymCorrection.ts,
// docs/beslissingen/2026-12-13-sportschool-van-een-log-corrigeren.md). Je kiest in welke sportschool je echt trainde. Het log
// zelf verandert niet; de correctie ligt erover en Terugzetten haalt haar weer weg. Schrijven heeft een grens in tijd
// en een zichtbare uitkomst.

import { useState } from 'react';
import { shownGymCorrection, staleGymCorrection } from '../engine/gymCorrection';
import { OTHER_GYM_NAME } from '../engine/gymDevice';
import { resolveStrengthSettings } from '../engine/strengthSettings';
import type { SessionLog } from '../models/training';
import { useAppData } from '../state/AppDataContext';
import { correctGymNow, undoGymCorrectionNow } from '../storage/gymCorrection';
import { TimeoutError, withTimeout } from '../utils/withTimeout';
import { Sheet } from './settings/Sheet';
import { SheetRow, SheetRows } from './SheetRows';
import { TextButton } from './TextButton';

const WRITE_MS = 15_000;

export function GymCorrectionSheet({ log, onClose }: { log: SessionLog; onClose: () => void }) {
  const { settings, refresh } = useAppData();
  const profiles = resolveStrengthSettings(settings.strengthModel).profiles;
  const nameOf = (id: string | undefined): string => (id === undefined ? 'Niet bekend' : (profiles.find((p) => p.id === id)?.name ?? OTHER_GYM_NAME));
  const shown = shownGymCorrection(log);
  const stale = staleGymCorrection(log);
  const nowId = shown?.nowId ?? log.gymProfileId;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function run(work: () => Promise<unknown>, okText: (r: unknown) => string, failText: string) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const r = await withTimeout(work(), WRITE_MS);
      setNote(okText(r));
      refresh();
    } catch (err) {
      setNote(err instanceof TimeoutError ? 'Dit duurt langer dan verwacht. Kijk zo of de sportschool klopt. Zo niet, probeer het nog eens.' : failText);
    } finally {
      setBusy(false);
    }
  }

  const undo = (at: string, back: string) =>
    void run(() => undoGymCorrectionNow(log.id, at), (r) => (r ? `Teruggezet naar ${back}.` : 'Niets terug te zetten. Het log staat al zo.'), 'Terugzetten lukte niet. Er is niets veranderd. Probeer het zo nog eens.');

  function choose(id: string, name: string) {
    if (id === nowId) return;
    // Terug naar wat het log zelf zegt is geen nieuwe correctie maar terugzetten.
    if (shown && id === log.gymProfileId) {
      undo(shown.correction.at, name);
      return;
    }
    void run(
      () => correctGymNow(log.id, log.gymProfileId, id, new Date().toISOString()),
      (r) => (r ? `Aangepast naar ${name}. Forge rekent de toestellen van ${name} hiermee.` : 'Niet aangepast: dit log is intussen veranderd. Kijk opnieuw.'),
      'Aanpassen lukte niet. Er is niets veranderd. Probeer het zo nog eens.',
    );
  }

  return (
    <Sheet eyebrow="Sportschool" title="In welke sportschool?" line="Je sets blijven zoals ze zijn. Alleen waar ze meetellen verandert: de gewichten en het voorschrift van die sportschool." onClose={onClose}>
      <div className="flex flex-col gap-3 pb-4">
        {note && <p className="text-sm" role="status" style={{ color: 'var(--color-ink)' }}>{note}</p>}
        {shown && (
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 text-xs" style={{ color: 'var(--color-ink-dim)' }}>In het log stond {nameOf(shown.wasId)}.</span>
            <TextButton disabled={busy} aria-label={`Terugzetten naar ${nameOf(shown.wasId)}`} onClick={() => undo(shown.correction.at, nameOf(shown.wasId))}>Terugzetten</TextButton>
          </div>
        )}
        {stale && (
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 text-xs" style={{ color: 'var(--color-ink-dim)' }}>Een eerdere aanpassing naar {nameOf(stale.nowGymProfileId)} geldt niet meer: het log is intussen veranderd.</span>
            <TextButton disabled={busy} aria-label="Oude aanpassing terugzetten" onClick={() => undo(stale.at, nameOf(log.gymProfileId))}>Terugzetten</TextButton>
          </div>
        )}
        <SheetRows label="Sportscholen">
          {profiles.map((p) => (
            <SheetRow key={p.id} title={p.name} sub={p.id === nowId ? 'Staat er nu' : undefined} onClick={() => choose(p.id, p.name)} />
          ))}
        </SheetRows>
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Het kan altijd terug. Voor een toestel telt dit log dan weer mee waar het eerst bij hoorde.</p>
      </div>
    </Sheet>
  );
}
