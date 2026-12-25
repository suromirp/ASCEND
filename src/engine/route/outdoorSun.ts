// UV and height for the weather row and page; text only. UV from 3 (WHO: 0 to 2 no protection,
// from 3 sunscreen, cap and shade around noon, from 8 a must). Under 45 minutes only the number;
// from 6 also cap and sunglasses, on the Weather page only. Altitude from 1000 m (our own
// choice), rounded to 10 m. Only outdoors and with the setting on.

import { formatNumberNL } from '../../utils/number';
import { SUNSCREEN_MINUTES } from '../weather/clothing';
import { weatherText } from '../../text/weather';

export const UV_FROM = 3;
const UV_STRONG = 6;
export const ALTITUDE_FROM_M = 1000;

export interface UvOptions {
  // The clothing advice on the same screen already names sunscreen.
  sunscreenSaid?: boolean;
  // Training length; below SUNSCREEN_MINUTES only the number. Absent means no limit.
  minutes?: number;
  // On the Weather page, from 6 also cap and sunglasses.
  full?: boolean;
}

// "UV 4, smeer je in", or only "UV 4".
export function uvPhrase(uvIndex: number | undefined, options: UvOptions = {}): string | undefined {
  if (uvIndex === undefined || !Number.isFinite(uvIndex)) return undefined;
  const uv = Math.round(uvIndex);
  if (uv < UV_FROM) return undefined;
  const short = options.minutes !== undefined && options.minutes < SUNSCREEN_MINUTES;
  if (options.sunscreenSaid || short) return weatherText.sun.index(uv);
  return options.full && uv >= UV_STRONG ? weatherText.sun.strong(uv) : weatherText.sun.sunscreen(uv);
}

// For the Briefing row only "UV 8" with a non-breaking space, so it never wraps at 360 px.
export function uvShort(uvIndex: number | undefined): string | undefined {
  if (uvIndex === undefined || !Number.isFinite(uvIndex)) return undefined;
  const uv = Math.round(uvIndex);
  return uv >= UV_FROM ? `UV\u00A0${uv}` : undefined;
}

// "je plek ligt op 1.240 m". Nothing below 1000 m or without height.
export function altitudePhrase(elevationM: number | undefined): string | undefined {
  if (elevationM === undefined || !Number.isFinite(elevationM)) return undefined;
  const m = Math.round(elevationM / 10) * 10;
  if (m < ALTITUDE_FROM_M) return undefined;
  return weatherText.sun.altitude(formatNumberNL(m, 0));
}

export interface OutdoorSunInput {
  on: boolean;
  outdoor: boolean;
  uvIndex: number | undefined;
  // The height of the forecast place. Left out when that forecast is not of your training's
  // place.
  elevationM: number | undefined;
  sunscreenSaid?: boolean;
  minutes?: number;
  full?: boolean;
}

// The extra parts in order: UV, then height. Empty when nothing is added.
export function outdoorSunParts(input: OutdoorSunInput): string[] {
  if (!input.on || !input.outdoor) return [];
  const uv = uvPhrase(input.uvIndex, { sunscreenSaid: input.sunscreenSaid, minutes: input.minutes, full: input.full });
  return [uv, altitudePhrase(input.elevationM)].filter((p): p is string => !!p);
}

// As a sentence for the Weather page.
export function outdoorSunSentence(input: OutdoorSunInput): string | undefined {
  const parts = outdoorSunParts(input);
  if (parts.length === 0) return undefined;
  return parts.map((p) => `${p.charAt(0).toUpperCase()}${p.slice(1)}.`).join(' ');
}
