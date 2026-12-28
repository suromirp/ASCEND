// What lies around a place for a hill or stair training. A cache on this device, never in a backup.

import type { WeatherPlace } from './weather';

/** 'water' and 'wood' (forest, park or green) only serve the kind of scenery under "Andere route". */
export type TerrainKind = 'hill' | 'steps' | 'dirt_path' | 'sports_ground' | 'track' | 'water' | 'wood';

export interface TerrainFeature {
  kind: TerrainKind;
  /** Position of the feature itself, public map data, to four decimals. */
  lat: number;
  lon: number;
  /** In a straight line from the rounded place. */
  distanceM: number;
  /** How much higher than the place, for a hill or slope. Absent without elevation data. */
  heightM?: number;
}

export interface NearbyTerrain {
  source: 'osm';
  fetchedAt: string;
  /** Rounded to two decimals, as for the weather. */
  place: WeatherPlace;
  radiusM: number;
  features: TerrainFeature[];
  /**
   * Water and forest were asked for as well. Absent: only slopes, stairs and paths, so the kind of scenery needs its
   * own request.
   */
  scenery?: true;
  /**
   * Only in an answer, never stored: the map is out of date, or comes from a stored place nearby because this one did
   * not arrive. The planner then calls it an old map.
   */
  stale?: true;
}

// Why the map did not arrive, per server tried. It holds no address and no place.
// - timeout: no answer within the limit, or the server reports that its own time ran out.
// - refused: an error status, such as 429 (too many requests) or 504 (too busy).
// - network: no connection while the phone has a network (dropped, refused by the browser, or CORS).
// - offline: the phone had no network.
// - unreadable: an answer without a usable list.
type TerrainFailureKind = 'timeout' | 'refused' | 'network' | 'offline' | 'unreadable';

export interface TerrainServerFailure {
  server: 'main' | 'spare';
  kind: TerrainFailureKind;
  status?: number;
  /** How long the attempt took. */
  ms: number;
}

export interface TerrainFailure {
  at: string;
  tries: TerrainServerFailure[];
  /** The search stopped waiting after this many seconds; the map can still arrive later. */
  gaveUpAfterS?: number;
}
