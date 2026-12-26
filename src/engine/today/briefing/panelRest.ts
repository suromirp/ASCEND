// How high the panel of the Briefing lies over the map at rest: so much of it that whole tiles show and the next one
// just peeks out, never a tile cut through its words. Pure; the screen measures and the panel scrolls.

/** The panel lies this far over the map, so its round corners have map behind them. */
export const PANEL_OVERLAP_PX = 16;
// The edge of the next tile that shows there is more.
const PEEK_PX = 26;
// The part of the screen the panel takes at rest, at least and at most.
const LEAST = 0.3;
const MOST = 0.58;

/**
 * The height of the panel at rest. `room`: what the map and the panel share. `ends`: where each block ends, measured
 * from the top of the panel. `whole`: the height of the panel with all of its content.
 */
export function panelRest(room: number, ends: readonly number[], whole: number): number {
  const most = Math.round(room * MOST);
  if (whole <= most) return Math.round(whole);
  const fits = ends.filter((end) => end + PEEK_PX <= most && end >= room * LEAST);
  return fits.length > 0 ? Math.round(Math.max(...fits)) + PEEK_PX : most;
}

// The map never gets lower than this: the weather, the start and the stop rules stand on it.
const LEAST_MAP_PX = 120;

/**
 * The height of the map with `lead` pixels of block above the numbers. The numbers stay where they are: a line that
 * comes above them takes its room from the map. `whole`: the height of the map with nothing above the numbers.
 */
export function mapAbove(whole: number, lead: number): number {
  return Math.max(LEAST_MAP_PX, whole - lead);
}

/** Where a tap on the grip brings the panel: up so far that a strip of map stays, or all the way when it is short. */
export function raisedScroll(rest: number, room: number, longest: number): number {
  return Math.max(0, Math.min(longest, room - rest - KEPT_MAP_PX));
}
// The strip of map with the weather on it.
const KEPT_MAP_PX = 72;
