// "Andere plek", the pure part: what happens with a query, which line shows, what a hit is
// called and when it is already saved. The call is in integrations/placeSearchSession.ts.

import { metersBetween } from './routeGeometry';
import { roundExact } from './routeStart';
import { PLACE_NAME_MAX, type Place } from '../../models/place';
import type { RoutePoint } from '../../models/route';

// Search after a short pause in typing, never per letter.
export const PLACE_SEARCH_PAUSE_MS = 400;
// Time limit of one search.
export const PLACE_SEARCH_LIMIT_MS = 8000;
// At most this many hit rows.
export const PLACE_SEARCH_MAX = 8;
// Within this distance a hit is the same place as a saved one.
export const SAME_PLACE_M = 100;

// Two hits within this distance are the same place and listed once.
export const SAME_FOUND_M = 300;

// The kind of a hit when the service knows it (Photon does, Open-Meteo does not).
export type PlaceKind = 'peak' | 'nature' | 'place';
const PLACE_KIND_LABEL: Record<PlaceKind, string> = { peak: 'Top', nature: 'Natuurgebied', place: 'Plaats' };

// A hit of the search service; `kind` is never stored.
export interface FoundPlace {
  name: string;
  lat: number;
  lon: number;
  kind?: PlaceKind;
  region?: string;
  country?: string;
}

export type PlaceQuery = 'empty' | 'short' | 'ok';

// What goes to the service: only the part before the first comma. In "Name, street, postcode" the street stays here,
// but a street typed first, or text without a comma, is sent.
export function searchTerm(raw: string): string {
  const at = raw.indexOf(',');
  return (at < 0 ? raw : raw.slice(0, at)).trim();
}

// Empty or one letter: no call; the service wants two letters.
export function placeQuery(raw: string): PlaceQuery {
  const q = searchTerm(raw);
  if (q.length === 0) return 'empty';
  return q.length < 2 ? 'short' : 'ok';
}

export type PlaceSearchView =
  | { kind: 'idle' }
  | { kind: 'short' }
  | { kind: 'busy'; query: string }
  | { kind: 'results'; query: string; results: FoundPlace[] }
  | { kind: 'none'; query: string }
  | { kind: 'offline' }
  | { kind: 'timeout' }
  | { kind: 'error'; message: string };

export const PLACE_SHORT_LINE = 'Typ minstens twee letters van de plaats.';
export const PLACE_NONE_LINE = 'Geen plek gevonden met die naam. Probeer een grotere plaats in de buurt.';
export const PLACE_OFFLINE_LINE = 'Geen verbinding. Controleer je internet en probeer het later opnieuw.';
// The first service found nothing and the second did not answer: that is no "no".
export const PLACE_FAILED_LINE = 'Zoeken lukte niet. Probeer het zo nog eens.';
// Below this many hits the second service is asked too, or a peak named like a village never
// shows.
export const SECOND_SOURCE_BELOW = 3;
export const PLACE_TIMEOUT_LINE = 'Zoeken duurde te lang. Probeer het zo nog eens.';
// Says who receives your query.
export const PLACE_PRIVACY_LINE = 'Je zoekwoord gaat naar Open-Meteo, en zo nodig naar Photon (OpenStreetMap). Van een adres gaat alleen het deel voor de komma mee.';

// The line under the search field; empty with nothing typed or with hits.
export function placeSearchLine(view: PlaceSearchView): string {
  switch (view.kind) {
    case 'idle':
    case 'results':
      return '';
    case 'short':
      return PLACE_SHORT_LINE;
    case 'busy':
      return `Zoeken naar ${view.query}`;
    case 'none':
      return PLACE_NONE_LINE;
    case 'offline':
      return PLACE_OFFLINE_LINE;
    case 'timeout':
      return PLACE_TIMEOUT_LINE;
    case 'error':
      return view.message;
  }
}

// The second line of a hit: kind, region and country, what exists.
export const placeWhere = (p: Pick<FoundPlace, 'kind' | 'region' | 'country'>): string =>
  [p.kind && PLACE_KIND_LABEL[p.kind], p.region, p.country].filter((x): x is string => !!x).join(', ');

// Merges two sources, the first leading and untouched. A second-source hit within 300 m of an
// earlier one is the same place and drops.
export function mergeFound(first: readonly FoundPlace[], second: readonly FoundPlace[]): FoundPlace[] {
  const out = [...first];
  for (const f of second) {
    if (!out.some((o) => metersBetween(o, f) <= SAME_FOUND_M)) out.push(f);
  }
  return out;
}

const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase('nl') === b.trim().toLocaleLowerCase('nl');
// A too long name is cut at a word boundary with an ellipsis, so you see there was more. Never
// longer than `max`.
export function clipName(name: string, max: number = PLACE_NAME_MAX): string {
  const plain = name.trim().replace(/\s+/g, ' ');
  if (plain.length <= max) return plain;
  const room = plain.slice(0, max - 1);
  const atWord = room.lastIndexOf(' ');
  return `${(atWord >= max / 2 ? room.slice(0, atWord) : room).replace(/[\s,.;:]+$/, '')}…`;
}
const clip = (name: string) => clipName(name);

// The saved place at the same spot as a hit (within 100 m), "Thuis" included.
export function savedAt(point: RoutePoint, places: readonly Place[]): Place | undefined {
  let best: { place: Place; d: number } | undefined;
  for (const p of places) {
    const d = metersBetween(point, p);
    if (d <= SAME_PLACE_M && (!best || d < best.d)) best = { place: p, d };
  }
  return best?.place;
}

// The name on a chip and on saving: if taken, add the region, else a number.
export function placeLabel(found: FoundPlace, places: readonly Pick<Place, 'name'>[]): string {
  const taken = (name: string) => places.some((p) => sameName(p.name, name));
  const plain = clip(found.name);
  if (!taken(plain)) return plain;
  const where = found.region ?? found.country;
  const withWhere = where ? clip(`${found.name}, ${where}`) : plain;
  if (!taken(withWhere)) return withWhere;
  for (let n = 2; ; n++) {
    const numbered = `${clipName(withWhere, PLACE_NAME_MAX - String(n).length - 1)} ${n}`;
    if (!taken(numbered)) return numbered;
  }
}

// What "Bewaar als plek" does with a hit: an existing place is reused, otherwise a new one with
// the chip name. `id` comes from outside to keep this pure.
export function placeToSave(found: FoundPlace, places: readonly Place[], today: string, id: string): { kind: 'same'; place: Place } | { kind: 'new'; place: Place } {
  const existing = savedAt(found, places);
  if (existing) return { kind: 'same', place: existing };
  const { lat, lon } = roundExact(found);
  return { kind: 'new', place: { id, name: placeLabel(found, places), lat, lon, source: 'search', createdAt: today } };
}
