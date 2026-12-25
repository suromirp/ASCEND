// The log itself never changes: the correction is a layer over it, and "Terugzetten" removes that layer.

import { useState } from 'react';
import { shownGymCorrection, staleGymCorrection } from '../../../engine/forge/exercises/gymCorrection';
import { weightsOfLog, type GymChange } from '../../../engine/forge/exercises/gymWeightMove';
import { OTHER_GYM_NAME } from '../../../engine/forge/exercises/gymDevice';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { SessionLog } from '../../../models/training';
import { useAppData } from '../../../state/AppDataContext';
import { correctGymNow, undoGymCorrectionNow } from '../../../storage/forge/gymCorrection';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';
import { Sheet } from '../../settings/Sheet';
import { SheetRow, SheetRows } from '../../core/SheetRows';
import { TextButton } from '../../core/TextButton';
import { GymWeightMoveOffer } from './GymWeightMoveOffer';
import { useGymWeightMove } from './useGymWeightMove';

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
  // Where the training was counted and where it counts now, also for a log you corrected earlier.
  const [change, setChange] = useState<GymChange | undefined>(() => (shown?.wasId ? { fromIds: [shown.wasId], toId: shown.nowId } : undefined));
  const [correctedHere, setCorrectedHere] = useState(false);
  const move = useGymWeightMove(change && { training: weightsOfLog(log), change });

  // Every gym this log counted for while the sheet is open: the weights can still be in each of them.
  function changeTo(toId: string | undefined, back = false): GymChange | undefined {
    const been = [...(change?.fromIds ?? []), change?.toId, log.gymProfileId, nowId];
    const fromIds = [...new Set(been.filter((id): id is string => id !== undefined && id !== toId))];
    return toId !== undefined && fromIds.length > 0 ? { fromIds, toId, ...(back && correctedHere ? { onlyMissing: true } : {}) } : undefined;
  }

  async function run(work: () => Promise<unknown>, okText: (r: unknown) => string, failText: string, next: GymChange | undefined) {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const r = await withTimeout(work(), WRITE_MS);
      setNote(okText(r));
      if (r) {
        setChange(next);
        setCorrectedHere(true);
      }
      refresh();
    } catch (err) {
      setNote(err instanceof TimeoutError ? 'Dit duurt langer dan verwacht. Kijk zo of de sportschool klopt. Zo niet, probeer het nog eens.' : failText);
    } finally {
      setBusy(false);
    }
  }

  const undo = (at: string, back: string) =>
    void run(() => undoGymCorrectionNow(log.id, at), (r) => (r ? `Teruggezet naar ${back}.` : 'Niets terug te zetten. Het log staat al zo.'), 'Terugzetten lukte niet. Er is niets veranderd. Probeer het zo nog eens.', changeTo(log.gymProfileId, true));

  function choose(id: string, name: string) {
    if (id === nowId) return;
    // Back to what the log itself says is an undo, not a new correction.
    if (shown && id === log.gymProfileId) {
      undo(shown.correction.at, name);
      return;
    }
    void run(
      () => correctGymNow(log.id, log.gymProfileId, id, new Date().toISOString()),
      (r) => (r ? `Aangepast naar ${name}. Forge rekent de toestellen van ${name} hiermee.` : 'Niet aangepast: dit log is intussen veranderd. Kijk opnieuw.'),
      'Aanpassen lukte niet. Er is niets veranderd. Probeer het zo nog eens.',
      changeTo(id),
    );
  }

  return (
    <Sheet eyebrow="Sportschool" title="In welke sportschool?" line="Je sets blijven zoals ze zijn. Alleen waar ze meetellen verandert: de gewichten en het voorschrift van die sportschool." onClose={onClose}>
      <div className="flex flex-col gap-3 pb-4">
        {note && <p className="text-sm" role="status" style={{ color: 'var(--color-ink)' }}>{note}</p>}
        {move && <GymWeightMoveOffer move={move} />}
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
            <SheetRow key={p.id} title={p.name} disabled={busy} sub={p.id === nowId ? 'Staat er nu' : undefined} onClick={() => choose(p.id, p.name)} />
          ))}
        </SheetRows>
        <p className="text-xs leading-snug" style={{ color: 'var(--color-ink-dim)' }}>Het kan altijd terug. Voor een toestel telt dit log dan weer mee waar het eerst bij hoorde.</p>
      </div>
    </Sheet>
  );
}
