// The settings page "Je plekken", the pure part: order, row value, delete question and new name.
// Nothing changes the plan.

import { PLACE_NAME_MAX, type Place, type SavedRoute } from '../../models/place';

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

// The outcome of a new place.
export const newPlaceSaved = (name: string) => `Bewaard: ${name}.`;
