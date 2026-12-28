// The settings page "Je plekken", the pure part: order, row value, delete question and new name.
// Nothing changes the plan.

import { PLACE_NAME_MAX, type Place, type SavedRoute } from '../../models/place';
import type { RoutePoint } from '../../models/route';
import { nearestPlace } from './places';
import { roundExact } from './routeStart';

// "Thuis" on top, then recent first; same day, last saved first.
export function placesInOrder(places: readonly Place[]): Place[] {
  return places
    .map((p, i) => ({ p, i }))
    .sort((a, b) => {
      if (!!a.p.home !== !!b.p.home) return a.p.home ? -1 : 1;
      if (a.p.createdAt !== b.p.createdAt) return a.p.createdAt < b.p.createdAt ? 1 : -1;
      return b.i - a.i;
    })
    .map(({ p }) => p);
}

// What goes away, with the number of routes. Logs never change.
export function wipeQuestion(place: Pick<Place, 'id' | 'name' | 'home'>, routes: readonly Pick<SavedRoute, 'placeId'>[]): string {
  const n = routes.filter((r) => r.placeId === place.id).length;
  const what = n === 0 ? `${place.name} wissen?` : `${place.name} en ${n === 1 ? 'de route' : `de ${n} routes`} erbij wissen?`;
  const home = place.home ? ' Je route begint daarna waar je nu bent, tot je een nieuw Thuis kiest.' : '';
  return `${what} Je trainingen blijven staan.${home}`;
}

// Trimmed, at most 40 characters; empty is no name.
export function cleanPlaceName(raw: string): string | undefined {
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, PLACE_NAME_MAX).trim();
  return name.length > 0 ? name : undefined;
}

// Only the route goes; the place and logs stay.
export const ROUTE_WIPE_QUESTION = 'Route wissen? De plek blijft staan.';

// When it was walked, from the logs.
export function routeRunLine(runDates: readonly string[], dayMonth: (iso: string) => string): string {
  const n = runDates.length;
  if (n === 0) return 'Nog niet gelopen';
  const last = dayMonth(runDates[n - 1]);
  return n === 1 ? `Gelopen op ${last}` : `${n} keer gelopen, laatst op ${last}`;
}

// The line under the map, the failure line and the outcome of the new place sheet.
export const NEW_PLACE_PIN_LINE = 'Tik waar je begint.';
export const NEW_PLACE_FAILED = 'Bewaren lukte niet. Je plek staat er nog niet.';
export const newPlaceSaved = (name: string) => `Bewaard: ${name}.`;

// No save without pin or name; a pin within 300 m of a place is that place.
export function newPlaceCheck(pin: RoutePoint | undefined, rawName: string, places: readonly Place[]):
  | { kind: 'wait' }
  | { kind: 'near'; line: string }
  | { kind: 'ready'; name: string } {
  if (!pin) return { kind: 'wait' };
  const near = nearestPlace(pin, places);
  if (near) return { kind: 'near', line: `Hier ligt al ${near.name}.` };
  const name = cleanPlaceName(rawName);
  return name ? { kind: 'ready', name } : { kind: 'wait' };
}

// The source is the search when the pin sits on the hit, else the map. No tags. `id` and `today`
// come from outside to keep this pure.
export function newPlaceFromPin(pin: RoutePoint, name: string, found: RoutePoint | undefined, today: string, id: string): Place {
  const at = roundExact(pin);
  const onHit = !!found && roundExact(found).lat === at.lat && roundExact(found).lon === at.lon;
  return { id, name, lat: at.lat, lon: at.lon, source: onHit ? 'search' : 'map', createdAt: today };
}
