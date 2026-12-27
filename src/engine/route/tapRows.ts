// The buttons for a tapped spot stand at the bottom of the map above the panel. A spot under or close to them is moved
// into sight above them, so a button never lies on what you tapped. Pure, in pixels of the map.

export interface Pixel { x: number; y: number }

// As near as this above the buttons, a finger and its ring, counts as under them.
const SPOT_PX = 24;
// How far above the buttons a moved spot stands, and never closer to the upper edge than this.
const ABOVE_PX = 40;
const EDGE_PX = 20;

/**
 * Where the tapped spot moves to, or undefined while it is in sight above the buttons. `bottom` is how far above the
 * lower edge of the map the buttons end, `height` how high they are. It moves to the left quarter of the map, clear of
 * the map switch and the round buttons on the right.
 */
export function liftedSpot(i: { spot: Pixel | undefined; width: number; mapHeight: number; bottom: number; height: number }): Pixel | undefined {
  const { spot, width, mapHeight, bottom, height } = i;
  if (!spot || !(height > 0) || !(mapHeight > 0)) return undefined;
  const top = mapHeight - bottom - height;
  if (spot.y < top - SPOT_PX) return undefined;
  return { x: width / 4, y: Math.max(EDGE_PX, top - ABOVE_PX) };
}
