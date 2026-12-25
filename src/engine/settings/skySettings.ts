// The setting for the sky at the top of a tab: light or dark, by the clock or fixed. The light sky is a bright area in
// the evening. The advice follows the sun at your place (engine/route/sun.ts; without a place the middle of the
// Netherlands). A fixed start of the dark becomes light again at 07:00. A missing or damaged value means the advice.

import { cleanClock, type HourRange } from '../../utils/clock';
import { isNightAt, sunDay, sunPlace, type PolarDay, type SunTimes } from '../route/sun';

type SkySetting = 'auto' | 'day' | 'night';
export type SkyMode = 'day' | 'night';

export const SKY_SETTINGS: SkySetting[] = ['auto', 'day', 'night'];
const DEFAULT_SKY: SkySetting = 'auto';

// 'zon' or a time of day from noon on.
export const SKY_NIGHT_HOURS: HourRange = { fromHour: 12, toHour: 23 };
const DEFAULT_SKY_NIGHT_FROM = 'zon';
// From this moment it is light again.
const SKY_DAY_FROM_MINUTES = 7 * 60;

export interface SkyConfig {
  sky: SkySetting;
  nightFrom: string;
}

export function cleanSkyNightFrom(raw: unknown): string | undefined {
  return raw === 'zon' ? raw : cleanClock(raw, SKY_NIGHT_HOURS);
}

export function resolveSky(raw: { sky?: unknown; skyNightFrom?: unknown } | undefined): SkyConfig {
  return {
    sky: SKY_SETTINGS.find((s) => s === raw?.sky) ?? DEFAULT_SKY,
    nightFrom: cleanSkyNightFrom(raw?.skyNightFrom) ?? DEFAULT_SKY_NIGHT_FROM,
  };
}

function minutesOf(clock: string): number {
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + m;
}

// The sky for this moment: the clock comes from `date`, the place from `homeLocation`.
export function skyModeAt(raw: { sky?: unknown; skyNightFrom?: unknown; homeLocation?: unknown } | undefined, date: Date): SkyMode {
  const { sky, nightFrom } = resolveSky(raw);
  if (sky === 'day') return 'day';
  if (sky === 'night') return 'night';
  const now = date.getHours() * 60 + date.getMinutes();
  if (nightFrom === 'zon') return isNightAt(sunToday(raw?.homeLocation, date), now) ? 'night' : 'day';
  return now >= minutesOf(nightFrom) || now < SKY_DAY_FROM_MINUTES ? 'night' : 'day';
}

// Today's sun at the place, in local minutes. It uses the UTC offset of the date itself, so summer and winter time are
// right. Far north or south a day can have no sunset (light all day) or no sunrise (dark all day).
export function sunToday(homeLocation: unknown, date: Date): SunTimes | PolarDay {
  const { lat, lon } = sunPlace(homeLocation);
  const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return sunDay(iso, lat, lon, -date.getTimezoneOffset());
}
