import { useLayoutEffect, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { resolveSky, skyModeAt, type SkyMode } from '../../engine/settings/skySettings';

// One timer per minute looks which sky belongs to the time, and sets state only when it changes: a minute without a
// change renders nothing. With a fixed choice no timer runs. The colour of the status bar (theme-color) goes along.

export function useSkyAttribute(): void {
  const { settings } = useAppData();
  const { sky, nightFrom } = resolveSky(settings);
  // Only the numbers, so that a new settings object with the same place does not start the effect again.
  const lat = settings.homeLocation?.lat;
  const lon = settings.homeLocation?.lon;
  const [clockMode, setClockMode] = useState<SkyMode>(() => skyModeAt({ sky, skyNightFrom: nightFrom, homeLocation: settings.homeLocation }, new Date()));

  // Runs only for another choice, never per minute. The first tick is before painting, so that another start of the
  // night is right at once.
  useLayoutEffect(() => {
    if (sky !== 'auto') return;
    const place = lat !== undefined && lon !== undefined ? { lat, lon } : undefined;
    const tick = () => setClockMode(skyModeAt({ sky, skyNightFrom: nightFrom, homeLocation: place }, new Date()));
    tick();
    const id = window.setInterval(tick, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [sky, nightFrom, lat, lon]);

  const mode: SkyMode = sky === 'auto' ? clockMode : sky;
  useLayoutEffect(() => {
    document.documentElement.dataset.sky = mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    // The colour comes from the tokens, which change with data-sky.
    const root = getComputedStyle(document.documentElement);
    const color = root.getPropertyValue(mode === 'day' ? '--color-sky-top' : '--color-bg').trim();
    if (color) meta.setAttribute('content', color);
  }, [mode]);
}
