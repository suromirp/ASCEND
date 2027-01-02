// The spot you choose on the map after a search: what the panel under the map says about it, and the place it becomes
// when you keep it. Pure; the map and the storage are in components/route/spot/.

import { PLACE_ADDRESS_MAX, type Place } from '../../models/place';
import type { RoutePoint } from '../../models/route';
import { startSpotText as text } from '../../text/startSpot';
import { SAME_SPOT_M, clipName, distanceText, placeAddress, placeLabel, savedAt, type FoundPlace } from './placeSearch';
import { roundExact } from './routeStart';

/** What you keep a place as. "Werk" is offered once: a second one gets a name of its own. */
export type KeepAs = 'work' | 'home' | 'name';

export interface StartSpot {
  /** Where the route starts, with the name it goes by. */
  found: FoundPlace;
  /** You tapped it yourself, so a kept place nearby does not stand in for it. */
  exact: boolean;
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
  const known = savedAt(at, places, SAME_SPOT_M);
  const keep = known ? { known } : {};
  if (!tap) return address && { found: address, exact: false, sub: known ? text.known(known.name) : text.tapElsewhere, ...keep };
  const found: FoundPlace = { name: street?.name ?? text.point, ...roundExact(tap), ...(street?.region ? { kind: 'street' as const, region: street.region } : {}) };
  const sub = known ? text.known(known.name) : address ? text.from(distanceText(tap, address), address.name) : street?.region ?? text.tapElsewhere;
  return { found, exact: true, sub, ...keep };
}

const sameWord = (a: string, b: string) => a.trim().toLocaleLowerCase('nl') === b.toLocaleLowerCase('nl');

export const keepChoices = (places: readonly Place[]): KeepAs[] => (places.some((p) => sameWord(p.name, text.work)) ? ['home', 'name'] : ['work', 'home', 'name']);

/** The new place. Thuis is not made here: that one moves through storage/route/routeStart.ts#saveRouteStartPoint. */
export function spotToSave({ spot, name, places, today, id }: { spot: StartSpot; name: string; places: readonly Place[]; today: string; id: string }): Place {
  const { found } = spot;
  const { lat, lon } = roundExact(found);
  // Without a street or a town there is no address, only the word for a point.
  const address = found.region ? clipName(placeAddress(found), PLACE_ADDRESS_MAX) : undefined;
  const asked = name.trim() || found.name;
  return { id, name: placeLabel({ name: asked, lat, lon, ...(found.region ? { region: found.region } : {}) }, places), lat, lon, ...(address && address !== asked ? { address } : {}), source: spot.exact ? 'map' : 'search', createdAt: today };
}

/** PDOK knows only the Netherlands; outside it a tap is not sent there. */
export const inNetherlands = ({ lat, lon }: RoutePoint): boolean => lat >= 50.7 && lat <= 53.7 && lon >= 3.2 && lon <= 7.3;
