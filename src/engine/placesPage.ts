// ASCEND: de pagina Je plekken in Instellingen, het pure deel (besluit 2026-11-12-andere-plek.md;
// ontwerp Plekken en routes, "Je plekken"). De volgorde, de waarde in de rij, de vraag bij Wissen en een
// nieuwe naam. Zonder React of opslag; niets hier verandert de planning.

import { PLACE_NAME_MAX, type Place, type SavedRoute } from '../models/place';
import type { RoutePoint } from '../models/route';
import { nearestPlace } from './places';
import { roundExact } from './routeStart';

// Thuis bovenaan, daarna de recentste eerst; bij dezelfde dag de laatst bewaarde eerst.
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

// De vraag bij Wissen: wat er weggaat, met het aantal routes. Logs veranderen nooit.
export function wipeQuestion(place: Pick<Place, 'id' | 'name' | 'home'>, routes: readonly Pick<SavedRoute, 'placeId'>[]): string {
  const n = routes.filter((r) => r.placeId === place.id).length;
  const what = n === 0 ? `${place.name} wissen?` : `${place.name} en ${n === 1 ? 'de route' : `de ${n} routes`} erbij wissen?`;
  const home = place.home ? ' Je lus begint daarna waar je nu bent, tot je een nieuw Thuis kiest.' : '';
  return `${what} Je trainingen blijven staan.${home}`;
}

// Een nieuwe naam: zonder spaties eromheen, hoogstens 40 tekens; leeg is geen naam.
export function cleanPlaceName(raw: string): string | undefined {
  const name = raw.trim().replace(/\s+/g, ' ').slice(0, PLACE_NAME_MAX).trim();
  return name.length > 0 ? name : undefined;
}

// ---------- Routes bij een plek ----------

// De vraag bij Route wissen: alleen de route gaat weg, de plek en je logs blijven.
export const ROUTE_WIPE_QUESTION = 'Route wissen? De plek blijft staan.';

// De regel onder een geopende route: wanneer hij gelopen is, uit de logs (engine/places.ts#routeRunDates).
export function routeRunLine(runDates: readonly string[], dayMonth: (iso: string) => string): string {
  const n = runDates.length;
  if (n === 0) return 'Nog niet gelopen';
  const last = dayMonth(runDates[n - 1]);
  return n === 1 ? `Gelopen op ${last}` : `${n} keer gelopen, laatst op ${last}`;
}

// ---------- Nieuwe plek ----------

// Het blad Nieuwe plek: de regel onder de kaart, de foutregel en de uitkomst op de pagina.
export const NEW_PLACE_PIN_LINE = 'Tik waar je begint.';
export const NEW_PLACE_FAILED = 'Bewaren lukte niet. Je plek staat er nog niet.';
export const newPlaceSaved = (name: string) => `Bewaard: ${name}.`;

// Mag Bewaar plek? Zonder pin of naam niet; ligt de pin binnen 300 m van een plek, dan is dat die plek.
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

// De plek die bewaard wordt: de bron is de zoektocht als de pin op de treffer staat, anders de kaart.
// Zonder kenmerken (ontwerp Plekken rest, Stuk 3). `id` en `today` komen van buiten, zodat dit puur blijft.
export function newPlaceFromPin(pin: RoutePoint, name: string, found: RoutePoint | undefined, today: string, id: string): Place {
  const at = roundExact(pin);
  const onHit = !!found && roundExact(found).lat === at.lat && roundExact(found).lon === at.lon;
  return { id, name, lat: at.lat, lon: at.lon, source: onHit ? 'search' : 'map', createdAt: today };
}
