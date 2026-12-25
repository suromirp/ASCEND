// Mountain weather at the height of a mountain or snow trip with a highest point; information
// and a fixed link, never a verdict. With its own place it shows from the day before, without
// one only on trip days while the weather follows your location.

import type { LeavePeriod, TrekDetails } from '../../models/leave';
import type { MountainForecast } from '../../integrations/openMeteo';
import { addDays, formatDayMonthNL } from '../../utils/dates';
import { updatedLabel } from './weather';
import { formatNumberNL } from '../../utils/number';
import { weatherText } from '../../text/weather';
import { placeLabel } from './weatherLocation';

// The day on the mountain runs 8 to 18; thunder is judged over the afternoon, 12 to 20.
const DAY_HOURS: [number, number] = [8, 18];
const AFTERNOON: [number, number] = [12, 20];
// CAPE from 1000 J/kg is enough energy for heavy showers; weather code 95 or higher is thunder.
const CAPE_THUNDER = 1000;
const CODE_THUNDER = 95;
const SAME_TEMP = 3;

export const MOUNTAIN_WEATHER_LINK = { label: weatherText.mountain.link, url: 'https://meteofrance.com/meteo-montagne' };

export interface MountainTrekDay {
  period: LeavePeriod;
  trek: TrekDetails;
  // Today, or tomorrow when the trip starts then.
  date: string;
  when: 'vandaag' | 'morgen';
  highestM: number;
  // Without the trip's own place the card uses the place of the ordinary weather.
  place?: NonNullable<TrekDetails['place']>;
}

// A running trip wins over one starting tomorrow.
export function mountainTrekDay(periods: readonly LeavePeriod[] | undefined, today: string, followsLocation: boolean): MountainTrekDay | undefined {
  const withHeight = (periods ?? []).filter((p): p is LeavePeriod & { trek: TrekDetails & { highestM: number } } => {
    const t = p.trek;
    return p.kind === 'trek' && !!t && (t.terrain === 'mountain' || t.terrain === 'snow') && !!t.highestM;
  });
  for (const p of withHeight) {
    if (p.startDate <= today && today <= p.endDate && (followsLocation || p.trek.place)) {
      return { period: p, trek: p.trek, date: today, when: 'vandaag', highestM: p.trek.highestM, ...(p.trek.place ? { place: p.trek.place } : {}) };
    }
  }
  const tomorrow = addDays(today, 1);
  for (const p of withHeight) {
    if (p.trek.place && p.startDate === tomorrow) return { period: p, trek: p.trek, date: tomorrow, when: 'morgen', highestM: p.trek.highestM, place: p.trek.place };
  }
  return undefined;
}

const hourOf = (time: string) => Number(time.slice(11, 13));

export interface MountainWeatherLine {
  line: string;
  // ISO time of the fetch, for the "updated at" label.
  fetchedAt: string;
  place: string;
}

// Temperature range, gusts, thunder and freezing level. Undefined without hours for that day.
export function mountainWeatherLine(forecast: MountainForecast, date: string, when: 'vandaag' | 'morgen' = 'vandaag'): MountainWeatherLine | undefined {
  const T = weatherText.mountain;
  const day = forecast.hours.filter((h) => h.time.startsWith(date) && hourOf(h.time) >= DAY_HOURS[0] && hourOf(h.time) <= DAY_HOURS[1]);
  if (day.length === 0) return undefined;
  const temps = day.map((h) => h.tempC);
  const lo = Math.round(Math.min(...temps));
  const hi = Math.round(Math.max(...temps));
  const temp = hi - lo <= SAME_TEMP ? T.around(Math.round((lo + hi) / 2)) : T.between(lo, hi);
  const parts = [(when === 'morgen' ? T.tomorrow : T.today)(formatNumberNL(forecast.elevationM, 0), temp)];
  const gusts = day.map((h) => h.gustKmh).filter((g): g is number => g !== undefined);
  if (gusts.length > 0) parts.push(T.gusts(Math.round(Math.max(...gusts))));
  const afternoon = forecast.hours.filter((h) => h.time.startsWith(date) && hourOf(h.time) >= AFTERNOON[0] && hourOf(h.time) <= AFTERNOON[1]);
  if (afternoon.some((h) => (h.code ?? 0) >= CODE_THUNDER || (h.capeJkg ?? 0) >= CAPE_THUNDER)) parts.push(T.thunder);
  let line = `${parts.join(', ')}.`;
  const freezing = day.map((h) => h.freezingM).filter((f): f is number => f !== undefined);
  if (freezing.length > 0) line += ` ${T.freezing(formatNumberNL(Math.round(Math.min(...freezing) / 100) * 100, 0))}`;
  return { line, fetchedAt: forecast.fetchedAt, place: placeLabel(forecast.place.name) };
}

// Says "yesterday" for a forecast of the evening before: on a trip there is often no reception.
export function mountainUpdatedLabel(fetchedAt: string, today: string): string {
  const d = new Date(fetchedAt);
  const label = updatedLabel(fetchedAt);
  if (Number.isNaN(d.getTime())) return label;
  const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (local === today) return label;
  return local === addDays(today, -1) ? weatherText.updatedYesterday(label) : weatherText.updatedOnDay(label, formatDayMonthNL(local));
}
