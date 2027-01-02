// A proposed loop for a training. The source is in `source`; no field has the name of a vendor.

export interface RoutePoint {
  lat: number;
  lon: number;
  /** Metres above sea level; absent when the source gave no elevation. */
  ele?: number;
  /**
   * The point lies on a big road (only BRouter says so). A step counts only when both ends have it (`bigRoadMeters`).
   * In memory, and in the loops kept per start for three days: a stored route and a GPX file take position and elevation.
   */
  bigRoad?: true;
  /** The surface of the piece that ends at this point (only BRouter). Absent means unknown. In memory only. */
  surface?: 'paved' | 'unpaved';
  /** With surface 'unpaved': firm gravel, no soft path. In memory only. */
  gravel?: true;
}

export type RouteSource = 'brouter' | 'valhalla';

/**
 * Where the elevation of a line comes from when it is not the route planner. `kind` sets the threshold of the counter
 * (engine/route/elevation.ts): 'lidar' is a fine ground model, 'model30' a model of 30 m. `checked` means compared
 * with PDOK at the top and the foot, in the Netherlands only. 'ahn' is the bare ground itself, so it needs no check.
 */
export type HeightSource = 'mapterhorn' | 'ahn';
export type LineHeightKind = 'lidar' | 'model30';
export interface LineHeight {
  source: HeightSource;
  kind: LineHeightKind;
  checked?: 'pdok';
}

/** Without `height` the elevation is that of the route planner. */
export interface RoutedLine {
  source: RouteSource;
  points: RoutePoint[];
  height?: LineHeight;
}

/** Never throws: a line with elevation, or a reason. */
export type HeightAnswer = { ok: true; points: RoutePoint[]; height: LineHeight } | { ok: false; reason: RouteFailure | 'missing' | 'untrusted' };
export type HeightFn = (points: RoutePoint[]) => Promise<HeightAnswer>;

export type RouteFailure = 'offline' | 'timeout' | 'error' | 'unmapped';

export type RouteAnswer =
  | { ok: true; line: RoutedLine }
  // With 'unmapped' the index of the point without a path nearby, when the source tells it.
  | { ok: false; reason: RouteFailure; waypoint?: number };

/** A circle the route planner must avoid ("Vermijd dit stuk"). */
export interface AvoidArea {
  lat: number;
  lon: number;
  radiusM: number;
}

export interface RouteOptions {
  avoid?: AvoidArea[];
}

/** Never throws. The line may not touch the circles in `options.avoid`; each source translates them to its own form. */
export type RouteFn = (waypoints: RoutePoint[], options?: RouteOptions) => Promise<RouteAnswer>;

export type RouteStyle = 'simple' | 'adventure';

/**
 * A route over one hill: 'varied' goes down and up by other sides, 'steepest' keeps to the side with the most climb for
 * its time.
 */
export type HillKind = 'varied' | 'steepest';

/** A hill to run on: its top and the foot of one to three ways up, the best known one first. */
export interface HillSpot {
  top: RoutePoint;
  feet: RoutePoint[];
}

/**
 * What a route over one hill says about itself. `most`: the climb that fits in the time here, in metres; absent when not
 * the time was the limit. `lapM`: once more down and up, the shortest way, in flat metres.
 */
export interface HillRoute {
  kind: HillKind;
  most?: number;
  lapM: number;
  top: RoutePoint;
  /** Per way up a point halfway, and how often you take it. */
  sides: { at: RoutePoint; times: number }[];
}

/**
 * What the training asks. A run asks distance and climb. A walk also asks duration and pack; `ascentM` is then what
 * fits in the duration.
 */
export interface RouteTarget {
  distanceKm: number;
  ascentM: number;
  /** Duration of a walk in minutes; absent for a run. */
  minutes?: number;
  /** The backpack in kg, when the training asks for one. */
  packKg?: number;
  /** The climb the training asks, also when it does not fit in the duration. */
  askedAscentM?: number;
  /** The pace used for the time of a loop. Only for a walk, in memory only. */
  rates?: WalkRates;
  /**
   * How a run becomes a time: your pace on the flat, and the kilometres you would run on the flat in the minutes of the
   * training. Without `flatKm` the training asks a distance. `minutes` are the training's own; `moved` says that Langer or
   * Korter changed the length searched, so a sentence never calls that length the training. Absent for a walk. In memory
   * only.
   */
  run?: { paceSecKm: number; flatKm?: number; minutes?: number; moved?: boolean };
  /** A walk you plan yourself, not a training: the sentences of the planner then say "je wandeling". In memory only. */
  plannedWalk?: boolean;
  /** You chose "Vlak" for your walk: the climb counts in the choice of the loop (`missScore`). */
  flat?: boolean;
  /**
   * true: a hill training, so "Heen en weer" repeats the slope and comes first. false: a normal training with climb, so
   * "Heen en weer" goes out and back once and "Rondje" comes first. Absent: no climb, or an older target. In memory
   * only.
   */
  hillRepeats?: boolean;
  /**
   * How much longer than the distance a loop for a run may be; 0.03 is 3 percent. Absent means CLOSE_ENOUGH, which a
   * walk always uses because its duration says the rest. In memory only.
   */
  overLimit?: number;
  /**
   * How much shorter or longer a loop may be before the difference is shown, and how much of it may be doubled
   * outside the approach. Absent means the advice. In memory only.
   */
  loopBand?: number;
  loopRepeat?: number;
}

/** The walking pace of a loop, on your own climbing pace or on the walking norm. */
export interface WalkRates {
  flatKmh: number;
  upMph: number;
  downMph: number;
  basis: 'own' | 'norm';
  /**
   * The backpack that was counted. Only with your own pace, a known pack weight on your climbs and a known body
   * weight. Absent: the time ignores the backpack.
   */
  packKg?: number;
}

export interface RouteProposal {
  style: RouteStyle;
  source: RouteSource;
  /** Where the elevation comes from when it is not the route planner. In memory only. */
  height?: LineHeight;
  points: RoutePoint[];
  distanceM: number;
  ascentM: number;
  /** Simple loop: how often the same slope, and its height and length. Absent: out and back over flat ground. */
  repeats?: number;
  climbM?: number;
  climbLengthM?: number;
  /** Adventurous loop: the number of different slopes on the way. */
  hills?: number;
  /** The part of the loop you walk twice, 0 to 1. */
  repeatedShare: number;
  /** How far the nearest path is from the start, when that is far; that piece is a straight line. */
  startGapM?: number;
  /**
   * The climb the training asks. When it is set, the climb of the loop is always shown, also when it is nearly flat.
   */
  targetAscentM?: number;
  /** Number of dead ends: pieces you walk in and out again. Out and back has one, a real loop none. */
  deadEnds?: number;
  /** Metres along a big road, when the source tells it and there are any. */
  bigRoadM?: number;
  /** Simple loop with repeats: where the slope lies, in metres along the loop, the first time up. */
  climbFromM?: number;
  climbToM?: number;
  /**
   * A simple loop that starts at the foot of the slope: the straight distance from your place to that foot. You get
   * there yourself. In memory only.
   */
  footStartM?: number;
  /**
   * Collecting climb stopped because the loop would get longer than `ascentCapFactor` times the training. In memory
   * only.
   */
  ascentCapped?: boolean;
  ascentCapFactor?: number;
  /** Stopped at the highest number of repeats (MAX_REPEATS) and not at the distance. */
  ascentCapRepeats?: number;
  /** A simple loop over the hill you chose; `repeats` is then how often you go up, whatever the side. In memory only. */
  hill?: HillRoute;
  /** The plain fact about this loop and what is possible, for example that there are no hills nearby. */
  notice?: string;
}
