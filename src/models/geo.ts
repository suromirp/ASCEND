// Rounded to two decimals wherever a place of the user is stored; the coordinates of a stage are fixed data.

export interface GeoPoint {
  lat: number;
  lon: number;
}

export interface StageCoords {
  start: GeoPoint;
  end: GeoPoint;
  /** Points along the route, from start to end. */
  path?: GeoPoint[];
}
