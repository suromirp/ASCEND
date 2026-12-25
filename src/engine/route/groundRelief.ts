// The height difference of the ground around a place in the Netherlands, from the grid that ships with the app. The
// elevation tiles count trees as ground there, which makes a flat forest look like hills.

import type { GroundReliefFile } from '../../data/openPlaces/load';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const UNIT_M = 5;

/** In steps of 5 m, rounded down. Undefined outside the Netherlands and where the grid knows too little. */
export function groundReliefAt(file: GroundReliefFile, point: { lat: number; lon: number }): number | undefined {
  const row = file.rows[Math.round((file.north - point.lat) / file.dLat)];
  const col = Math.round((point.lon - file.west) / file.dLon);
  if (!row || col < 0) return undefined;
  let end = 0;
  for (const [, count, letter] of row.matchAll(/(\d*)([A-Za-z.])/g)) {
    end += Number(count || 1);
    if (col < end) return letter === '.' ? undefined : LETTERS.indexOf(letter) * UNIT_M;
  }
  return undefined;
}
