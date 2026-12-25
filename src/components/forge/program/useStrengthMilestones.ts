// The strength milestones you reached, for the screens. It also adds what your logs reach now and the list does not
// have yet, without a message per item: that is how milestones from old logs appear after an import, and once your
// figure or weight is known.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { milestoneInputFrom } from '../../../engine/forge/program/milestonesSheet';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import { loadStrengthMilestones, recordStrengthMilestones } from '../../../storage/forge/strengthMilestones';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';
import { withTimeout } from '../../../utils/withTimeout';

const MILESTONES_LIMIT_MS = 8000;

// One round for all screens that look at the same time: the same logs, settings, blocks and day give the same
// promise, so the history is not calculated again per screen.
type ShareKey = readonly unknown[];
let shared: { key: ShareKey; rows: Promise<StrengthMilestoneRow[]> } | undefined;

function sharedMilestoneRows(key: ShareKey, input: Parameters<typeof recordStrengthMilestones>[0]): Promise<StrengthMilestoneRow[]> {
  if (shared && shared.key.length === key.length && shared.key.every((k, i) => k === key[i])) return shared.rows;
  // A failed round is not shared, also not when the stored list stands in for it: the next one tries again.
  const rows = withTimeout(recordStrengthMilestones(input).then((r) => r.store.rows), MILESTONES_LIMIT_MS).catch(() => {
    if (shared === mine) shared = undefined;
    return withTimeout(loadStrengthMilestones().then((s) => s.rows), MILESTONES_LIMIT_MS);
  });
  const mine = { key, rows };
  shared = mine;
  return rows;
}

export const forgetSharedMilestoneRows = (): void => { shared = undefined; };

export type MilestonesState =
  | { phase: 'loading' }
  | { phase: 'failed' }
  | { phase: 'ready'; rows: StrengthMilestoneRow[] };

export function useStrengthMilestones(): { state: MilestonesState; retry: () => void } {
  const { sessionLogs, settings, strengthProgramStrategies, loading } = useAppData();
  const today = todayISO();
  const input = useMemo(
    () => milestoneInputFrom({ logs: sessionLogs, settings, strategies: strengthProgramStrategies, today }),
    [sessionLogs, settings, strengthProgramStrategies, today],
  );
  const [state, setState] = useState<MilestonesState>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (loading) return;
    let live = true;
    sharedMilestoneRows([sessionLogs, settings, strengthProgramStrategies, today, attempt], input)
      .then(
        (rows) => { if (live) setState({ phase: 'ready', rows }); },
        () => { if (live) setState((s) => (s.phase === 'ready' ? s : { phase: 'failed' })); },
      );
    return () => { live = false; };
  }, [input, loading, attempt, sessionLogs, settings, strengthProgramStrategies, today]);

  // Opnieuw proberen shows the loading state at once; a second round because of another weight keeps what is on the
  // screen.
  const retry = useCallback(() => { forgetSharedMilestoneRows(); setState({ phase: 'loading' }); setAttempt((n) => n + 1); }, []);
  return { state, retry };
}
