// The public holidays for a screen: reads what is there, fetches only what is missing (once a year per country,
// in December also the next) and passes on the outcome so a failure is visible. With "Feestdagen voorstellen"
// off, nothing is asked. A retry has the same time limit (storage/week/publicHolidays.ts#HOLIDAYS_LIMIT_MS).

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppSettings } from '../storage/core/database';
import { emptyDays, type EmptyDayKind } from '../engine/week/emptyDay';
import { refreshPublicHolidays, type HolidayRefresh } from '../storage/week/publicHolidays';
import { quietHolidays, resolveHolidayCountry, resolveHolidayOffers } from '../engine/week/publicHolidays';

export interface PublicHolidaysState extends HolidayRefresh {
  enabled: boolean;
  country: string;
  // An attempt for this choice is running.
  busy: boolean;
  retry: () => void;
}

export function usePublicHolidays(settings: Pick<AppSettings, 'publicHolidayOffers' | 'publicHolidayCountry'>): PublicHolidaysState {
  const enabled = resolveHolidayOffers(settings.publicHolidayOffers);
  const country = resolveHolidayCountry(settings.publicHolidayCountry);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ choice: string; attempt: number; refresh: HolidayRefresh } | null>(null);
  const choice = `${enabled ? 'on' : 'off'}:${country}`;

  useEffect(() => {
    let live = true;
    void refreshPublicHolidays({ enabled, country }).then((refresh) => {
      if (live) setResult({ choice: `${enabled ? 'on' : 'off'}:${country}`, attempt, refresh });
    });
    return () => { live = false; };
  }, [enabled, country, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // What belonged to another country or a switched-off setting no longer counts; during a retry the previous outcome
  // of the same choice stays.
  const mine = result && result.choice === choice ? result : null;
  const shown: HolidayRefresh = !enabled ? { status: 'off', holidays: [] } : mine ? mine.refresh : { status: 'ready', holidays: [] };
  return { ...shown, enabled, country, busy: enabled && (!mine || mine.attempt !== attempt), retry };
}

/** What an empty day is, with the public holidays in it: one reader for the strip on Vandaag and the week review. */
export function useEmptyDays(settings: Pick<AppSettings, 'publicHolidayOffers' | 'publicHolidayCountry' | 'leavePeriods' | 'illnessEpisodes'>, today: string): (date: string) => EmptyDayKind {
  const { holidays, country, enabled } = usePublicHolidays(settings);
  const { leavePeriods: leave, illnessEpisodes: illness } = settings;
  return useMemo(() => emptyDays({ today, leave, illness, holidays: quietHolidays({ holidays, country, periods: leave ?? [], enabled }) }), [today, leave, illness, holidays, country, enabled]);
}
