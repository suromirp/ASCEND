// ASCEND: je niveau schrijven vanuit een blad (Je niveau, het voorstel), met een tijdsgrens en een eerlijke uitkomst
// (Warden fase 4, punten C en D). Het schrijven gaat via storage/strengthLevelWrite.ts: vers gelezen, alleen erbij.
// Na de grens zegt het blad niet dat er niets veranderde, want het schrijven kan nog klaar komen; komt het alsnog,
// dan gaat het blad dicht of staat er alsnog dat het niet lukte.
import { useCallback, useEffect, useRef, useState } from 'react';
import { LEVEL_SAVE_MS } from '../../engine/levelSheet';
import { useAppData } from '../../state/AppDataContext';
import { writeLevelChange, type LevelChange } from '../../storage/strengthLevelWrite';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

export type LevelWriteProblem = 'failed' | 'slow' | undefined;

export function useLevelWrite(): { busy: boolean; problem: LevelWriteProblem; write: (change: LevelChange, done: () => void) => Promise<void> } {
  const { updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<LevelWriteProblem>(undefined);
  const live = useRef(true);
  const running = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  const write = useCallback(async (change: LevelChange, done: () => void) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(undefined);
    // Het scherm neemt de instellingen over zoals ze nu in de opslag staan; de lege patch schrijft niets anders.
    const work = writeLevelChange(change).then(() => updateSettings({}));
    try {
      await withTimeout(work, LEVEL_SAVE_MS);
      if (live.current) done();
    } catch (err) {
      if (!live.current) return;
      if (err instanceof TimeoutError) {
        setProblem('slow');
        work.then(
          () => { if (live.current) { setProblem(undefined); done(); } },
          () => { if (live.current) setProblem('failed'); },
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
