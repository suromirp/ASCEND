// Exercise in polluted air raises the uptake of fine dust, and ozone can cost performance.
// Advice only, from a European air quality index of 60.

import type { AirQualityHour } from '../../integrations/openMeteo';
import { pad } from '../../utils/pad';
import { weatherText } from '../../text/weather';

const AQI_POOR = 60;
// Ozone from here counts as "bad" in the European index itself (µg/m³, hourly value).
const OZONE_POOR = 130;
const PM25_POOR = 25;

export interface AirQualityNote {
  aqi: number;
  cause: 'ozon' | 'fijnstof' | 'lucht';
  text: string;
}

function dayPart(hour: number): string {
  if (hour < 12) return weatherText.air.morning;
  if (hour < 18) return weatherText.air.afternoon;
  return weatherText.air.evening;
}

export function airQualityNote(hours: readonly AirQualityHour[], date: string, startHour: number, durationMinutes: number, today: string): AirQualityNote | undefined {
  const length = Math.max(1, Math.ceil(durationMinutes / 60));
  const byTime = new Map(hours.map((h) => [h.time, h]));
  const window: AirQualityHour[] = [];
  for (let h = startHour; h < Math.min(24, startHour + length); h++) {
    const hour = byTime.get(`${date}T${pad(h)}:00`);
    if (hour) window.push(hour);
  }
  const aqis = window.map((h) => h.aqi).filter((v): v is number => v !== undefined);
  if (aqis.length === 0) return undefined;
  const aqi = Math.max(...aqis);
  if (aqi < AQI_POOR) return undefined;
  const ozone = Math.max(0, ...window.map((h) => h.ozone ?? 0));
  const pm = Math.max(0, ...window.map((h) => h.pm25 ?? 0));
  const T = weatherText.air;
  const isToday = date === today;
  const when = isToday ? dayPart(startHour) : T.thatHour;
  if (ozone >= OZONE_POOR) {
    // Ozone peaks in the afternoon; a training before noon cannot move earlier, so then only
    // take it easy.
    if (startHour < 12) return { aqi, cause: 'ozon', text: (isToday ? T.ozoneEasyToday : T.ozoneEasyThatDay)(when) };
    return { aqi, cause: 'ozon', text: (isToday ? T.ozoneEarlierToday : T.ozoneEarlierThatDay)(when) };
  }
  if (pm >= PM25_POOR) {
    return { aqi, cause: 'fijnstof', text: T.dust(when) };
  }
  return { aqi, cause: 'lucht', text: T.poor(when) };
}
