// ASCEND: de gehaalde krachtmijlpalen voor de schermen (Krachtblok-wizard fase 4). Leest de lijst, zoekt wat je logs nu
// halen en nog niet in de lijst staat, en schrijft dat erbij (storage/strengthMilestones.ts, alleen toevoegen). Zo komen
// mijlpalen uit oude logs na een import of de eerste keer openen, en gaan de treden tellen zodra je figuur bekend is of
// je gewicht erbij staat (R34a, R36): zonder melding per stuk. Een tijdsgrens en een zichtbare uitkomst: nooit eindeloos
// laden.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { milestoneInputFrom } from '../../engine/milestonesSheet';
import type { StrengthMilestoneRow } from '../../models/strengthMilestone';
import { loadStrengthMilestones, recordStrengthMilestones } from '../../storage/strengthMilestones';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';

export const MILESTONES_LIMIT_MS = 8000;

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
    withTimeout(recordStrengthMilestones(input).then((r) => r.store.rows), MILESTONES_LIMIT_MS)
      .catch(() => withTimeout(loadStrengthMilestones().then((s) => s.rows), MILESTONES_LIMIT_MS))
      .then(
        (rows) => { if (live) setState({ phase: 'ready', rows }); },
        () => { if (live) setState((s) => (s.phase === 'ready' ? s : { phase: 'failed' })); },
      );
    return () => { live = false; };
  }, [input, loading, attempt]);

  // Opnieuw proberen toont meteen weer de laadstand; een tweede ronde door een ander gewicht laat wat er staat staan.
  const retry = useCallback(() => { setState({ phase: 'loading' }); setAttempt((n) => n + 1); }, []);
  return { state, retry };
}
