// Where the buttons for a tapped spot stand on the map above the panel: at the bottom, or at the top under the map
// switch, never on the spot and over as little of the loop as possible. Pure, in pixels of the map.

export interface Pixel { x: number; y: number }

// The map switch and the round buttons stand above and right of the upper place.
export const TAP_ROWS_TOP_PX = 60;
// The space the upper place leaves for the column of round buttons.
export const TAP_ROWS_RIGHT_PX = 60;
// As near as this to the spot, a finger and its ring, counts as on it.
const SPOT_PX = 24;
// The spot weighs more than any length of loop.
const ON_SPOT = 1_000_000;

interface Box { left: number; top: number; right: number; bottom: number }
const inside = (p: Pixel, b: Box, margin = 0): boolean => p.x >= b.left - margin && p.x <= b.right + margin && p.y >= b.top - margin && p.y <= b.bottom + margin;

/**
 * True when the upper place is the better one. `bottom` is how far above the lower edge of the map the lower place
 * ends, `height` how high the buttons are. A tie, or nothing known, keeps them at the bottom.
 */
export function tapRowsAtTop(i: { spot: Pixel | undefined; loop: readonly Pixel[]; width: number; mapHeight: number; bottom: number; height: number }): boolean {
  const { spot, loop, width, mapHeight, bottom, height } = i;
  if (!spot || !(height > 0) || !(mapHeight > 0)) return false;
  const low: Box = { left: 0, right: width, bottom: mapHeight - bottom, top: mapHeight - bottom - height };
  const high: Box = { left: 0, right: width - TAP_ROWS_RIGHT_PX, top: TAP_ROWS_TOP_PX, bottom: TAP_ROWS_TOP_PX + height };
  const cost = (b: Box) => loop.filter((p) => inside(p, b)).length + (inside(spot, b, SPOT_PX) ? ON_SPOT : 0);
  return cost(high) < cost(low);
}
