// Rain within the hour, only on the day itself and when the training starts within two hours;
// never changes the plan. "Now" is read on the clock of the place, so a phone in another time
// zone does not confuse it.

import type { RainSoonForecast } from '../../integrations/openMeteo';
import { pad } from '../../utils/pad';
import { weatherText } from '../../text/weather';

const MIN = 60_000;
const DAY = 86_400_000;
const SLOT = 15 * MIN;
// From 0.1 mm in a quarter it counts as rain.
const RAIN_SLOT_MM = 0.1;
// The training starts within two hours, or began no more than an hour ago.
export const RAIN_START_WITHIN_MIN = 120;
export const RAIN_STARTED_AGO_MIN = 60;
// The rain has to begin within this time.
const RAIN_BEGINS_WITHIN_MIN = 60;
// A quarter forecast older than this says nothing about now.
const RAIN_MAX_AGE_MIN = 45;

export interface RainSoonInput {
  forecast: RainSoonForecast | undefined;
  // The day of the training.
  date: string;
  // Start time in minutes after midnight, clock of the place.
  startMinutes: number;
  durationMinutes: number;
  now: Date;
}

const wallMs = (slotTime: string) => Date.parse(`${slotTime}:00Z`);

function clock(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function rainSoonNote(input: RainSoonInput): string | undefined {
  const { forecast, date, startMinutes, durationMinutes, now } = input;
  if (!forecast || forecast.slots.length === 0 || !Number.isFinite(forecast.utcOffsetSec)) return undefined;
  const age = now.getTime() - Date.parse(forecast.fetchedAt);
  if (!Number.isFinite(age) || age > RAIN_MAX_AGE_MIN * MIN || age < -5 * MIN) return undefined;

  const nowWall = now.getTime() + forecast.utcOffsetSec * 1000;
  if (new Date(nowWall).toISOString().slice(0, 10) !== date) return undefined;
  const dayStart = nowWall - (((nowWall % DAY) + DAY) % DAY);
  const nowMin = (nowWall - dayStart) / MIN;
  const toStart = startMinutes - nowMin;
  if (toStart >= RAIN_START_WITHIN_MIN || toStart < -RAIN_STARTED_AGO_MIN) return undefined;

  // Quarters from now on; a slot holds the rain of the quarter before its time.
  const slots = forecast.slots
    .map((s) => ({ end: wallMs(s.time), wet: s.mm >= RAIN_SLOT_MM }))
    .filter((s) => Number.isFinite(s.end) && s.end > nowWall)
    .sort((a, b) => a.end - b.end);
  // The first quarter must include now, otherwise what is falling now is unknown.
  if (slots.length === 0 || slots[0].end - SLOT > nowWall) return undefined;

  const first = slots.findIndex((s) => s.wet);
  if (first < 0) return undefined;
  const rainStart = Math.max(nowWall, slots[first].end - SLOT);
  let last = first;
  while (last + 1 < slots.length && slots[last + 1].wet && slots[last + 1].end - slots[last].end === SLOT) last++;
  // If the rain runs to the end of the data, when it turns dry is unknown.
  const rainEnd = last + 1 < slots.length ? slots[last].end : undefined;

  if (rainStart - nowWall > RAIN_BEGINS_WITHIN_MIN * MIN) return undefined;
  const trainStart = dayStart + Math.max(startMinutes, nowMin) * MIN;
  const trainEnd = trainStart + Math.max(1, durationMinutes) * MIN;
  // The rain must touch the training: it starts before the end and is not over at the start.
  if (rainStart >= trainEnd || (rainEnd !== undefined && rainEnd <= trainStart)) return undefined;

  if (rainStart <= nowWall) {
    return rainEnd === undefined ? undefined : weatherText.rainSoon.now(clock(rainEnd));
  }
  const minutes = Math.max(5, Math.ceil((rainStart - nowWall) / (5 * MIN)) * 5);
  return rainEnd === undefined
    ? weatherText.rainSoon.lasting(minutes)
    : weatherText.rainSoon.until(minutes, clock(rainEnd));
}
