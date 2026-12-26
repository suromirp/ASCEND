// "Andere lus", the pure part. Every choice except "Andersom" is one search through
// proposeAdventure, within MAX_ROUTE_CALLS. Deterministic; plans and stores nothing, the loop
// lives while the sheet is open.

import type { RoutePoint, RouteFn, RouteProposal } from '../../models/route';
import { runRouteText } from '../../text/runRoute';
import { formatNumberNL } from '../../utils/number';
import { insideAny, reverseProposal } from './routeAdjust';
import { bearing, loopRepeatedShare, metersBetween } from './routeGeometry';
import type { StartPlan } from './routeStart';
import { LOOP_HALF } from './planner/loopBand';
import { adventureVias, type Arc, type LoopKind } from './planner/loopVias';
import { notedOutcome, terrainFound } from './planner/outcomeNotes';
import { proposeAdventure } from './planner/roundLoop';
import type { PlanInput } from './planner/planInput';

const DIRECTION_LINE = 'Een nieuwe lus die die kant op gaat. Ligt daar niets, dan staat dat erbij.';

export type OtherLoopChoice = 'reverse' | 'otherSide' | 'north' | 'east' | 'south' | 'west' | LoopKind | 'via';

// The choices in the sheet, one explanation line per row; the four directions share
// `DIRECTION_LINE`.
export const OTHER_LOOP_CHOICES: { choice: OtherLoopChoice; label: string; line: string }[] = [
  { choice: 'reverse', label: 'Andersom', line: 'Dezelfde lus achterstevoren. Geen nieuwe zoektocht.' },
  { choice: 'otherSide', label: 'Een andere kant op', line: 'Een nieuwe lus die de kant van deze lus overslaat.' },
  { choice: 'north', label: 'Noord', line: DIRECTION_LINE },
  { choice: 'east', label: 'Oost', line: DIRECTION_LINE },
  { choice: 'south', label: 'Zuid', line: DIRECTION_LINE },
  { choice: 'west', label: 'West', line: DIRECTION_LINE },
  { choice: 'water', label: 'Langs water', line: 'Een nieuwe lus langs rivieren, kanalen en plassen.' },
  { choice: 'wood', label: 'Door bos of groen', line: 'Een nieuwe lus langs bos en parken.' },
  { choice: 'unpaved', label: 'Meer onverhard', line: 'Een nieuwe lus over zoveel mogelijk onverharde paden.' },
  { choice: 'via', label: 'Via een punt', line: 'Je tikt op de kaart waar de lus langs moet. Hij komt terug bij de start.' },
];

export const LOOP_KINDS: LoopKind[] = ['water', 'wood', 'unpaved'];
const isLoopKind = (c: OtherLoopChoice): c is LoopKind => c === 'water' || c === 'wood' || c === 'unpaved';

// Picking mode for "Via een punt": the line above the map and the buttons.
export const VIA_PICK_LINE = 'Tik waar de lus langs moet';
const VIA_NOTE = 'Deze lus gaat langs het punt dat je koos.';
const NOTHING_OF_KIND: Record<LoopKind, string> = {
  water: 'ligt geen water',
  wood: 'ligt geen bos of park',
  unpaved: 'liggen geen onverharde paden',
};

// What a new search sends, per start. The precision follows `findRoutes`: the route planner gets a precise start as it
// is and OpenStreetMap, with Open-Meteo for the hills, about 100 m for your current place; "Ongeveer" stays rounded for all.
const START_SENT: Record<StartPlan['kind'], string> = {
  here: 'Je plek van nu gaat precies naar de routeplanner, en op ongeveer 100 m naar OpenStreetMap en Open-Meteo (hoogte van heuvels).',
  home: 'Het punt van Thuis gaat precies naar de routeplanner, en bijna precies naar OpenStreetMap en Open-Meteo (hoogte van heuvels).',
  tap: 'Het punt dat je op de kaart koos gaat precies naar de routeplanner, en bijna precies naar OpenStreetMap en Open-Meteo (hoogte van heuvels).',
  place: 'De plek die je koos gaat precies naar de routeplanner, en bijna precies naar OpenStreetMap en Open-Meteo (hoogte van heuvels).',
  approx: 'Alleen je plek, afgerond op ongeveer een kilometer, gaat naar de routeplanner, OpenStreetMap en Open-Meteo (hoogte van heuvels).',
  locate: '',
  ask: '',
};

export const otherLoopSourcesLine = (start: StartPlan['kind'] | undefined): string =>
  ['Een nieuwe lus vraagt dezelfde routeplanner en dezelfde kaartgegevens als de eerste.', start ? START_SENT[start] : '', 'Kies je Via een punt, dan gaat dat punt ook naar de routeplanner.'].filter(Boolean).join(' ');

const DIRECTION: Record<'north' | 'east' | 'south' | 'west', { deg: number; where: string }> = {
  north: { deg: 0, where: 'het noorden' },
  east: { deg: 90, where: 'het oosten' },
  south: { deg: 180, where: 'het zuiden' },
  west: { deg: 270, where: 'het westen' },
};

// A direction keeps points within this many degrees of it.
export const DIRECTION_HALF_WIDTH = 90;
// "Een andere kant op" skips this many degrees on each side of the previous loop's farthest
// point.
export const SKIP_HALF_WIDTH = 60;
// The circle lies in the direction itself, and otherwise this many degrees beside it: its points stay on that side.
const DIRECTION_TURN = 40;
const OTHER_SIDE_TURN = 60;
// Search reach of the planner's first round, as a share of the distance (as in adventureVias).
const FIRST_REACH = 0.25;

export const isDirection = (c: OtherLoopChoice): c is 'north' | 'east' | 'south' | 'west' => c === 'north' || c === 'east' || c === 'south' || c === 'west';

// Same distance; the ascent is counted again because up becomes down.
export const reverseLoop = (p: RouteProposal): RouteProposal => reverseProposal(p);

// The heading of a loop: that of its farthest point from the start.
export function loopHeading(points: readonly RoutePoint[], start: RoutePoint): number | undefined {
  let far: RoutePoint | undefined;
  let farM = 0;
  for (const p of points) {
    const m = metersBetween(start, p);
    if (m > farM) {
      farM = m;
      far = p;
    }
  }
  return far ? bearing(start, far) : undefined;
}

const COMPASS = ['het noorden', 'het noordoosten', 'het oosten', 'het zuidoosten', 'het zuiden', 'het zuidwesten', 'het westen', 'het noordwesten'];
const compassWord = (deg: number): string => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

const km = (m: number) => {
  const r = Math.round(m / 100) / 10;
  return `${formatNumberNL(r, Number.isInteger(r) ? 0 : 1)} km`;
};

export type OtherLoopResult = { ok: true; proposal: RouteProposal; note?: string }
  // `final`: the same question gives the same answer, so there is nothing to try again.
  | { ok: false; line: string; final?: true };

const STAYS = 'De lus blijft zoals hij was.';

export function otherLoopFailLine(reason: string): string {
  if (reason === 'offline') return `Zonder netwerk kan er geen andere route komen. ${STAYS}`;
  if (reason === 'timeout') return `De routeplanner antwoordde niet op tijd. ${STAYS}`;
  return `Er is geen andere route gevonden. ${STAYS}`;
}

const around = (deg: number, turn: number): number[] => [deg, deg + turn, deg - turn].map((d) => (d + 360) % 360);

// A new loop with one planner search (at most MAX_ROUTE_CALLS calls, MAX_TIMED_LOOP_CALLS for a run on time). `previous` is read by "Een
// andere kant op". "Andersom" uses reverseLoop and does not come here.
export async function proposeOtherLoop(input: PlanInput, route: RouteFn, choice: Exclude<OtherLoopChoice, 'reverse'>, previous: RouteProposal, via?: RoutePoint): Promise<OtherLoopResult> {
  const found = terrainFound(input.terrain);
  const finish = (o: Awaited<ReturnType<typeof proposeAdventure>>, note?: string): OtherLoopResult => {
    const noted = notedOutcome(o, input.target, found);
    if (!noted.ok) return { ok: false, line: otherLoopFailLine(noted.reason) };
    return { ok: true, proposal: noted.proposal, ...(note ? { note } : {}) };
  };
  // A direction promises a loop: one that mostly comes back over its own way is not shown in place of a better one.
  // Nor is one that ended up on another side.
  const round = (o: Awaited<ReturnType<typeof proposeAdventure>>, side?: keyof typeof DIRECTION): OtherLoopResult => {
    if (!o.ok) return finish(o);
    const heading = loopHeading(o.proposal.points, input.start);
    const aside = side !== undefined && heading !== undefined && Math.abs(((heading - DIRECTION[side].deg + 540) % 360) - 180) > DIRECTION_HALF_WIDTH;
    const double = (o.proposal.deadEnds ?? 0) > 0 || loopRepeatedShare(o.proposal.points) > LOOP_HALF;
    return aside || double ? { ok: false, line: runRouteText.noGoodLoop[side ?? 'other'], final: true } : finish(o);
  };

  if (choice === 'via') {
    if (!via) return { ok: false, line: otherLoopFailLine('error') };
    if (insideAny(via, input.avoid)) return { ok: false, line: `Dat punt ligt in een stuk dat je vermijdt. ${STAYS}` };
    const out = await proposeAdventure(input, route, { via });
    if (!out.ok && (out.reason === 'unmapped' || out.reason === 'nothing')) return { ok: false, line: `Bij dat punt ligt geen pad dat de routeplanner kent. ${STAYS}` };
    return finish(out, VIA_NOTE);
  }

  if (isLoopKind(choice)) {
    // A saved place from before water and forest does not know them: say they are unknown, not
    // that there are none.
    if (!input.terrain || (choice !== 'unpaved' && input.terrain.scenery !== true)) return { ok: false, line: `Water en bos rond deze plek zijn nog niet opgehaald. ${STAYS}` };
    const radius = km(input.target.distanceKm * 1000 * FIRST_REACH);
    if (adventureVias(input, FIRST_REACH, undefined, choice).every((v) => v.pad)) return { ok: false, line: `Binnen ${radius} ${NOTHING_OF_KIND[choice]}. ${STAYS}` };
    return finish(await proposeAdventure(input, route, { kind: choice }));
  }

  if (choice === 'otherSide') {
    const heading = loopHeading(previous.points, input.start);
    return round(await proposeAdventure(input, route, heading === undefined ? {} : { headings: around(heading + 180, OTHER_SIDE_TURN) }));
  }

  const { deg, where } = DIRECTION[choice];
  const arc: Arc = { from: (deg - DIRECTION_HALF_WIDTH + 360) % 360, span: 2 * DIRECTION_HALF_WIDTH };
  const real = adventureVias(input, FIRST_REACH, arc).filter((v) => !v.pad);
  if (real.length === 0) {
    // Nothing to walk around in that direction: state the fact with the current loop. A search
    // without a direction would give the same loop, so nothing leaves the phone.
    const radius = km(input.target.distanceKm * 1000 * FIRST_REACH);
    const heading = loopHeading(previous.points, input.start);
    const differs = heading === undefined ? '' : ` De lus die er is gaat naar ${compassWord(heading)}.`;
    return finish({ ok: true, proposal: previous }, `Naar ${where} liggen binnen ${radius} geen paden of hellingen.${differs}`);
  }
  // A circle and not a fan of points: a fan comes back over the road it went out on.
  return round(await proposeAdventure(input, route, { headings: around(deg, DIRECTION_TURN) }), choice);
}
