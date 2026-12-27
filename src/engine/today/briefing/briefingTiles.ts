// The quiet rows of the Briefing (briefingRows.ts) as small tiles: a picture, a word and a few words below it. A line
// that says what to do does not fit one, so it gets a wide tile and stays whole.

import { capitalize } from '../../../utils/capitalize';
import { weatherText } from '../../../text/weather';
import { eveningText } from '../../../text/evening';
import type { WearItem } from '../../weather/clothing';
import type { BriefingRow, BriefingRowId } from './briefingModel';
import type { BriefingOutside } from './briefingOutside';
import { BRIEFING_TEXT } from './briefingText';

export interface BriefingTile {
  // The row it stands for: a tap opens what that row opened.
  row: BriefingRow;
  title: string;
  sub: string;
  // What to wear, as pictures.
  wear?: WearItem[];
  // The workout is on the watch.
  done?: boolean;
  warn?: boolean;
  wide?: boolean;
}

// Longer than this does not fit two short lines in a third of a small screen.
const TILE_CHARS = 26;
// Pictures of clothes beside each other in one tile.
const WEAR_SHOWN = 2;

/** `route`: the places nearby are on the route screen then, so they have no tile. `done`: nothing left to set or look for. */
export function briefingTiles(rows: readonly BriefingRow[], outside: BriefingOutside | undefined, { route, done = false }: { route: boolean; done?: boolean }): BriefingTile[] {
  const of = (id: BriefingRowId) => rows.find((r) => r.id === id);
  const tiles: BriefingTile[] = [];
  const weather = of('weather');
  if (weather && !done && outside && (outside.wear.length > 0 || outside.coverSkin)) {
    const [first, ...rest] = outside.wear.map((item) => weatherText.wear[item]);
    const sub = [...rest, ...(outside.coverSkin ? [eveningText.coverSkin] : [])].join(', ');
    tiles.push({ row: weather, title: capitalize(first ?? eveningText.coverSkin), sub: first ? sub : '', wear: outside.wear.slice(0, WEAR_SHOWN), ...(outside.coverSkin ? { warn: true } : {}) });
  }
  const fuel = done ? undefined : of('fuel');
  if (fuel) tiles.push({ row: fuel, title: fuel.title ?? BRIEFING_TEXT.fuel, sub: fuel.line });
  const watch = done ? undefined : of('watch');
  if (watch) {
    // Who ticks the training off is one line at the end of the panel.
    const line = watch.line.replace(`${BRIEFING_TEXT.watchTicks}.`, '').trim();
    const sub = line.includes('. ') ? line : line.replace(/\.$/, '');
    tiles.push({ row: watch, title: watch.label, sub, ...(line.startsWith(BRIEFING_TEXT.watchSent) ? { done: true } : {}), ...(watch.tone === 'warn' ? { warn: true } : {}) });
  }
  const stretch = of('stretch');
  if (stretch) tiles.push({ row: stretch, title: stretch.title ?? BRIEFING_TEXT.stretch, sub: stretch.sub ?? stretch.line });
  const spots = of('spots');
  if (spots && !route && !done) tiles.push({ row: spots, title: spots.label, sub: spots.line });
  return tiles.map((t) => (t.sub.length > TILE_CHARS || t.title.length > TILE_CHARS ? { ...t, wide: true } : t));
}
