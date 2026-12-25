import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { useRecoveryMetrics } from '../../state/useRecoveryMetrics';
import { illnessSign } from '../../engine/body/illnessSigns';
import { activeIllness } from '../../engine/body/illness';
import { affectedMorning } from '../../engine/planning/influence';
import { ignoredNightDates, judgmentsInUse } from '../../engine/body/shortNight';
import { MetaRepo } from '../../storage/core/database';
import { todayISO } from '../../utils/dates';

const SEEN_KEY = 'illnessSignSeen';
interface Seen { goodFrom?: string; notNowOn?: string }

/** The state of the card, apart from where it stands: `shown` says whether it is there. */
export function useIllnessSign() {
  const { settings } = useAppData();
  const metrics = useRecoveryMetrics();
  const today = todayISO();
  const [seen, setSeen] = useState<Seen | null>(null);
  useEffect(() => {
    let alive = true;
    void MetaRepo.get<Seen>(SEEN_KEY).then((s) => alive && setSeen(s ?? {})).catch(() => alive && setSeen({}));
    return () => {
      alive = false;
    };
  }, []);

  const off = settings.illnessSigns === false;
  const ill = !!activeIllness(settings.illnessEpisodes);
  const explained = useMemo(() => new Set((settings.influences ?? []).filter((e) => e.reasons.length > 0 || e.excludeHeartRate).map(affectedMorning)), [settings.influences]);
  // The HRV of a night marked as "Niet goed gemeten" does not count.
  const judgments = judgmentsInUse(settings);
  const ignoredNights = useMemo(() => ignoredNightDates(judgments, metrics), [judgments, metrics]);
  const oneMorning = settings.illnessSignsOneMorning !== false;
  const sign = useMemo(() => (off ? undefined : illnessSign({ today, metrics, explained, ignoredNights, ill, oneMorning })), [off, today, metrics, explained, ignoredNights, ill, oneMorning]);
  const shown = !!sign && !!seen && seen.goodFrom !== sign.from && seen.notNowOn !== today;
  const remember = (next: Seen) => {
    setSeen(next);
    void MetaRepo.set(SEEN_KEY, next).catch(() => undefined);
  };
  return { shown, sign, seen, today, remember };
}

export type IllnessSignState = ReturnType<typeof useIllnessSign>;
