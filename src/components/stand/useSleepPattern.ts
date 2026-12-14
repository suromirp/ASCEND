// ASCEND: slaap als patroon voor Je stand en de weekterugblik (engine/sleepPattern.ts, I-433). Leest alleen: wat het
// horloge gaf (zonder wat je uitzette), zonder de nachten die je Niet goed gemeten noemde.

import { useMemo } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useRecoveryMetrics } from '../useRecoveryMetrics';
import { ignoredNightDates, judgmentsInUse } from '../../engine/shortNight';
import { resolveSleepNeed, sleepPattern, sleepPatternOn, type SleepPattern } from '../../engine/sleepPattern';
import { todayISO } from '../../utils/dates';

// `asOf`: tot en met deze dag (de weekterugblik van een afgelopen week); standaard vandaag. undefined als Slaap als
// patroon uit staat.
export function useSleepPattern(asOf?: string): SleepPattern | undefined {
  const { settings } = useAppData();
  const metrics = useRecoveryMetrics();
  const on = sleepPatternOn(settings);
  const need = resolveSleepNeed(settings.sleepNeedMinutes);
  const judgments = judgmentsInUse(settings);
  const today = todayISO();
  const day = asOf && asOf < today ? asOf : today;
  return useMemo(
    () => (on ? sleepPattern({ metrics, today: day, ignored: ignoredNightDates(judgments, metrics), needMinutes: need }) : undefined),
    [on, metrics, day, judgments, need],
  );
}
