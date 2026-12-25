// Guard rails for following your location: only a place called "Mijn locatie", only when
// permission was already given, and at most once an hour.

import type { WeatherPlace } from '../../models/weather';
import { weatherText } from '../../text/weather';

export const MY_LOCATION_NAME = 'Mijn locatie';
const LOCATION_CHECK_MINUTES = 60;

export type LocationPermission = 'granted' | 'denied' | 'prompt' | 'unknown';

export function isMyLocation(place: Pick<WeatherPlace, 'name'> | undefined): boolean {
  return place?.name === MY_LOCATION_NAME;
}

/** The stored name of your own location is Dutch; this is what the screen says. */
export const placeLabel = (name: string): string => (name === MY_LOCATION_NAME ? weatherText.myLocation : name);

export interface FollowInput {
  // The setting for following your location, on by default.
  enabled: boolean;
  place: Pick<WeatherPlace, 'name'> | undefined;
  permission: LocationPermission;
  lastCheckedAt: string | undefined;
  now: Date;
}

export type FollowSkip = 'uit' | 'eigen-plaats' | 'geen-toestemming' | 'te-vroeg';

// Why the place is not updated now, or undefined when it may.
export function followSkipReason(input: FollowInput): FollowSkip | undefined {
  if (!input.enabled) return 'uit';
  if (!isMyLocation(input.place)) return 'eigen-plaats';
  if (input.permission !== 'granted') return 'geen-toestemming';
  const last = input.lastCheckedAt ? Date.parse(input.lastCheckedAt) : NaN;
  if (Number.isFinite(last) && input.now.getTime() - last < LOCATION_CHECK_MINUTES * 60_000) return 'te-vroeg';
  return undefined;
}

export function myLocation(lat: number, lon: number): WeatherPlace {
  return { name: MY_LOCATION_NAME, lat, lon };
}

// Within a kilometre counts as not moved.
export function movedTo(current: Pick<WeatherPlace, 'lat' | 'lon'> | undefined, found: Pick<WeatherPlace, 'lat' | 'lon'>): boolean {
  if (!current) return true;
  return Math.abs(current.lat - found.lat) >= 0.005 || Math.abs(current.lon - found.lon) >= 0.005;
}
