// The proposal to lower the climb of one planned training to what the area offers
// (2026-12-13-climbing-proposal.md). Holds on this device until the day has passed; goal and template
// do not change. Pure: storage is in storage/running/ascentAsk.ts.

import type { RouteTarget } from '../../models/route';
import { MAX_REPEATS, MIN_ASCENT_TARGET_M, MIN_CLIMB_M, SHORT_ASCENT, askedAscent, type TerrainFound } from '../route/planner/planInput';
import type { OutdoorPlus } from '../route/routeClimbPlan';
import { addDays } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';

export interface AscentAsk {
  /** The day of the planned training; after it the choice lapses. */
  date: string;
  /** "Akkoord": the ask is lowered from `from` to `to` metres. */
  lowered?: { from: number; to: number };
  /** "Niet nu": the ask stays `declined` metres and is not proposed again for that number. */
  declined?: number;
}
export type AscentAsks = Record<string, AscentAsk>;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_ENTRIES = 60;
const meters = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10000;

function cleanAsk(raw: unknown): AscentAsk | undefined {
  const a = raw as Partial<AscentAsk> | null | undefined;
  if (!a || typeof a !== 'object' || typeof a.date !== 'string' || !ISO_DAY.test(a.date)) return undefined;
  const l = a.lowered as Partial<{ from: number; to: number }> | undefined;
  const lowered = l && typeof l === 'object' && meters(l.from) && meters(l.to) && l.to < l.from ? { from: l.from, to: l.to } : undefined;
  const declined = meters(a.declined) ? a.declined : undefined;
  if (!lowered && declined === undefined) return undefined;
  return { date: a.date, ...(lowered ? { lowered } : {}), ...(declined !== undefined ? { declined } : {}) };
}

/** Whatever is not valid in the stored map is dropped. */
export function cleanAsks(raw: unknown): AscentAsks {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: AscentAsks = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const a = cleanAsk(value);
    if (a) out[id] = a;
  }
  return out;
}

/** A training moved to another day starts over. */
export function askFor(map: AscentAsks, sessionId: string | undefined, date: string, today: string): AscentAsk | undefined {
  if (!sessionId) return undefined;
  const a = map[sessionId];
  return a && a.date === date && a.date >= today ? a : undefined;
}

/** Sets or clears the choice of one training; past days and anything above the cap are dropped. */
export function withAsk(map: AscentAsks, sessionId: string, ask: AscentAsk | undefined, today: string): AscentAsks {
  const next: AscentAsks = { ...map };
  if (ask) next[sessionId] = ask;
  else delete next[sessionId];
  const from = addDays(today, -1);
  const kept = Object.entries(next).filter(([, a]) => a.date >= from).sort((x, y) => (x[1].date < y[1].date ? 1 : -1)).slice(0, MAX_ENTRIES);
  return Object.fromEntries(kept);
}

/** The lowered number after "Akkoord". */
export const loweredAscent = (ask: AscentAsk | undefined): number | undefined => ask?.lowered?.to;

/** For readers without the route sheet: the same rules as askFor. */
export const loweredAscentFor = (map: AscentAsks | undefined, sessionId: string | undefined, date: string, today: string): number | undefined =>
  map ? loweredAscent(askFor(map, sessionId, date, today)) : undefined;

const round10 = (v: number) => Math.round(v / 10) * 10;
const hm = (v: number) => `${formatNumberNL(round10(v), 0)} m`;

/** One "Niet nu" for the climb of a training, whatever was offered: less climb or the flat version. */
export const ascentDeclined = (ask: AscentAsk | undefined, askedM: number): boolean => ask?.declined === round10(askedM);
/** What "Niet nu" stores. */
export const declineAscent = (date: string, askedM: number): AscentAsk => ({ date, declined: round10(askedM) });

export interface AscentAskInput {
  // The training as it asks now, lowering included.
  target: RouteTarget;
  // The highest climb of the loops found; absent without a loop.
  bestAscentM: number | undefined;
  found?: TerrainFound;
  // The row "Buiten plus": a hill or stairs from the guide, or the treadmill.
  plus?: OutdoorPlus;
  ask?: AscentAsk;
  // Setting "Hoogtemeters verlagen voorstellen"; absent is on.
  enabled: boolean;
  // A route over the hill gives the climb that fits in the time: nothing to lower.
  overHill?: boolean;
}

export type AscentAskView =
  | { kind: 'offer'; from: number; to: number; question: string; ways: string[] }
  | { kind: 'lowered'; from: number; to: number; line: string };

export const OFFER_TITLE = 'Minder hoogtemeters';
export const TREADMILL_COUNT_LINE = 'Op de loopband met helling telt het als schatting, niet als gemeten hoogtemeters.';

/** The ways to still reach the asked metres, in this order: repeat the same hill, drive there, the treadmill.
 * A way without grounds is left out. */
export function ascentWays(asked: number, found: TerrainFound | undefined, plus: OutdoorPlus | undefined): string[] {
  const ways: string[] = [];
  if (found && found.hills > 0 && found.tallestM !== undefined && found.tallestM >= MIN_CLIMB_M) {
    const reps = Math.ceil(asked / found.tallestM);
    if (reps <= MAX_REPEATS) ways.push(`Dezelfde helling herhalen: ${formatNumberNL(Math.round(found.tallestM), 0)} m boven je plek, ${reps} keer op en neer.`);
  }
  if (plus?.kind === 'spot') ways.push(`Ernaartoe gaan: ${plus.spotLine}`);
  if (plus?.kind === 'treadmill') ways.push(TREADMILL_COUNT_LINE);
  return ways;
}

export function ascentAsk(i: AscentAskInput): AscentAskView | undefined {
  if (!i.enabled || i.target.plannedWalk || i.target.minutes !== undefined) return undefined;
  const lowered = i.ask?.lowered;
  if (lowered) return { kind: 'lowered', from: lowered.from, to: lowered.to, line: `De training vraagt voor nu ${hm(lowered.to)} in plaats van ${hm(lowered.from)}.` };
  const asked = askedAscent(i.target);
  if (i.overHill || asked < MIN_ASCENT_TARGET_M || i.bestAscentM === undefined || i.bestAscentM >= asked * SHORT_ASCENT) return undefined;
  if (ascentDeclined(i.ask, asked)) return undefined;
  const to = round10(i.bestAscentM);
  if (to < MIN_ASCENT_TARGET_M || to >= asked) return undefined;
  return {
    kind: 'offer',
    from: round10(asked),
    to,
    question: `Hier haal je ongeveer ${hm(to)}; de training vraagt ${hm(asked)}. Vraag voor deze training ${hm(to)}?`,
    ways: ascentWays(asked, i.found, i.plus),
  };
}
