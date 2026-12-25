// Reads what the watch gave, without what you switched off and without the nights you marked "Niet goed gemeten".

import { useMemo } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { useRecoveryMetrics } from '../../../state/useRecoveryMetrics';
import { ignoredNightDates, judgmentsInUse } from '../../../engine/body/shortNight';
import { resolveSleepNeed, sleepPattern, shortSleepNow, sleepPatternOn, type SleepPattern } from '../../../engine/body/sleepPattern';
import { todayISO } from '../../../utils/dates';

/** `asOf`: up to and including this day, by default today. Undefined when the setting is off. */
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

/**
 * Whether a short night is behind you, also when "Slaap als patroon" is off: the sentences about the gap to your goal
 * time are silent then.
 */
export function useShortSleepNow(): boolean {
  const { settings } = useAppData();
  const metrics = useRecoveryMetrics();
  const need = resolveSleepNeed(settings.sleepNeedMinutes);
  const judgments = judgmentsInUse(settings);
  const today = todayISO();
  return useMemo(() => shortSleepNow(sleepPattern({ metrics, today, ignored: ignoredNightDates(judgments, metrics), needMinutes: need })), [metrics, today, judgments, need]);
}
