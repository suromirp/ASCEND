import { useCallback, useEffect, useState } from 'react';
import { addSkillGoal, loadSkillGoals, recordSkillSteps, removeSkillGoal } from '../../../storage/goals/skillGoals';
import type { SessionLog } from '../../../models/training';
import type { SkillGoal, SkillGoalStore } from '../../../models/skillGoals';
import { withTimeout } from '../../../utils/withTimeout';

// When the logs change, the steps you reached since then are added; nothing is ever taken away. Every write has a
// time limit, so that a button never keeps waiting.
const WRITE_MS = 5000;
const EMPTY: SkillGoalStore = { goals: [], progress: [] };

export function useSkillGoals(logs: readonly SessionLog[], today: string, enabled: boolean) {
  const [store, setStore] = useState<SkillGoalStore>(EMPTY);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    withTimeout(recordSkillSteps(logs, today), WRITE_MS)
      .catch(() => loadSkillGoals())
      .then((s) => { if (live) setStore(s); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [logs, today, enabled]);

  // After an error or a time-out the write can still finish, so read the storage again to show what is there.
  const reload = useCallback(() => { void loadSkillGoals().then(setStore).catch(() => undefined); }, []);
  const write = useCallback(async (work: Promise<SkillGoalStore>) => {
    try {
      setStore(await withTimeout(work, WRITE_MS));
    } catch (err) {
      reload();
      void work.then(reload, () => undefined);
      throw err;
    }
  }, [reload]);
  const add = useCallback((goal: SkillGoal) => write(addSkillGoal(goal, logs, today)), [write, logs, today]);
  const remove = useCallback((id: string) => write(removeSkillGoal(id, new Date().toISOString())), [write]);

  return { store, add, remove };
}
