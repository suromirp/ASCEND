// Only a fact: the planning does not change because of it. "Begrepen" hides it for this weekday until the pattern shows
// up again after eight weeks.

import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { weekdayPattern } from '../../engine/week/weekdayPattern';
import { leaveDays } from '../../engine/week/leave';
import { isIllnessDay } from '../../engine/body/illness';
import { isTaperDay, raceDatesOf } from '../../engine/goals/raceWindow';
import { signalOn } from '../../engine/settings/signalSettings';
import { MetaRepo } from '../../storage/core/database';
import { addDays, todayISO } from '../../utils/dates';
import { TextButton } from '../core/TextButton';
import { useMergedGuests } from '../history/useMergedGuests';

const SEEN_KEY = 'weekdayPatternSeen';
interface Seen { weekday: number; on: string }

export function WeekdayPatternLine() {
  const { plannedSessions, sessionLogs, settings, templateById } = useAppData();
  const today = todayISO();
  const merged = useMergedGuests();
  const [seen, setSeen] = useState<Seen | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void MetaRepo.get<Seen>(SEEN_KEY).then((s) => alive && setSeen(s ?? null)).catch(() => alive && setSeen(null));
    return () => {
      alive = false;
    };
  }, []);
  const on = signalOn(settings, 'weekdayPattern');
  const pattern = useMemo(() => {
    if (!on) return undefined;
    const excludedDays = new Set(leaveDays(settings.leavePeriods).keys());
    // Days of illness and of a taper that was already planned say nothing about the weekday.
    const races = raceDatesOf(plannedSessions, templateById);
    for (let d = addDays(today, -56); d < today; d = addDays(d, 1)) if (isIllnessDay(d, settings.illnessEpisodes, today) || isTaperDay(d, races, today)) excludedDays.add(d);
    return weekdayPattern({ today, planned: plannedSessions, logs: sessionLogs, excludedDays, merged, isRest: (s) => templateById.get(s.templateId)?.type === 'recovery' });
  }, [on, today, plannedSessions, sessionLogs, settings.leavePeriods, settings.illnessEpisodes, templateById, merged]);

  if (!pattern || seen === undefined) return null;
  if (seen && seen.weekday === pattern.weekday && seen.on > addDays(today, -56)) return null;
  return (
    <div className="flex items-start gap-2 px-1 text-sm" style={{ color: 'var(--color-ink-dim)' }}>
      <p className="min-w-0 flex-1 py-3">{pattern.text}</p>
      <TextButton tone="dim" onClick={() => {
        const next = { weekday: pattern.weekday, on: today };
        setSeen(next);
        void MetaRepo.set(SEEN_KEY, next).catch(() => undefined);
      }}>Begrepen</TextButton>
    </div>
  );
}
