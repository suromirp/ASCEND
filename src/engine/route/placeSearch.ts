// Searching a place or an address, the pure part: what happens with a query, which line shows, in which order the hits
// stand, what a hit is called and when it is already saved. The call is in integrations/placeSearchSession.ts.

import { routeWayText } from '../../text/routeWay';
import { formatNumberNL } from '../../utils/number';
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

// Of a street the same name further apart than this is another street.
const SAME_STREET_M = 2000;

export type PlaceKind = 'peak' | 'nature' | 'place' | 'street' | 'address';
// A street and an address say themselves what they are.
const PLACE_KIND_LABEL: Partial<Record<PlaceKind, string>> = { get peak() { return routeWayText.place.peak; }, get nature() { return routeWayText.place.nature; }, get place() { return routeWayText.place.town; } };

// A hit of the search service; `kind` is never stored with a place.
export interface FoundPlace {
  name: string;
  lat: number;
  lon: number;
  kind?: PlaceKind;
  region?: string;
  country?: string;
  /** You tapped this very spot on the map. */
  exact?: boolean;
}

export type PlaceQuery = 'empty' | 'short' | 'ok';

// What goes to the services: everything you typed, or a street would be searched without its town.
export function searchTerm(raw: string): string {
  return raw.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '');
}

// A number in the text: a house number or a postcode, so you look for an address.
export const hasNumber = (term: string): boolean => /\d/.test(term);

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

export const PLACE_SHORT_LINE = routeWayText.place.tooShort;
export const PLACE_NONE_LINE = routeWayText.place.none;
// Where there is no map to point at.
export const PLACE_UNKNOWN_LINE = routeWayText.place.unknown;
export const PLACE_OFFLINE_LINE = routeWayText.place.offline;
// A service did not answer and the other found nothing: that is no "no".
export const PLACE_FAILED_LINE = routeWayText.place.failed;
export const PLACE_TIMEOUT_LINE = routeWayText.place.timeout;
// Says who receives your query.
export const PLACE_PRIVACY_LINE = routeWayText.place.privacy;

// The line under the search field; empty with nothing typed or with hits.
export function placeSearchLine(view: PlaceSearchView): string {
  switch (view.kind) {
    case 'idle':
    case 'results':
      return '';
    case 'short':
      return PLACE_SHORT_LINE;
    case 'busy':
      return `${routeWayText.place.searching(view.query)}`;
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

const words = (text: string): string[] =>
  text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('nl').replace(/(\d{4}) ?([a-z]{2})(?![a-z])/g, '$1$2').split(/[^a-z0-9]+/).filter(Boolean);

// Without a number you look for a town, a summit or an area before a street of that name.
const KIND_ORDER: Record<PlaceKind, number> = { place: 0, peak: 1, nature: 1, street: 2, address: 3 };

const isStreet = (p: FoundPlace) => p.kind === 'street' || p.kind === 'address';

function samePlace(a: FoundPlace, b: FoundPlace): boolean {
  if (isStreet(a) !== isStreet(b)) return false;
  const apart = metersBetween(a, b);
  return isStreet(a) ? sameName(a.name, b.name) && apart <= SAME_STREET_M : apart <= SAME_FOUND_M;
}

const holdsAll = (asked: readonly string[], p: FoundPlace): boolean => {
  const has = words([p.name, p.region, p.country].filter(Boolean).join(' '));
  return asked.every((w) => has.some((h) => h.startsWith(w)));
};

// Whether one of the hits holds every word you typed, half a word included.
export const answersTerm = (term: string, found: readonly FoundPlace[]): boolean => found.some((p) => holdsAll(words(term), p));

/**
 * The hits of all services in one list: first what holds every word you typed, with the exact name before the rest,
 * then what only looks like it (after a typing mistake). Within that the order of the services stays. The same place
 * stands there once.
 */
export function rankFound(term: string, found: readonly FoundPlace[]): FoundPlace[] {
  const asked = words(term);
  const score = (p: FoundPlace): number => {
    if (!holdsAll(asked, p)) return 2;
    const name = words(p.name);
    return name.every((w, i) => asked[i] === w) ? 0 : 1;
  };
  const kind = (p: FoundPlace) => (hasNumber(term) || !p.kind ? 0 : KIND_ORDER[p.kind]);
  const sorted = found
    .map((p, i) => ({ p, i, score: score(p), kind: kind(p) }))
    .sort((a, b) => a.score - b.score || (a.score < 2 ? a.kind - b.kind : 0) || a.i - b.i);
  const out: FoundPlace[] = [];
  for (const { p } of sorted) if (!out.some((o) => samePlace(o, p))) out.push(p);
  return out;
}

const withoutPostcode = (region: string) => region.replace(/^\d{4} [A-Z]{2} /, '');

// What stands in the field after a choice, and as the address of a kept place: "Grote Markt 1, Groningen".
export const placeAddress = (p: Pick<FoundPlace, 'name' | 'region'>): string => [p.name, p.region && withoutPostcode(p.region)].filter(Boolean).join(', ');

// Where you live, for the weather: the town and about a kilometre, also when you searched your front door.
export function townOf(p: FoundPlace): { name: string; lat: number; lon: number } {
  const house = p.kind === 'address' || p.kind === 'street';
  const km = (n: number) => Math.round(n * 100) / 100;
  return { name: house && p.region ? withoutPostcode(p.region) : p.name, lat: km(p.lat), lon: km(p.lon) };
}

// How far the point you tapped lies from the address: "90 m", "1,2 km".
export function distanceText(a: RoutePoint, b: RoutePoint): string {
  const m = metersBetween(a, b);
  return m < 995 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${formatNumberNL(m / 1000, 1)} km`;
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

// A spot you tapped yourself is another place from here on: across the square can be the whole point of the tap.
export const SAME_SPOT_M = 20;

// How near a place of yours must lie to be the same as this hit. A summit or a town is a wide thing; a house, a street
// and a spot you tapped are themselves. The screen that shows a start and the code that takes it over both ask this.
export const sameWithin = (found: FoundPlace): number => (found.exact || found.kind === 'address' || found.kind === 'street' ? SAME_SPOT_M : SAME_PLACE_M);

// The saved place at the same spot as a hit (within 100 m), "Thuis" included.
export function savedAt(point: RoutePoint, places: readonly Place[], withinM: number = SAME_PLACE_M): Place | undefined {
  let best: { place: Place; d: number } | undefined;
  for (const p of places) {
    const d = metersBetween(point, p);
    if (d <= withinM && (!best || d < best.d)) best = { place: p, d };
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
  const existing = savedAt(found, places, sameWithin(found));
  if (existing) return { kind: 'same', place: existing };
  const { lat, lon } = roundExact(found);
  return { kind: 'new', place: { id, name: placeLabel(found, places), lat, lon, source: 'search', createdAt: today } };
}

// The name filled in when you keep a point of your own: the next number that is free.
export function nextPlaceName(places: readonly Pick<Place, 'name'>[], name: (n: number) => string): string {
  for (let n = places.length + 1; ; n++) {
    if (!places.some((p) => sameName(p.name, name(n)))) return name(n);
  }
}

// A point of your own as a new place: the name you gave, cut to fit and made unique. A point that is already a place
// stays that place.
export function pointToSave(point: RoutePoint, name: string, source: 'here' | 'map', places: readonly Place[], today: string, id: string): { kind: 'same'; place: Place } | { kind: 'new'; place: Place } {
  const existing = savedAt(point, places);
  if (existing) return { kind: 'same', place: existing };
  const { lat, lon } = roundExact(point);
  return { kind: 'new', place: { id, name: placeLabel({ name, lat, lon }, places), lat, lon, source, createdAt: today } };
}
