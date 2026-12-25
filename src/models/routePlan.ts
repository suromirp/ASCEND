// What you choose yourself on top of the fixed stages of data/gr5Stages.ts, and the agreement with home. Both stay on
// the phone and travel in the backup.

/** The GR5, of which the app knows the stages, or any other route. */
export type StageRoute = 'gr5' | 'own';

export const SLEEP_KINDS = ['tent', 'bivak', 'camping', 'gite'] as const;
export type SleepKind = (typeof SLEEP_KINDS)[number];

export const SLEEP_LABEL: Record<SleepKind, string> = {
  tent: 'Tent',
  bivak: 'Bivak bij refuge',
  camping: 'Camping',
  gite: 'Gîte',
};

/** A stage without a choice is a walking day without a chosen place to sleep. */
export interface StageChoice {
  sleep?: SleepKind;
  /** Walk this stage and the next as one day. */
  mergeWithNext?: boolean;
  /** A rest day after this stage, at the place where you sleep. */
  restAfter?: boolean;
}

export interface RoutePlan {
  /** The key is the stage id from data/gr5Stages.ts, for example "t2e6". */
  choices: Record<string, StageChoice>;
  updatedAt: string;
}

export const EMPTY_ROUTE_PLAN: RoutePlan = { choices: {}, updatedAt: '' };

export type SatelliteAnswer = 'ja' | 'nee' | 'nog-niet';

/** The agreement with home, filled in by the user. None of it is in the repository. */
export interface SoloPlan {
  /** Who the letter is for, for example a first name or "mam". */
  who: string;
  /** "HH:MM", the time at which home expects a message every day. */
  checkInTime: string;
  /** What home does when the message does not come. */
  ifMissing: string;
  satellite: SatelliteAnswer | '';
  /** Which device, or how you reach home without one. */
  satelliteNote: string;
  /** Colour of tent, backpack and jacket, and what else you carry. */
  gear: string;
  /** Per goal id where you walk and sleep each day, on a route the app has no stages of. */
  ownRoutes?: Record<string, string>;
  updatedAt: string;
}

export const EMPTY_SOLO_PLAN: SoloPlan = {
  who: '',
  checkInTime: '',
  ifMissing: '',
  satellite: '',
  satelliteNote: '',
  gear: '',
  updatedAt: '',
};
