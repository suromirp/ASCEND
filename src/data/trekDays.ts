// What an ordinary day of a trek asks when you have no route yet, for the screen where you set a trek. The numbers are per
// day; the goal stores the totals. You see them as an example and change them into your own route.

import { MOUNTAIN, src, type Sourced } from './goalKinds';

export type TrekDayKind = 'easy' | 'normal' | 'hard';

interface ExampleDay {
  km: number;
  /** Up, and as much down. */
  metres: number;
}

const day = (km: number, metres: number, hours: string): Sourced<ExampleDay> => ({ value: { km, metres }, evidence: 'afgeleid', source: src(MOUNTAIN, `2.2, the DIN 33466 time of a day: about ${hours} hours`) });

export const EXAMPLE_DAYS: Readonly<Record<TrekDayKind, Sourced<ExampleDay>>> = {
  easy: day(12, 400, '4'),
  normal: day(15, 700, '5.5'),
  hard: day(18, 1000, '7.5'),
};

/** The number of days a new trek opens on. */
export const EXAMPLE_TREK_DAYS = 5;

/** More hours than this on an ordinary day is a typing error, not a route. */
export const MOST_DAY_HOURS = 14;

/** More days than this is a typing error: the longest trails take about half a year. */
export const MOST_TREK_DAYS = 200;

/** More weight than this is a typing error, not a pack for a trek. */
export const MOST_PACK_KG = 40;
