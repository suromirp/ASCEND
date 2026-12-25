// The very light start for a beginner, week by week. Every number has an evidence label and a source. The ratios of
// jogging and walking follow Couch to 5K and the two GRONORUN schedules. To return to the normal plan in week 4, take
// the fourth week out of BEGINNER_LADDER.

import { ENDURANCE, src, type Sourced } from './goalKinds';

const DESIGN = 'ascend-admin/background/vision/design-beginner-very-light.md';
const DECISION = 'ascend-admin/docs/decisions/2026-11-15-beginner-ten-percent.md';
const BUILD_UP = 'ascend-admin/background/research/running-build-up.md';
export const WALK_JOG = 'ascend-admin/background/research/walking-and-jogging-for-beginners.md';
const STRENGTH = 'ascend-admin/background/research/notes/gr5-preparation/strength-programme.md';

const s = <T>(value: T, evidence: Sourced<T>['evidence'], file: string, part: string): Sourced<T> => ({ value, evidence, source: src(file, part) });

/** Minutes, in turn. `null` means running without walking breaks. */
export interface WalkJog {
  jog: number;
  walk: number;
}

export interface BeginnerLadderWeek {
  strengthMinutes: Sourced<number>;
  /**
   * Work sets of Bovenlichaam A, out of REFERENCE_SETS. Another strength template gets the same share of its own sets
   * (engine/planning/beginnerStart.ts#beginnerWeek).
   */
  strengthSets: Sourced<number>;
  /** The short session takes the place of the easy run, the long one that of the long run. */
  shortMinutes: Sourced<number>;
  longMinutes: Sourced<number>;
  walkJog: Sourced<WalkJog | null>;
}

/** What the start plans without the ladder, by the run whose place it takes. */
export const START_PLANNED_MINUTES: Readonly<Record<string, number>> = { tpl_easy_run: 20, tpl_long_run: 30 };

/** The work sets of Bovenlichaam A in the normal plan: the ladder is measured against these. */
export const REFERENCE_SETS = 23;

/**
 * The long session grows at most 10% per step, rounded to 5 minutes like SESSION_SPIKE_LIMIT in
 * engine/planning/substitutions.ts.
 */
export const BEGINNER_STEP_LIMIT = 1.1;

export const BEGINNER_LADDER: readonly BeginnerLadderWeek[] = [
  {
    // Half of the sets: 5 exercises of 2 sets.
    strengthMinutes: s(35, 'afgeleid', DECISION, 'besluit 2026-11-14 punt 2: kracht 30 tot 40 minuten in week 1'),
    strengthSets: s(10, 'matig', STRENGTH, 'Pelland en Remmert: ongeveer 2 sets per spier per sessie voor kracht'),
    shortMinutes: s(20, 'afgeleid', DESIGN, 'deel 1, week 1'),
    longMinutes: s(30, 'afgeleid', DECISION, 'besluit 2026-11-14 punt 2: de langste training 30 minuten'),
    walkJog: s({ jog: 1, walk: 2 }, 'afgeleid', WALK_JOG, 'wat dit betekent voor de ladder, week 1: voorzichtiger dan 1 om 1,5 en 1 om 1'),
  },
  {
    strengthMinutes: s(45, 'afgeleid', DESIGN, 'deel 1, week 2'),
    strengthSets: s(13, 'afgeleid', DESIGN, 'deel 1, week 2'),
    shortMinutes: s(25, 'afgeleid', DESIGN, 'deel 1, week 2'),
    longMinutes: s(35, 'matig', ENDURANCE, 'regel 37, Frandsen 2025: hoogstens 10% boven je langste loop'),
    walkJog: s({ jog: 2, walk: 2 }, 'matig', WALK_JOG, 'wat dit betekent voor de ladder, week 2: tussen Couch to 5K en het trage schema van GRONORUN'),
  },
  {
    // Every exercise of the short version with its full sets.
    strengthMinutes: s(55, 'afgeleid', DESIGN, 'deel 1, week 3'),
    strengthSets: s(17, 'afgeleid', DESIGN, 'deel 1, week 3: de korte versie, volle sets'),
    shortMinutes: s(30, 'afgeleid', DESIGN, 'deel 1, week 3'),
    longMinutes: s(40, 'matig', ENDURANCE, 'regel 37, Frandsen 2025: hoogstens 10% boven je langste loop'),
    walkJog: s({ jog: 3, walk: 2 }, 'matig', WALK_JOG, 'wat dit betekent voor de ladder, week 3: de verhouding van GRONORUN'),
  },
  {
    strengthMinutes: s(65, 'afgeleid', DESIGN, 'deel 1, week 4'),
    strengthSets: s(20, 'afgeleid', DESIGN, 'deel 1, week 4'),
    shortMinutes: s(35, 'afgeleid', DESIGN, 'deel 1, week 4'),
    longMinutes: s(45, 'matig', BUILD_UP, 'de 110%-regel voor één loop (Frandsen 2025)'),
    // No free jogging yet: no schedule that was studied goes from parts of 3 minutes to 35 or 45 in one go.
    walkJog: s({ jog: 4, walk: 2 }, 'matig', WALK_JOG, 'wat dit betekent voor de ladder, week 4: het trage schema van GRONORUN'),
  },
];
