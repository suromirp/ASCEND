// The build-up to a trek for somebody who starts from nothing. The first four weeks are those of the ladder toward a
// race (raceLadder.ts). After them the long training becomes a hike that grows from what came before it, and it never
// asks more than the ordinary plan (hikeLadder.ts, engine/goals/packLadder.ts). There is no study of the build-up to
// a multi-day trek for somebody who never trained, so nearly every number here is derived.

import { src, type Sourced } from './goalKinds';

const TREK = 'ascend-admin/docs/decisions/2026-12-22-beginner-with-a-trek.md';
const KINDS = 'ascend-admin/background/research/goal-types-mountain-and-outdoor.md';

const derived = <T>(value: T, file: string, part: string): Sourced<T> => ({ value, evidence: 'afgeleid', source: src(file, part) });

/** Weeks of walking and jogging before the first hike. */
export const WEEKS_BEFORE_HIKES = derived(4, KINDS, '2.4: a base of four weeks for who did not train');
/** Metres of climbing per minute of hiking: the ratio of the ordinary mountain hike, 400 m in two hours. */
export const HIKE_METRES_PER_MINUTE = derived(10 / 3, TREK, 'decision 3');
/** The most a hike climbs above the previous one, as a factor; on a small base one step of 50 m. */
export const HIKE_CLIMB_STEP = derived(1.25, KINDS, '2.3: at most 25% above the most of the last 30 days');
export const FIRST_PACK_KG = derived(4, KINDS, '2.4: the pack ladder starts at 4 kg');
/** Every other week, so two weeks per step. */
export const PACK_STEP_KG = derived(2, KINDS, '2.4: two weeks per step of 2 kg');
/** The lighter week, as a part of the longest hike so far. The ordinary plan has 0.6 to 0.67. */
export const LIGHT_HIKE_SHARE = derived(0.65, TREK, 'decision 3');
/** The first of two hiking days, as a part of the second. */
export const DAY_ONE_SHARE = derived(0.5, TREK, 'decision 4');
/** The most minutes of the hike in the week of a race and the two weeks after it. */
export const HIKE_AROUND_RACE_MINUTES = derived(45, TREK, 'decision 5');
/** The three hikes after that, as a part of the longest one so far, so that the way back has no leap. */
export const SHARES_AFTER_RACE = derived([0.65, 0.8, 0.9], TREK, 'decision 5');
/** The short version of the mountain hike in the days before a race (defaultProgram.ts). */
export const SHORT_HIKE_MINUTES = derived(90, TREK, 'decision 5');
/** A lighter hike is never shorter than the first training of the ladder. */
export const SHORTEST_HIKE_MINUTES = derived(30, TREK, 'decision 3');
/** Until Bergcapaciteit a hike is no longer or higher than the first one there. */
export const EARLY_HIKE = derived({ minutes: 120, metres: 400 }, TREK, 'decision 3');

const ROUTE = 'ascend-admin/docs/decisions/2026-12-23-your-route-decides-the-hikes.md';
/**
 * The bounds of the longest training hike that follows from your route. 90 minutes is what counts as a hiking day and
 * six hours is a dress rehearsal; the metres go up to what fits in that time beside the rule of 25%. The pack is that of
 * a day hike without a weight of its own.
 */
export const TREK_HIKE_LIMITS = derived({ minutes: { least: 90, most: 360 }, metres: { least: 50, most: 1200 }, dayPackKg: 5 }, ROUTE, 'decision 2');
/** The first of two hiking days as a part of the second, per hard weekend, for a trek of at least `from` days. */
export const LONG_TREK_DAY_ONE = derived({ from: 4, shares: [0.5, 0.55, 0.6] }, ROUTE, 'decision 3');
