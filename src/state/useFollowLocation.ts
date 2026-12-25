// The hook for "Weer volgt je locatie": on opening and on return to the front it updates the place "Mijn locatie".
// What may happen is in engine/weather/weatherLocation.ts, the doing in storage/weather/weatherLocation.ts (never
// a dialog, at most once an hour). Used once, by AppDataProvider.

import { useEffect, useRef } from 'react';
import type { AppSettings } from '../storage/core/database';
import { followLocation } from '../storage/weather/weatherLocation';
import { followsLocation, needsWeather } from '../engine/settings/overviewSettings';
import { locationEnabled } from '../engine/settings/locationSetting';

export function useFollowLocation(
  settings: AppSettings,
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>,
  ready: boolean,
): void {
  // Always the latest value, without restarting the effects.
  const latest = useRef({ settings, updateSettings });
  useEffect(() => {
    latest.current = { settings, updateSettings };
  });
  const running = useRef(false);

  useEffect(() => {
    if (!ready) return;
    const run = async () => {
      if (running.current) return;
      running.current = true;
      try {
        const { settings: s, updateSettings: update } = latest.current;
        const result = await followLocation({ enabled: locationEnabled(s) && needsWeather(s.overviews) && followsLocation(s.overviews), place: s.homeLocation });
        if (result.status === 'updated') await update({ homeLocation: result.place });
      } catch {
        // The place stays as it was; the app goes on.
      } finally {
        running.current = false;
      }
    };
    void run();
    const onVisible = () => { if (document.visibilityState === 'visible') void run(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [ready]);
}
