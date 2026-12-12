// ASCEND: "Stoppen met rustig terug" bovenaan de training (Krachtblok-wizard fase 6, R47). Zet de weken van Rustig
// terug vanaf deze week op ongedaan (engine/restartAfterBreak.ts#restartStopped) en laat de training opnieuw rekenen
// met al je sets. Alles draait op wat vers in de opslag staat (storage/blockEndWrite.ts#writeLightChange); de knop
// heeft een tijdsgrens en zegt altijd hoe het afliep.
//
// Het opslaan duurt even. Vink je intussen een set af, dan mag het opnieuw rekenen die set niet wissen: `started` en
// `onStopped` worden daarom pas na het opslaan gelezen, uit een ref met de stand van de laatste tekening (Warden fase 6).
import { useEffect, useRef, useState } from 'react';
import { BLOCK_END_SAVE_FAILED, BLOCK_END_SAVE_SLOW, BLOCK_END_SCREEN_BEHIND } from '../../engine/blockEnd';
import { restartStopped } from '../../engine/restartAfterBreak';
import { writeLightChange, type ModelChange } from '../../storage/blockEndWrite';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

const REFRESH_MS = 8000;

// `onStopped(replan)`: `replan` is false als er intussen iets is afgevinkt; dan blijft de training zoals hij is.
export function useRestartStop(date: string, started: boolean, onStopped: (replan: boolean) => void) {
  return useForgeStop(started, (m) => restartStopped(m, todayISO(), new Date().toISOString(), date), onStopped);
}

// Dezelfde weg voor elke knop die een markering van deze week schrijft en de training opnieuw laat rekenen, zoals
// "Deze week volle volume" tijdens de opbouw van een blok (I-385).
export function useForgeStop(started: boolean, change: ModelChange, onStopped: (replan: boolean) => void) {
  const { updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | undefined>(undefined);
  const alive = useRef(true);
  const latest = useRef({ started, onStopped, change });
  useEffect(() => {
    latest.current = { started, onStopped, change };
  });
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  async function stop() {
    if (busy || latest.current.started) return;
    setBusy(true);
    setNote(undefined);
    try {
      await writeLightChange(latest.current.change);
    } catch (err) {
      if (alive.current) {
        setNote(err instanceof TimeoutError ? BLOCK_END_SAVE_SLOW : BLOCK_END_SAVE_FAILED);
        setBusy(false);
      }
      return;
    }
    // Opgeslagen: de training rekent meteen opnieuw, ook als het scherm de opslag nog niet overnam.
    if (alive.current) latest.current.onStopped(!latest.current.started);
    try {
      await withTimeout<unknown>(updateSettings({}), REFRESH_MS);
    } catch {
      if (alive.current) setNote(BLOCK_END_SCREEN_BEHIND);
    }
    if (alive.current) setBusy(false);
  }

  return { busy, note, stop };
}
