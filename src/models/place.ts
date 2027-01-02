// A place is a point where a loop can start, with a name you know. A saved route always belongs to one place. Both
// travel in a backup as `places` and `savedRoutes`.

import type { RoutePoint, RouteSource, RouteStyle } from './route';

/** Shown as "Heuvel", "Trap", "Bos of zacht pad", "Vlak" and "Parkeren". */
export type PlaceFeature = 'hill' | 'stairs' | 'forest' | 'flat' | 'parking';
export const PLACE_FEATURES: readonly PlaceFeature[] = ['hill', 'stairs', 'forest', 'flat', 'parking'];

/**
 * 'fixed-point' is the old "Vast punt", 'here' your position at that moment, 'guide' the list Trainingsplekken, 'watch'
 * a run of your watch, 'import' a backup that did not say.
 */
export type PlaceSource = 'fixed-point' | 'map' | 'search' | 'here' | 'guide' | 'watch' | 'import';
export const PLACE_SOURCES: readonly PlaceSource[] = ['fixed-point', 'map', 'search', 'here', 'guide', 'watch', 'import'];

export interface Place {
  id: string;
  /** At most PLACE_NAME_MAX characters. */
  name: string;
  /** Five decimals, about a metre. */
  lat: number;
  lon: number;
  /** "Grote Markt 1, Groningen", when the search knew it. At most PLACE_ADDRESS_MAX characters. */
  address?: string;
  features?: PlaceFeature[];
  /** At most one place is home. It stays home for "Startpunt van je route" when you rename it. */
  home?: true;
  source: PlaceSource;
  /** ISO date. */
  createdAt: string;
}

/** 'proposal' comes from the Briefing, 'watch' from a run of your watch, 'import' from a backup that did not say. */
export type SavedRouteSource = 'proposal' | 'watch' | 'import';
export const SAVED_ROUTE_SOURCES: readonly SavedRouteSource[] = ['proposal', 'watch', 'import'];

/**
 * The planned training a route was chosen for. Whether it was walked is not stored: that follows from a SessionLog,
 * like the status of a session.
 */
export interface SavedRouteChoice {
  date: string;
  plannedSessionId: string;
}

export interface SavedRoute {
  id: string;
  placeId: string;
  /** Filled in as "Avontuurlijk 8,2 km" and editable. At most ROUTE_NAME_MAX characters. */
  name: string;
  source: SavedRouteSource;
  /** Only on a proposal. */
  style?: RouteStyle;
  /**
   * The route planner that found it, only on a proposal. An older route lacks it and cannot be chosen for a training
   * (`sessionRouteFromSaved`).
   */
  routeSource?: RouteSource;
  distanceM: number;
  ascentM: number;
  /**
   * At most ROUTE_MAX_POINTS points. Whether it is a loop is not stored: that follows from the first and last point
   * (`isLoopRoute`).
   */
  points: RoutePoint[];
  /** ISO date. */
  createdAt: string;
  chosenFor?: SavedRouteChoice[];
}

export const PLACE_NAME_MAX = 40;
export const PLACE_ADDRESS_MAX = 80;
export const ROUTE_NAME_MAX = 60;
export const ROUTE_MAX_POINTS = 800;
