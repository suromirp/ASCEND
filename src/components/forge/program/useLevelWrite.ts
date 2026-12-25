// Writes your level from a sheet, with a time limit. After the limit the write can still end well, so the sheet does
// not claim that nothing changed; the late outcome closes it or says after all that it failed.
import { useCallback, useEffect, useRef, useState } from 'react';
import { LEVEL_SAVE_MS } from '../../../engine/forge/program/levelSheet';
import { useAppData } from '../../../state/AppDataContext';
import { writeLevelChange, type LevelChange } from '../../../storage/forge/strengthLevelWrite';
import { TimeoutError, withTimeout } from '../../../utils/withTimeout';

export type LevelWriteProblem = 'failed' | 'slow' | undefined;

export function useLevelWrite(): { busy: boolean; problem: LevelWriteProblem; write: (change: LevelChange, done: () => void) => Promise<void> } {
  const { updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<LevelWriteProblem>(undefined);
  const live = useRef(true);
  const running = useRef(false);
  // A late outcome of an older write may not close the sheet while a newer one runs.
  const latest = useRef(0);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  const write = useCallback(async (change: LevelChange, done: () => void) => {
    if (running.current) return;
    running.current = true;
    const mine = ++latest.current;
    const current = () => live.current && latest.current === mine;
    setBusy(true);
    setProblem(undefined);
    // The empty patch writes nothing; it makes the screen take over the settings as they are stored now.
    const work = writeLevelChange(change).then(() => updateSettings({}));
    try {
      await withTimeout(work, LEVEL_SAVE_MS);
      if (live.current) done();
    } catch (err) {
      if (!live.current) return;
      if (err instanceof TimeoutError) {
        setProblem('slow');
        work.then(
          () => { if (current()) { setProblem(undefined); done(); } },
          () => { if (current()) setProblem('failed'); },
        );
      } else {
        setProblem('failed');
      }
    } finally {
      running.current = false;
      if (live.current) setBusy(false);
    }
  }, [updateSettings]);

  return { busy, problem, write };
}
