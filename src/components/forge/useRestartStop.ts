// ASCEND: "Stoppen met rustig terug" bovenaan de training (Krachtblok-wizard fase 6, R47). Zet de weken van Rustig
// terug vanaf deze week op ongedaan (engine/restartAfterBreak.ts#restartStopped) en laat de training opnieuw rekenen
// met al je sets. Alles draait op wat vers in de opslag staat (storage/blockEndWrite.ts#writeLightChange); de knop
// heeft een tijdsgrens en zegt altijd hoe het afliep.
import { useEffect, useRef, useState } from 'react';
import { BLOCK_END_SAVE_FAILED, BLOCK_END_SAVE_SLOW, BLOCK_END_SCREEN_BEHIND } from '../../engine/blockEnd';
import { restartStopped } from '../../engine/restartAfterBreak';
import { writeLightChange } from '../../storage/blockEndWrite';
import { useAppData } from '../../state/AppDataContext';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

const REFRESH_MS = 8000;

export function useRestartStop(date: string, onStopped: () => void) {
  const { updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | undefined>(undefined);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  async function stop() {
    if (busy) return;
    setBusy(true);
    setNote(undefined);
    try {
      await writeLightChange((m) => restartStopped(m, date, new Date().toISOString()));
    } catch (err) {
      if (alive.current) {
        setNote(err instanceof TimeoutError ? BLOCK_END_SAVE_SLOW : BLOCK_END_SAVE_FAILED);
        setBusy(false);
      }
      return;
    }
    // Opgeslagen: de training rekent meteen opnieuw, ook als het scherm de opslag nog niet overnam.
    if (alive.current) onStopped();
    try {
      await withTimeout<unknown>(updateSettings({}), REFRESH_MS);
    } catch {
      if (alive.current) setNote(BLOCK_END_SCREEN_BEHIND);
    }
    if (alive.current) setBusy(false);
  }

  return { busy, note, stop };
}
