// The panel under the map where you choose a route before the start, the pure part: its three sizes, what a swipe or
// a tap on the grip does, and the few numbers it shows. Plans and stores nothing.

import type { RouteProposal, RouteTarget } from '../../models/route';
import { MIN_ASCENT_TARGET_M, SHORT_ASCENT, askedAscent } from './planner/planInput';
import { isNearlyFlat } from './elevation';
import { closeOnTime, isTimedRun, timeOffMatters } from './planner/loopBand';
import { askedRunMinutes, runMinutes } from './planner/runTime';
import { routeFigures } from './routeAlternatives';

/** `strip`: time, distance and the main button. `half`: the route and the buttons. `open`: everything. */
export type TraySize = 'strip' | 'half' | 'open';
const ORDER: readonly TraySize[] = ['strip', 'half', 'open'];
/** The size the panel opens with: the route and the buttons, and the map keeps most of the screen. */
export const TRAY_START: TraySize = 'half';
/** A finger moves this far on the grip before the panel takes the next size. */
export const SWIPE_STEP_PX = 22;

/** One size larger or smaller, never past the ends. */
export function steppedSize(size: TraySize, dir: 'larger' | 'smaller'): TraySize {
  const at = ORDER.indexOf(size) + (dir === 'larger' ? 1 : -1);
  return ORDER[Math.max(0, Math.min(ORDER.length - 1, at))];
}

/** A swipe on the grip: up makes the panel larger, down smaller; a small move is no swipe. */
export function swipedSize(size: TraySize, dyPx: number): TraySize {
  if (Math.abs(dyPx) < SWIPE_STEP_PX) return size;
  return steppedSize(size, dyPx < 0 ? 'larger' : 'smaller');
}

/** How far past the middle between two sizes the finger must go before the content switches: a trembling finger switches nothing. */
const HOLD_SIZE_PX = 20;
/** A short move steps a size only when it is this quick: a slow pull that stops short goes back to where it was. */
const FLICK_MS = 400;
/** From this many pixels a touch on the grip is a drag and no longer a tap. */
export const DRAG_START_PX = 10;

/**
 * The size that belongs to a height while the finger holds the panel: the nearest of the three, but the size it shows
 * now stays until the finger is clearly past the middle. The panel itself follows the finger; this only says which
 * content it shows on the way.
 */
export function sizeAtHeight(heightPx: number, rest: Record<TraySize, number>, now?: TraySize): TraySize {
  const low = (rest.strip + rest.half) / 2;
  const high = (rest.half + rest.open) / 2;
  const hold = (edge: number, below: TraySize, above: TraySize) => edge + (now === below ? HOLD_SIZE_PX : now === above ? -HOLD_SIZE_PX : 0);
  if (heightPx < hold(low, 'strip', 'half')) return 'strip';
  if (now === 'strip' && heightPx < low + HOLD_SIZE_PX) return 'strip';
  return heightPx < hold(high, 'half', 'open') ? 'half' : 'open';
}

/**
 * The size the panel rests at when the finger lets go: the one it shows. A quick flick that did not reach another
 * size still steps one, the way a short swipe did; a slow pull that stops short goes back.
 */
export const releasedSize = (from: TraySize, shown: TraySize, dyPx: number, ms = 0): TraySize =>
  shown !== from ? shown : ms <= FLICK_MS ? swipedSize(from, dyPx) : from;

/** The height the panel has under the finger: never below the strip, never above open. */
export const heldHeight = (startPx: number, dyPx: number, rest: Record<TraySize, number>): number =>
  Math.min(rest.open, Math.max(rest.strip, startPx - dyPx));

/** A tap on the grip: always a visible change, larger until the panel is open and then round to the strip, so a tap or a key reaches every size. */
export function tappedSize(size: TraySize): TraySize {
  return size === 'open' ? 'strip' : steppedSize(size, 'larger');
}

/** What the numbers read of a route: a proposal, or a route that is kept with a training. */
export type RouteLike = Pick<RouteProposal, 'distanceM' | 'ascentM' | 'points' | 'targetAscentM'> & { hill?: unknown };

export interface TrayFacts {
  /** The expected minutes of this route for a run; absent for a walk or a fixed distance. */
  minutes?: number;
  km: number;
  /** The climb, when the route has measured heights. `short`: the training asks clearly more than this route gives. */
  climb?: { m: number; short: boolean; asked?: number };
  /** The minutes of the training, when this route is that close to them that it simply fits. */
  fits?: number;
  /** The minutes of the training, when this route is clearly off them: the panel shows both numbers. */
  off?: number;
}

/** The numbers of the chosen route as the panel shows them, rounded like the labels on the map. */
export function trayFacts(proposal: RouteLike, target: RouteTarget): TrayFacts {
  const figures = routeFigures(proposal);
  const minutes = runMinutes(proposal, target);
  const asked = isTimedRun(target) ? askedRunMinutes(target) : undefined;
  // Over a hill the route gives what fits in the time: the bar under the numbers says so, and nothing is amber.
  const short = !proposal.hill && target.ascentM >= MIN_ASCENT_TARGET_M && proposal.ascentM < target.ascentM * SHORT_ASCENT;
  return {
    km: figures.km ?? Math.round(proposal.distanceM / 100) / 10,
    ...(minutes !== undefined ? { minutes: Math.round(minutes) } : {}),
    ...(figures.ascentM !== undefined ? { climb: short ? { m: figures.ascentM, short, asked: Math.round(target.ascentM) } : { m: figures.ascentM, short } } : {}),
    ...(asked !== undefined && minutes !== undefined ? (closeOnTime(proposal, target) ? { fits: asked } : timeOffMatters(minutes, asked) ? { off: asked } : {}) : {}),
  };
}

/**
 * The numbers of a route you kept: the same, without how it falls short of the training. The climb is the stored one, by
 * the same rule as the Briefing (sessionRouteFacts), rounded to tens like there: a nearly flat number only counts as none when no climb is asked.
 */
export function keptFacts(route: RouteLike, target: RouteTarget): TrayFacts {
  const { off: _off, climb, ...facts } = trayFacts(route, target);
  const flat = askedAscent(target) < MIN_ASCENT_TARGET_M && isNearlyFlat(route.ascentM);
  return { ...facts, ...(climb ? { climb: { m: flat ? 0 : Math.round(route.ascentM / 10) * 10, short: false } } : {}) };
}

/** Which of Korter and Langer brings a route that is clearly off the time closer to the training. */
export function steerToTime(facts: TrayFacts): 'shorter' | 'longer' | undefined {
  if (facts.off === undefined || facts.minutes === undefined) return undefined;
  return facts.minutes > facts.off ? 'shorter' : 'longer';
}

/**
 * Where the row of places scrolls to on opening or after a choice: stay when the chosen card is in view, else so far
 * that it is, with a card (never a piece of one) at the left edge. `starts` are the left edges of the cards, `pad` the
 * space the row keeps at each side.
 */
export function rowScroll(starts: readonly number[], chosen: { start: number; end: number }, now: number, width: number, pad: number): number {
  if (chosen.start >= now + pad && chosen.end <= now + width - pad) return now;
  const least = chosen.end + pad - width;
  if (least <= 0) return 0;
  const at = starts.map((s) => s - pad).filter((s) => s >= least && s <= chosen.start - pad);
  return at.length > 0 ? Math.min(...at) : chosen.start - pad;
}

/**
 * How far the panel scrolls so that the route card does not end under the main button: `bottom` is the card's lower edge
 * measured from the top of what the panel shows, `view` that height, `now` the scroll. A card that fits comes into sight
 * to its last row; a taller one stays where it is, and the panel scrolls by hand. `must` is the lower edge of what has
 * to be in sight anyway, the first climb tiles: on a short screen the panel scrolls that far, never past the card's top.
 */
export function cardScroll(card: { height: number; bottom: number }, view: number, now: number, must?: number): number {
  if (card.height <= view) return card.bottom <= view ? now : now + Math.ceil(card.bottom - view);
  const top = card.bottom - card.height;
  return must === undefined || must <= view || top <= 0 ? now : now + Math.ceil(Math.min(must - view, top));
}

/**
 * The one quiet line of the route card beside the answer to a tap: why the other kind of route is not there, else where
 * the start deviates, else what was found around you, else an old map. `usual` are the start lines that only repeat
 * what the card of the chosen place already says.
 */
export function cardStatus(i: { failed?: string; startLine: string; usual: readonly string[]; found: readonly string[]; mapLine: string }): string | undefined {
  const start = i.startLine && !i.usual.includes(i.startLine) ? i.startLine : undefined;
  return i.failed || start || i.found[0] || i.mapLine || undefined;
}

/** The one message of the route card. */
export type CardMessage = 'answer' | 'climb' | 'better' | 'searching' | 'status';

/**
 * Which one message the route card says, so nothing important ends below the main button: the answer to your last tap,
 * else the climb choice, else the offer of a better loop, else that the search goes on, else the status line. What
 * gives way waits in the open panel.
 */
export function cardMessage(i: { answer: boolean; climb: boolean; better: boolean; searching: boolean; status: boolean }): CardMessage | undefined {
  return i.answer ? 'answer' : i.climb ? 'climb' : i.better ? 'better' : i.searching ? 'searching' : i.status ? 'status' : undefined;
}

/**
 * What the open panel says below the wishes: why a kind of route is missing and where the start deviates, each unless
 * the card says it at this moment. An answer or an offer in the card never takes them off the screen.
 */
export function panelLines(i: { why?: string; startLine: string; usual: readonly string[]; inCard: string | undefined }): string[] {
  const start = i.usual.includes(i.startLine) ? '' : i.startLine;
  return [i.why ?? '', start].filter((line) => line !== '' && line !== i.inCard);
}

// More than this under the drawing is a screen of text.
const DETAIL_LINES = 2;

/** The lines under the drawing in "Over deze route": the wind and an old map first, then what was found around you, then
 * the rest about this loop, and never more than two. */
export function detailLines(i: { wind: string; map: string; around: readonly string[]; loop: readonly string[] }): string[] {
  return [i.wind, i.map, ...i.around, ...i.loop].filter(Boolean).slice(0, DETAIL_LINES);
}
