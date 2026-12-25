// Fetches only for a trip or long outdoor training today or tomorrow, with a place, while
// online. Without an answer Today stays as it was.

import { useEffect, useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { warningLines, warningTargets, type WarningTarget } from '../../engine/weather/weatherWarnings';
import { avalancheLine, avalancheTarget, type AvalancheTarget } from '../../engine/route/avalanche';
import { weatherFollowsLocation } from '../../engine/settings/locationSetting';
import { refreshWarningForecast } from '../../storage/weather/weatherWarnings';
import { refreshAvalancheLevel } from '../../storage/route/avalanche';
import { todayISO } from '../../utils/dates';

export interface WeatherWarningsState {
  lines: string[];
  avalanche?: string;
  // A trip in the snow without a bulletin: the card says so instead of staying silent.
  avalancheMissing?: boolean;
  // When the oldest forecast in use was fetched, for the "updated at" label.
  fetchedAt?: string;
  shown: boolean;
}

export function useWeatherWarnings(): WeatherWarningsState {
  const { leavePeriods, plannedSessions, sessionLogs, templateById, settings } = useAppData();
  const today = todayISO();
  const follows = weatherFollowsLocation(settings);
  const place = settings.homeLocation;
  const warningsOn = settings.weatherWarnings !== false;
  const avalancheOn = settings.avalancheBulletin !== false;

  const targets = useMemo<WarningTarget[]>(
    () => (warningsOn ? warningTargets({ periods: leavePeriods, sessions: plannedSessions, logs: sessionLogs, templateById, today, weatherPlace: place, followsLocation: follows }) : []),
    [warningsOn, leavePeriods, plannedSessions, sessionLogs, templateById, today, place, follows],
  );
  const snow = useMemo<AvalancheTarget | undefined>(() => (avalancheOn ? avalancheTarget(leavePeriods, today, place, follows) : undefined), [avalancheOn, leavePeriods, today, place, follows]);
  // A stable key, so fetching only repeats when the target or place really changes.
  const key = JSON.stringify([targets, snow ?? null]);

  const [state, setState] = useState<{ key: string; lines: string[]; avalanche?: string; avalancheMissing?: boolean; fetchedAt?: string }>({ key: '', lines: [] });
  useEffect(() => {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const [wanted, snowTarget] = JSON.parse(key) as [WarningTarget[], AvalancheTarget | null];
    if (offline || (wanted.length === 0 && !snowTarget)) return;
    let alive = true;
    void (async () => {
      const lines: string[] = [];
      let fetchedAt: string | undefined;
      for (const t of wanted) {
        const f = await refreshWarningForecast(t.place);
        if (f && (!fetchedAt || f.fetchedAt < fetchedAt)) fetchedAt = f.fetchedAt;
        lines.push(...warningLines(f, t, new Date()));
      }
      const avalanche = snowTarget ? avalancheLine(await refreshAvalancheLevel(snowTarget.place, snowTarget.date), snowTarget) : undefined;
      const avalancheMissing = !!snowTarget && !avalanche;
      if (alive) setState({ key, lines, ...(avalanche ? { avalanche } : {}), ...(avalancheMissing ? { avalancheMissing } : {}), ...(lines.length > 0 && fetchedAt ? { fetchedAt } : {}) });
    })();
    return () => {
      alive = false;
    };
  }, [key]);

  // An answer for another target no longer counts: better nothing for a moment than the wrong
  // day.
  if (state.key !== key) return { lines: [], shown: false };
  return { lines: state.lines, avalanche: state.avalanche, avalancheMissing: state.avalancheMissing, fetchedAt: state.fetchedAt, shown: state.lines.length > 0 || !!state.avalanche || !!state.avalancheMissing };
}
