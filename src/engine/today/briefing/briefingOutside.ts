// What stands on the map of the Briefing (the weather of the training) and in the tile beside it (what to wear). The
// same functions as the card "De avond ervoor", so both say the same.

import { eveningWeather, type EveningWeather } from '../eveningBefore';
import { clothingForTraining, type WearItem } from '../../weather/clothing';
import { clockNL, weatherForTraining } from '../../weather/weather';
import { uvShort } from '../../route/outdoorSun';
import type { BriefingInput } from './briefingModel';

export interface BriefingOutside {
  // Absent with the weather off.
  weather?: EveningWeather;
  // The weather is that of home, because your position did not come and no place is chosen.
  home?: boolean;
  uv?: string;
  // Dark during a part of the training: until sunrise, or from sunset.
  dark?: { until: boolean; time: string };
  wear: WearItem[];
  // Cold enough to harm bare skin.
  coverSkin: boolean;
}

/** Undefined without a forecast for this training. */
export function briefingOutside(input: BriefingInput, minutes: number): BriefingOutside | undefined {
  const { forecast, weatherPlace: at } = input;
  if (!forecast || (!input.weatherOn && !input.clothingOn)) return undefined;
  const base = { forecast, template: input.template, logs: input.logs, date: input.date, durationMinutes: minutes, now: input.now };
  const w = weatherForTraining(base);
  if (!w) return undefined;
  const advice = input.clothingOn ? clothingForTraining({ ...base, adjustC: input.clothingAdjust }) : undefined;
  const place = at && at.state !== 'home' ? { sessionId: '', name: at.name, ...(at.state === 'shown' ? { state: 'shown' as const, forecast } : { state: 'failed' as const }) } : undefined;
  const day = w.daylight;
  const uv = input.uvAltitudeOn !== false ? uvShort(w.uvIndex) : undefined;
  return {
    ...(input.weatherOn ? { weather: eveningWeather(w, forecast, place) } : {}),
    ...(input.weatherOn && at?.state === 'home' ? { home: true } : {}),
    ...(input.weatherOn && uv ? { uv } : {}),
    ...(day?.startsBeforeSunrise ? { dark: { until: true, time: clockNL(day.sunrise) } } : day?.endsAfterSunset ? { dark: { until: false, time: clockNL(day.sunset) } } : {}),
    wear: advice?.wear ?? [],
    coverSkin: !!advice?.coverSkin,
  };
}
