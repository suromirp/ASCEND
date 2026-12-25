// The build-up to a running race for somebody who starts from nothing. The first four weeks are the ladder of the very
// light start (beginnerLadder.ts); the weeks here follow it. The jogging part grows at most 2 minutes a week with 2
// minutes of walking, and twenty minutes in one go comes no earlier than week 8. No week has hard training.

import { BEGINNER_LADDER, WALK_JOG, type WalkJog } from './beginnerLadder';
import { ENDURANCE, src, type Sourced } from './goalKinds';

const RACE = 'ascend-admin/docs/decisions/2026-12-22-beginner-with-a-race.md';

export interface RaceLadderWeek {
  // Null is running without breaks.
  short: Sourced<{ minutes: number; walkJog: WalkJog | null }>;
  long: Sourced<{ minutes: number; walkJog: WalkJog }>;
}

const step = (minutes: number, jog: number) => ({ minutes, walkJog: { jog, walk: 2 } });
const AFTER_WEEK_4 = src(WALK_JOG, 'what this means for the ladder');
const derived = <T>(value: T): Sourced<T> => ({ value, evidence: 'afgeleid', source: AFTER_WEEK_4 });

const LATER_WEEKS: readonly RaceLadderWeek[] = [
  { short: derived(step(35, 6)), long: derived(step(50, 6)) },
  { short: derived(step(35, 8)), long: derived(step(55, 8)) },
  { short: derived(step(35, 10)), long: derived(step(60, 10)) },
  // From here the short run has no breaks, and the long one is lighter in week 8 and week 12.
  { short: derived({ minutes: 20, walkJog: null }), long: derived(step(50, 12)) },
  { short: derived({ minutes: 25, walkJog: null }), long: derived(step(60, 14)) },
  { short: derived({ minutes: 30, walkJog: null }), long: derived(step(60, 16)) },
  { short: derived({ minutes: 35, walkJog: null }), long: derived(step(60, 18)) },
  { short: derived({ minutes: 40, walkJog: null }), long: derived(step(50, 20)) },
];

export const RACE_LADDER: readonly RaceLadderWeek[] = [
  ...BEGINNER_LADDER.flatMap((w): RaceLadderWeek[] => (w.walkJog.value ? [{
    short: { ...w.shortMinutes, value: { minutes: w.shortMinutes.value, walkJog: w.walkJog.value } },
    long: { ...w.longMinutes, value: { minutes: w.longMinutes.value, walkJog: w.walkJog.value } },
  }] : [])),
  ...LATER_WEEKS,
];

/**
 * The most minutes of strength: `hold` from week 3 to the end of the ladder and two weeks after it, `after` in the two
 * weeks that follow. Running grows in those weeks, so strength does not.
 */
export const LADDER_STRENGTH: Sourced<{ hold: number; after: number }> = { value: { hold: 55, after: 65 }, evidence: 'afgeleid', source: src('ascend-admin/docs/decisions/2026-12-23-strength-stays-gentle-on-the-ladder.md', 'decision 1') };
/** Days before a race without heavy leg strength; the other training of those days is short. */
export const LADDER_TAPER_DAYS: Sourced<number> = { value: 6, evidence: 'afgeleid', source: src(RACE, 'decision 3') };
/** Days after a race without hard running. In the first `LADDER_REST_DAYS` no heavy leg strength either. */
export const LADDER_EASY_DAYS: Sourced<number> = { value: 14, evidence: 'matig', source: src(ENDURANCE, 'after a race') };
export const LADDER_REST_DAYS: Sourced<number> = { value: 7, evidence: 'matig', source: src(ENDURANCE, 'after a race') };
/** The most minutes of the long run in the second week after a race. */
export const LONG_RUN_SECOND_WEEK: Sourced<number> = { value: 45, evidence: 'afgeleid', source: src(RACE, 'decision 4') };

const OTHER_RACES = src('ascend-admin/docs/decisions/2026-12-22-every-race-of-a-beginner.md', 'sources');
/** Metres of climbing that cost as much as one kilometre on the flat: the kilometre effort of the ITRA. */
export const CLIMB_PER_KM: Sourced<number> = { value: 100, evidence: 'expert', source: OTHER_RACES };
/** How long a first triathlon takes, per distance: the middle of what guides give beginners. */
export const TRIATHLON_MINUTES: Readonly<Record<string, Sourced<number>>> = {
  sprint: { value: 105, evidence: 'expert', source: OTHER_RACES },
  olympisch: { value: 195, evidence: 'expert', source: OTHER_RACES },
  half: { value: 420, evidence: 'expert', source: OTHER_RACES },
};
/** Days before a race in which the long training becomes a walk. */
export const LADDER_NO_LONG_DAYS: Sourced<number> = { value: 2, evidence: 'afgeleid', source: src('ascend-admin/docs/decisions/2026-12-22-long-run-after-the-ladder.md', 'decision 3') };
