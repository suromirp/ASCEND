// The spot you choose on the map after a search: what the panel under the map says about it, and the place it becomes
// when you keep it. Pure; the map and the storage are in components/route/spot/.

import { PLACE_ADDRESS_MAX, type Place } from '../../models/place';
import type { RoutePoint } from '../../models/route';
import { startSpotText as text } from '../../text/startSpot';
import { clipName, distanceText, placeAddress, placeLabel, sameWithin, savedAt, type FoundPlace } from './placeSearch';
import { roundExact } from './routeStart';

/** What you keep a place as. "Werk" is offered once: a second one gets a name of its own. */
export type KeepAs = 'work' | 'home' | 'name';

export interface StartSpot {
  /** Where the route starts, with the name it goes by. */
  found: FoundPlace;
  sub: string;
  /** A place of yours on this very spot: there is nothing to keep. */
  known?: Place;
}

/**
 * `address`: the hit you searched; `tap`: where you tapped the map; `street`: the street at that tap, when it is known.
 * Undefined as long as nothing is chosen.
 */
export function startSpot({ address, tap, street, places }: { address?: FoundPlace; tap?: RoutePoint; street?: FoundPlace; places: readonly Place[] }): StartSpot | undefined {
  const at = tap ?? address;
  if (!at) return undefined;
  const known = savedAt(at, places, tap || !address ? sameWithin({ name: '', ...at, exact: true }) : sameWithin(address));
  const keep = known ? { known } : {};
  if (!tap) return address && { found: address, sub: known ? text.known(known.name) : text.tapElsewhere, ...keep };
  const found: FoundPlace = { name: street?.name ?? text.point, ...roundExact(tap), exact: true, ...(street?.region ? { kind: 'street' as const, region: street.region } : {}) };
  const sub = known ? text.known(known.name) : address ? text.from(distanceText(tap, address), address.name) : street?.region ?? text.tapElsewhere;
  return { found, sub, ...keep };
}

// The word of every language in src/text/startSpot, in lower case: a place keeps the name of the day you kept it.
export const WORK_WORDS: readonly string[] = ['werk', 'work'];

/** Whether this place is where you work, in whichever language you kept it. */
export const isWork = (name: string): boolean => WORK_WORDS.includes(name.trim().toLocaleLowerCase('nl'));

export const keepChoices = (places: readonly Place[]): KeepAs[] => (places.some((p) => isWork(p.name)) ? ['home', 'name'] : ['work', 'home', 'name']);

/** The line under a kept place. Without a street or a town there is no address, only the word for a point. */
export const spotAddress = ({ found }: Pick<StartSpot, 'found'>): string | undefined => (found.region ? clipName(placeAddress(found), PLACE_ADDRESS_MAX) : undefined);

/** The new place. Thuis is not made here: that one moves through storage/route/routeStart.ts#saveRouteStartPoint. */
export function spotToSave({ spot, name, places, today, id }: { spot: StartSpot; name: string; places: readonly Place[]; today: string; id: string }): Place {
  const { found } = spot;
  const { lat, lon } = roundExact(found);
  const address = spotAddress(spot);
  const asked = name.trim() || found.name;
  return { id, name: placeLabel({ name: asked, lat, lon, ...(found.region ? { region: found.region } : {}) }, places), lat, lon, ...(address && address !== asked ? { address } : {}), source: found.exact ? 'map' : 'search', createdAt: today };
}

// The country in rough lines, longitude first, drawn inside the land border as well as rough lines can: a street at
// the border goes without its name, and a spot just across it may still be asked for.
const OUTLINE: readonly (readonly [number, number])[] = [
  [3.3, 51.5], [3.38, 51.3], [3.55, 51.3], [3.9, 51.23], [4.2, 51.37], [4.42, 51.49], [4.82, 51.5], [5.05, 51.48], [5.15, 51.32], [5.5, 51.3],
  [5.83, 51.17], [5.8, 51.06], [5.77, 50.95], [5.72, 50.91], [5.65, 50.87], [5.65, 50.82], [5.7, 50.76], [6.0, 50.77], [6.0, 50.92], [5.86, 50.99], [5.86, 51.06], [6.05, 51.17], [6.2, 51.38],
  [6.19, 51.5], [5.98, 51.72], [6.0, 51.9], [6.3, 51.9], [6.4, 51.85], [6.78, 51.95], [6.72, 52.07], [7.02, 52.24], [7.02, 52.38], [6.68, 52.5], [6.7, 52.63],
  [7.03, 52.65], [7.18, 53.0], [7.18, 53.28], [6.9, 53.5], [6.2, 53.6], [4.7, 53.3], [4.4, 52.5], [3.9, 52.0],
];

/** PDOK knows only the Netherlands; outside it a tap is not sent there. */
export function inNetherlands({ lat, lon }: RoutePoint): boolean {
  let inside = false;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [x1, y1] = OUTLINE[i];
    const [x2, y2] = OUTLINE[j];
    if (y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}
