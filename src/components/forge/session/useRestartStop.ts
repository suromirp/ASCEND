// Buttons that write a mark for this week and let the training reckon again, such as stopping the calm restart.
// Everything works on what is in the storage now.
// Saving takes a moment. When you tick a set meanwhile, reckoning again must not wipe it, so `started` and
// `onStopped` are only read after saving, from a ref with the state of the last render.
import { useEffect, useRef, useState } from 'react';
import { BLOCK_END_SAVE_FAILED, BLOCK_END_SAVE_SLOW, BLOCK_END_SCREEN_BEHIND } from '../../../engine/planning/blockEnd';
import { lightWeekOn, withLightOff, withPlanWeekOff } from '../../../engine/forge/program/lightWeek';
import { restartStopped } from '../../../engine/forge/program/restartAfterBreak';
import type { StrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettingsShape';
import type { Program } from '../../../models/program';
import { writeLightChange, type ModelChange } from '../../../storage/planning/blockEndWrite';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';

const REFRESH_MS = 8000;

export interface LightStop { restart: boolean; blockId: string; program: Program | null | undefined }

/**
 * Stopping the calm restart, or training through a light week with all your sets.
 * `replan` is false when something was ticked meanwhile; the training then stays as it is.
 */
export function useRestartStop(date: string, started: boolean, onStopped: (replan: boolean) => void, light: LightStop) {
  return useForgeStop(started, (m) => allSetsOn(m, date, light), onStopped);
}

/** The model with all your sets on `date` again: the calm restart stopped, or the light week of that week undone. */
export function allSetsOn(m: StrengthSettings | undefined, date: string, light: LightStop): StrengthSettings {
  const now = new Date().toISOString();
  if (!light.restart) return withLightOff(m, light.blockId, date, now, light.program);
  // Without a running block the row of the plan goes beside the row of the restart.
  const blockId = light.blockId || lightWeekOn(m, date, light.program)?.blockId || '';
  return withPlanWeekOff(restartStopped(m, todayISO(), now, date), blockId, date, now, light.program);
}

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
    // Stored: the training reckons again at once, also when the screen has not taken over the storage yet.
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
