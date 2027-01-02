// The start place chosen in the Briefing is remembered for that one planned training until its
// day has passed, so the evening before knows it too and shows its weather. Pure; storage is in
// storage/route/startPlaceChoice.ts.

import type { FoundPlace } from './placeSearch';
import type { WeatherPlace } from '../../models/weather';
import { placeWeatherTarget } from '../weather/placeWeather';
import { HOME_PLACE_ID } from './places';
import { validStartPoint } from './routeStart';
import { addDays } from '../../utils/dates';

export interface StartPlaceChoice {
  // The day of the planned training; after it the choice expires.
  date: string;
  name: string;
  lat: number;
  lon: number;
  // A saved place; absent for a searched place not saved yet.
  placeId?: string;
  // The search hit, so "Bewaar als plek" still works after reopening.
  found?: FoundPlace;
}

export type StartPlaceChoices = Record<string, StartPlaceChoice>;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
// A safety cap; normal use has a few.
const MAX_ENTRIES = 60;

function cleanFound(raw: unknown): FoundPlace | undefined {
  const f = raw as Partial<FoundPlace> | null | undefined;
  if (!f || typeof f !== 'object' || typeof f.name !== 'string' || !validStartPoint(f)) return undefined;
  return {
    name: f.name,
    lat: f.lat as number,
    lon: f.lon as number,
    ...(typeof f.kind === 'string' ? { kind: f.kind } : {}),
    ...(typeof f.region === 'string' ? { region: f.region } : {}),
    ...(typeof f.country === 'string' ? { country: f.country } : {}),
    ...(f.exact === true ? { exact: true } : {}),
  };
}

function cleanChoice(raw: unknown): StartPlaceChoice | undefined {
  const c = raw as Partial<StartPlaceChoice> | null | undefined;
  if (!c || typeof c !== 'object' || typeof c.date !== 'string' || !ISO_DAY.test(c.date) || typeof c.name !== 'string') return undefined;
  const point = validStartPoint(c);
  if (!point) return undefined;
  const found = cleanFound(c.found);
  return {
    date: c.date,
    name: c.name,
    lat: point.lat,
    lon: point.lon,
    ...(typeof c.placeId === 'string' && c.placeId ? { placeId: c.placeId } : {}),
    ...(found ? { found } : {}),
  };
}

// What is stored, read; anything invalid drops.
export function cleanChoices(raw: unknown): StartPlaceChoices {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: StartPlaceChoices = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const c = cleanChoice(value);
    if (c) out[id] = c;
  }
  return out;
}

// The choice for this training on this day. A training moved to another day starts over.
export function choiceFor(map: StartPlaceChoices, sessionId: string | undefined, date: string, today: string): StartPlaceChoice | undefined {
  if (!sessionId) return undefined;
  const c = map[sessionId];
  return c && c.date === date && c.date >= today ? c : undefined;
}

// Deleting a place removes the choices pointing to it.
export function withoutPlace(map: StartPlaceChoices, placeId: string): StartPlaceChoices {
  return Object.fromEntries(Object.entries(map).filter(([, c]) => c.placeId !== placeId));
}

// Set or clear one training's choice; past days and overflow are removed.
export function withChoice(map: StartPlaceChoices, sessionId: string, choice: StartPlaceChoice | undefined, today: string): StartPlaceChoices {
  const next: StartPlaceChoices = { ...map };
  if (choice) next[sessionId] = choice;
  else delete next[sessionId];
  const from = addDays(today, -1);
  // Over the cap the furthest days go, so the choice just made stays.
  const kept = Object.entries(next)
    .filter(([, c]) => c.date >= from)
    .sort((a, b) => a[1].date.localeCompare(b[1].date))
    .slice(0, MAX_ENTRIES);
  return Object.fromEntries(kept);
}

// What the loop restores on open. A saved place only if it still exists (never a silent return),
// nothing if the list was unreadable; a searched place comes back with its hit.
export function restoredStart(choice: StartPlaceChoice | undefined, places: readonly { id: string; name: string; lat: number; lon: number; home?: boolean }[] | undefined): { placeId?: string; name: string; point: { lat: number; lon: number }; found?: FoundPlace } | undefined {
  if (!choice) return undefined;
  if (choice.placeId) {
    const p = places?.find((x) => x.id === choice.placeId && !x.home);
    return p ? { placeId: p.id, name: p.name, point: { lat: p.lat, lon: p.lon } } : undefined;
  }
  return { name: choice.name, point: { lat: choice.lat, lon: choice.lon }, ...(choice.found ? { found: choice.found } : {}) };
}

/** You chose Thuis for this training. Where that lies is read from the places, so a moved Thuis moves along. */
const choseHome = (choice: StartPlaceChoice | undefined, places: readonly { id: string; home?: boolean }[] | undefined): boolean =>
  !!choice?.placeId && !!places?.some((p) => p.home && (p.id === choice.placeId || choice.placeId === HOME_PLACE_ID));

/** The start to begin with again: Thuis, the place you chose, or nothing. */
export const startAgain = (choice: StartPlaceChoice | undefined, places: Parameters<typeof restoredStart>[1]): 'home' | ReturnType<typeof restoredStart> =>
  choseHome(choice, places) ? 'home' : restoredStart(choice, places);

// For the evening before: tomorrow's training with a remembered place far from home. Same rules
// as the Briefing's weather row (engine/weather/placeWeather.ts). With two trainings the first.
export interface EveningPlaceInput {
  placeWeatherOn: boolean;
  rememberOn: boolean;
  routeOn: boolean;
  sessions: readonly { id: string; date: string; routeShown: boolean }[];
  choices: StartPlaceChoices | undefined;
  today: string;
  home?: unknown;
  weatherHome?: unknown;
  // Saved places, undefined when unreadable; same rule as restoredStart.
  places?: readonly { id: string; name: string; lat: number; lon: number; home?: boolean }[];
}

export function eveningPlaceTarget(i: EveningPlaceInput): { sessionId: string; target: WeatherPlace } | undefined {
  if (!i.placeWeatherOn || !i.rememberOn || !i.routeOn || !i.choices) return undefined;
  for (const s of i.sessions) {
    if (!s.routeShown) continue;
    const c = restoredStart(choiceFor(i.choices, s.id, s.date, i.today), i.places);
    if (!c) continue;
    const target = placeWeatherTarget({ on: true, place: { name: c.name, point: c.point }, home: i.home, weatherHome: i.weatherHome });
    if (target) return { sessionId: s.id, target };
  }
  return undefined;
}
