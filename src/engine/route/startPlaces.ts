// The places beside the route on the start screen, for every training: where you are, and a few places from
// Trainingsplekken that give this training something, near and further away. Pure and local: the sum sends nothing.
// There is no fixed limit on the travel time; the minutes are on the card and the choice is yours.

import type { TrainingSpot } from '../../data/trainingSpots';
import type { RoutePoint, RouteTarget } from '../../models/route';
import { metersBetween } from './routeGeometry';
import { SAME_SPOT_M } from './placeSearch';
import { NEAR_PLACE_M } from './places';
import { DRIVE_CLIMB_M } from './placeAdvice';
import { MAX_REPEATS } from './planner/planInput';
import { askedSize, loopSize } from './planner/runTime';
import { driveMinutes, filterForTraining, roadKm, spotsForTraining, straightKm, walkMinutes, WALKABLE_ROAD_KM, type HomeLocation } from './trainingSpots';

/** More cards than this beside "where you are" and the row is a list again. */
export const START_PLACES_MAX = 3;
// The key of the card for your saved Thuis when you are somewhere else.
const HOME_CARD = 'home';
// A next card is worth its place when it is clearly further away than the last one, so the row shows near and far.
// In kilometres of road: minutes would mix up a bike ride and a drive.
const FURTHER_KM = 10;

/** How you get there, as the place advice counts it: on foot when it is close, else the drive. The maps app knows the bike and the train. */
export interface StartTravel {
  mode: 'walk' | 'drive';
  minutes: number;
  roadKm: number;
}

/** One way, estimated from the straight line. */
function startTravel(from: { lat: number; lon: number }, to: { lat: number; lon: number }): StartTravel {
  const straight = straightKm(from, to);
  const km = roadKm(straight);
  return km <= WALKABLE_ROAD_KM ? { mode: 'walk', minutes: walkMinutes(straight), roadKm: km } : { mode: 'drive', minutes: driveMinutes(straight), roadKm: km };
}

export interface StartPlaceCard {
  /** `origin` for where you are, else the id of the spot. */
  key: string;
  name: string;
  origin: boolean;
  /** Where you are is not known yet: a tap on this card asks the phone. */
  locate?: boolean;
  /** This card is your saved Thuis, or where you are when that is at Thuis. */
  home?: boolean;
  /** A place of your own that you kept. */
  placeId?: string;
  /** The address you kept it with. */
  address?: string;
  /** The route on the map starts here. */
  chosen: boolean;
  /** What the app advises for this training. */
  advised: boolean;
  point: RoutePoint;
  travel?: StartTravel;
  /** One climb at this place, in metres, when the list knows it. */
  climbM?: number;
  /** How long that climb is, one way. */
  climbLengthM?: number;
  /** "Stuwwal", "Duinen", "Trap". */
  kind?: string;
  /** Climbing on stairs, not on a hill. */
  stairs?: boolean;
}

const near = (a: RoutePoint, b: RoutePoint): boolean => metersBetween(a, b) <= NEAR_PLACE_M;
// The nearest of the spots around a point, so two spots close together never light each other's card.
const nearestTo = (point: RoutePoint | undefined, spots: readonly TrainingSpot[]): TrainingSpot | undefined =>
  point ? spots.filter((s) => near(point, s)).sort((a, b) => metersBetween(point, a) - metersBetween(point, b))[0] : undefined;

type Origin = HomeLocation & { label: string; home?: boolean; locate?: boolean };

/**
 * Where you are, for the first card, and where the travel time counts from. It is never read from the start of the
 * route: that can be a place you chose or one the app remembered. Without a position the card stays and `locate` says
 * that a tap asks for it; the row then counts from Thuis, or from the town of the weather. With "Ongeveer" (`approx`)
 * the phone is never asked and the town is where you are.
 */
export function startOrigin(i: { home?: RoutePoint; here?: RoutePoint; town?: RoutePoint; approx?: boolean; label: string }): Origin | undefined {
  const point = i.here ?? (i.approx ? (i.town ?? i.home) : (i.home ?? i.town));
  if (!point) return undefined;
  const at = { name: i.label, label: i.label, lat: point.lat, lon: point.lon };
  if (i.here && i.home && near(i.here, i.home)) return { ...at, home: true };
  return !i.here && !i.approx ? { ...at, locate: true } : at;
}

// Near first, then each next one clearly further or with more climb than all before it; what is left fills the row.
function spread(sorted: readonly TrainingSpot[], kmOf: (s: TrainingSpot) => number, max: number): TrainingSpot[] {
  const picked: TrainingSpot[] = [];
  for (const s of sorted) {
    if (picked.length >= max) break;
    const last = picked[picked.length - 1];
    const further = !last || kmOf(s) >= kmOf(last) + FURTHER_KM;
    const higher = (s.climbM ?? 0) > Math.max(0, ...picked.map((p) => p.climbM ?? 0));
    if (further || higher) picked.push(s);
  }
  for (const s of sorted) {
    if (picked.length >= max) break;
    if (!picked.includes(s)) picked.push(s);
  }
  return picked;
}

export interface StartPlacesInput {
  spots: readonly TrainingSpot[];
  /** Where you are (startOrigin). Without it (no Thuis, no town, no position) only "where you are", to ask for, and your own places. */
  origin: Origin | undefined;
  /** The name of the first card when `origin` is not known. */
  hereLabel?: string;
  /** The route starts where you are, as far as the app knows: no place and no point on the map is chosen. */
  atHere?: boolean;
  templateId: string;
  /** Where the route on the map starts now. */
  start: RoutePoint | undefined;
  /** You pointed at `start` yourself, so only a place on that very spot is the same one; else a loop may begin a little further on. */
  pointed?: boolean;
  /** What the advice says: stay where you are, or the place it names. Without advice no card has the star. */
  advised?: 'origin' | RoutePoint;
  /** You set that you never drive to a training: only places you can walk to, and the one the route already starts at. */
  noDrive?: boolean;
  /** Your saved Thuis, with its name. It gets a card of its own unless you are there. */
  home?: RoutePoint & { label: string; address?: string };
  /** Your own kept places, Thuis not among them: they come right after Thuis. */
  own?: readonly (RoutePoint & { id: string; name: string; address?: string })[];
}

export function startPlaceCards({ spots, origin, templateId, start, atHere, advised, noDrive, home, own = [], hereLabel, pointed }: StartPlacesInput): StartPlaceCard[] {
  const atStart = (p: RoutePoint): boolean => !!start && metersBetween(start, p) <= (pointed ? SAME_SPOT_M : NEAR_PLACE_M);
  const nearestSpot = (spots: readonly TrainingSpot[]) => nearestTo(start, spots.filter(atStart));
  if (!origin) {
    if (!hereLabel) return [];
    const at = start ?? own[0] ?? { lat: 0, lon: 0 };
    const mine = atHere || !start ? undefined : own.filter(atStart).sort((a, b) => metersBetween(start, a) - metersBetween(start, b))[0];
    return [
      { key: 'origin', name: hereLabel, origin: true, locate: true, chosen: false, advised: false, point: { lat: at.lat, lon: at.lon } },
      ...own.map((p): StartPlaceCard => ({ key: p.id, placeId: p.id, name: p.name, ...(p.address ? { address: p.address } : {}), origin: false, chosen: p === mine, advised: false, point: { lat: p.lat, lon: p.lon } })),
    ];
  }
  const filter = filterForTraining(templateId);
  // A place you can walk to in a few minutes is where you are, and one you kept has its own card.
  const all = filter ? spotsForTraining([...spots], origin, filter).filter((s) => !near(origin, s) && !own.some((p) => near(p, s))) : [];
  // Two places can lie close together, such as home and work in one town: the nearest one is where the route starts.
  const startedHome = !atHere && !!start && !!home && !origin.home && atStart(home) && [...own, ...all].every((p) => metersBetween(start, home) < metersBetween(start, p));
  const startedOwn = atHere || startedHome || !start ? undefined : own.filter(atStart).sort((a, b) => metersBetween(start, a) - metersBetween(start, b))[0];
  // A hill you chose for its climb stands in the row, also when it is not one for this kind of training.
  if (!atHere && !startedHome && !startedOwn && !nearestSpot(all)) {
    const hill = nearestSpot(spots.filter((s) => s.climbM !== undefined && !near(origin, s)));
    if (hill) all.push(hill);
  }
  const started = atHere || startedHome ? undefined : nearestSpot(all);
  const fitting = noDrive ? all.filter((s) => s === started || startTravel(origin, s).mode === 'walk') : all;
  const travels = new Map(fitting.map((s) => [s.id, startTravel(origin, s)]));
  const kmOf = (s: TrainingSpot) => travels.get(s.id)?.roadKm ?? 0;
  const advisedSpot = advised && advised !== 'origin' ? nearestTo(advised, fitting) : undefined;
  const chosenSpot = atHere || startedHome ? undefined : nearestSpot(fitting);
  // The first card is lit only when the route really starts there: a start tapped on the map is neither. Without a
  // position only `atHere` can say so, because the row then counts from somewhere you may not be.
  const atOrigin = atHere ?? (!origin.locate && !startedHome && !chosenSpot && !startedOwn && (!start || atStart(origin)));
  // Thuis is a place like the others unless you are there.
  const away = home && !origin.home ? home : undefined;
  const homeCard: StartPlaceCard[] = away
    ? [{ key: HOME_CARD, name: away.label, ...(away.address ? { address: away.address } : {}), origin: false, home: true, chosen: startedHome || (!atOrigin && !chosenSpot && !startedOwn && atStart(away)), advised: false, point: { lat: away.lat, lon: away.lon }, ...(origin.locate ? {} : { travel: startTravel(origin, away) }) }]
    : [];
  const ownCards: StartPlaceCard[] = own.map((p) => ({ key: p.id, placeId: p.id, name: p.name, ...(p.address ? { address: p.address } : {}), origin: false, chosen: p === startedOwn && !atOrigin, advised: false, point: { lat: p.lat, lon: p.lon }, ...(near(origin, p) ? {} : { travel: startTravel(origin, p) }) }));
  // The row stays the same while you look around: near and far first, and what the advice names or what you chose
  // takes the place of the last card only when it is not in the row yet.
  const row = spread(fitting, kmOf, START_PLACES_MAX);
  for (const must of [advisedSpot, chosenSpot]) {
    if (!must || row.includes(must)) continue;
    const drop = [...row].reverse().find((s) => s !== advisedSpot && s !== chosenSpot);
    if (drop) row.splice(row.indexOf(drop), 1, must);
    else if (row.length < START_PLACES_MAX) row.push(must);
  }
  const shown = [...row].sort((a, b) => kmOf(a) - kmOf(b));
  const cards: StartPlaceCard[] = shown.map((s) => {
    const travel = travels.get(s.id);
    return {
      key: s.id,
      name: s.name,
      origin: false,
      chosen: s === chosenSpot,
      advised: s === advisedSpot,
      point: { lat: s.lat, lon: s.lon },
      ...(travel ? { travel } : {}),
      ...(s.climbM !== undefined ? { climbM: s.climbM } : {}),
      ...(s.climbs?.[0]?.lengthM ? { climbLengthM: s.climbs[0].lengthM } : {}),
      ...(s.kind ? { kind: s.kind } : {}),
      ...(s.stairs ? { stairs: true } : {}),
    };
  });
  const first: StartPlaceCard = { key: 'origin', name: origin.label, origin: true, ...(origin.home ? { home: true } : {}), ...(origin.locate ? { locate: true } : {}), chosen: atOrigin, advised: advised === 'origin' && atOrigin, point: { lat: origin.lat, lon: origin.lon } };
  return [first, ...homeCard, ...ownCards, ...cards];
}

const CLIMB_PLACES_MAX = 2;

/**
 * A place of the row with more climb than the loop on the screen: how often you go up there in the time of the training
 * and what that gives in metres. Without the length of its climb neither is known and only the hill itself shows.
 */
export type ClimbPlace = StartPlaceCard & { fit?: { times: number; ascentM: number } };

/** How often a climb fits in the training, never more than the training asks; 0 when not even once. */
export function climbFit(climbM: number, lengthM: number, askedM: number, target: RouteTarget): { times: number; ascentM: number } {
  const fits = Math.floor(askedSize(target) / loopSize({ distanceM: 2 * lengthM, ascentM: climbM }, target));
  const times = Math.min(Math.ceil(askedM / climbM), fits, MAX_REPEATS);
  return { times, ascentM: times * climbM };
}

// So much more climb than the loop on the screen makes another place worth the way.
const MORE_CLIMB = 1.2;

/**
 * Which places of the row give more climb than the loop on the screen (`gotM`): a real hill (no stairs) of
 * `DRIVE_CLIMB_M` or more, within your drive limit. The most climb within the time first, up to what the training asks,
 * then the fewest times up, then on foot before driving, then the shortest way; a hill without a known length last.
 * `driveLimitMin` 0 means you do not drive, so only walking distance; undefined is no limit. The one the route starts at
 * is no offer. It chooses nothing and changes no training.
 */
export function placesWithClimb(i: { cards: readonly StartPlaceCard[]; askedM: number; gotM: number; target: RouteTarget; driveLimitMin: number | undefined }): ClimbPlace[] {
  const { cards, askedM, gotM, target, driveLimitMin } = i;
  const climb = (c: ClimbPlace) => Math.min(c.fit?.ascentM ?? 0, askedM);
  return cards
    .filter((c) => !c.origin && !c.home && !c.chosen && !c.stairs && (c.climbM ?? 0) >= DRIVE_CLIMB_M)
    .filter((c) => c.travel && (c.travel.mode === 'walk' || driveLimitMin === undefined || (driveLimitMin > 0 && c.travel.minutes <= driveLimitMin)))
    .map((c): ClimbPlace => ({ ...c, advised: false, ...(c.climbLengthM ? { fit: climbFit(c.climbM as number, c.climbLengthM, askedM, target) } : {}) }))
    .filter((c) => !c.fit || c.fit.ascentM > gotM * MORE_CLIMB)
    .sort((a, b) => climb(b) - climb(a) || (a.fit?.times ?? 0) - (b.fit?.times ?? 0) || Number(a.travel?.mode === 'drive') - Number(b.travel?.mode === 'drive') || (a.travel?.minutes ?? 0) - (b.travel?.minutes ?? 0) || a.key.localeCompare(b.key))
    .slice(0, CLIMB_PLACES_MAX);
}

/**
 * The way to the place the route starts at, when that is somewhere else. Not when you are already there: `here` is
 * your position when the phone knows it, and then getting there is done.
 */
export function wayThere(cards: readonly StartPlaceCard[], here: RoutePoint | undefined): { mode: StartTravel['mode']; url: string } | undefined {
  const chosen = cards.find((c) => c.chosen && !c.origin);
  if (!chosen?.travel || (here && near(here, chosen.point))) return undefined;
  return { mode: chosen.travel.mode, url: travelUrl(chosen.point, chosen.travel.mode) };
}

const TRAVEL_MODE: Record<StartTravel['mode'], string> = { walk: 'walking', drive: 'driving' };

/** The way there in the maps app of the phone, which also knows the way by public transport. Only the destination goes along. */
function travelUrl(to: RoutePoint, mode: StartTravel['mode']): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lon}&travelmode=${TRAVEL_MODE[mode]}`;
}

/** A place from Trainingsplekken: the app knows it already, so there is nothing to keep about it. */
export const isListedPlace = (spots: readonly TrainingSpot[], point: RoutePoint | undefined): boolean => nearestTo(point, spots) !== undefined;
