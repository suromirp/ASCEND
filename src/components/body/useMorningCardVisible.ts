import { useAppData } from '../../state/AppDataContext';
import { checkInFor } from '../../engine/body/wellbeing';
import { morningFromMinutes, showMorningCardSetting } from '../../engine/settings/overviewSettings';
import { showMorningCard } from '../../engine/body/morningCard';
import { logDay, plannedByIdOf } from '../../engine/history/logDay';
import { todayISO } from '../../utils/dates';

// The day the morning card was answered during this visit: the card then stays, small, so that the choice is visible.
let answeredOn: string | null = null;
export function markMorningAnswered(day: string) {
  answeredOn = day;
}

export function useMorningCardVisible(): boolean {
  const { settings, sessionLogs, plannedSessions } = useAppData();
  const today = todayISO();
  const plannedById = plannedByIdOf(plannedSessions);
  // Answered or just undone during this visit: the card stays, also after noon, so that Ongedaan maken brings the
  // question back instead of making everything disappear.
  if (answeredOn === today && showMorningCardSetting(settings.overviews)) return true;
  return showMorningCard({
    enabled: showMorningCardSetting(settings.overviews),
    minutes: new Date().getHours() * 60 + new Date().getMinutes(),
    fromMinutes: morningFromMinutes(settings.overviews),
    checkIn: checkInFor(today, settings.morningCheckIns),
    trainedToday: sessionLogs.some((l) => logDay(l, plannedById) === today),
  });
}
