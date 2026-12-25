// The long run after the ladder of walking and jogging (engine/today/calmStart.ts). It is at most one step longer than
// the longest long run the plan had in the four weeks before it, however many weeks the ladder lies behind you. A run
// more than 10% longer than the longest of the last 30 days gave more injuries (Frandsen 2025), and somebody who logs
// nothing has only the plan as a measure. Decision: ascend-admin/docs/decisions/2026-12-22-long-run-after-the-ladder.md. Pure.

import { addDays, daysBetween } from '../../utils/dates';
import { LADDER_LONGEST, longRunGrowsOn, longRunStartsAgain, type RaceLadder } from '../today/calmStart';

const WINDOW_WEEKS = 4;

/**
 * The most minutes of the long run on `date`, or undefined in the ladder and in the days after a race. `planned` is what
 * the build-up of the plan asks on a day, and `step` makes one step longer.
 */
export function ladderLongRunCap(ladder: RaceLadder, date: string, planned: (date: string) => number | undefined, step: (minutes: number) => number): number | undefined {
  if (date < ladder.start || !longRunGrowsOn(ladder, date)) return undefined;
  const weeks = Math.floor(daysBetween(ladder.start, date) / 7);
  let before: number[] = [];
  let cap = 0;
  for (let back = weeks; back >= 0; back--) {
    const day = addDays(date, -7 * back);
    if (!longRunGrowsOn(ladder, day)) {
      before = [];
      continue;
    }
    if (longRunStartsAgain(ladder, day)) before = [];
    // A longest run of nothing would keep the plan at nothing, so then it starts from the ladder.
    cap = step(Math.max(0, ...before.slice(-WINDOW_WEEKS)) || LADDER_LONGEST);
    before.push(Math.min(cap, planned(day) ?? cap));
  }
  return cap;
}

/**
 * The same for the long walk and jog inside the ladder: its weeks go on while you are on a trek, so after one it grows
 * from what stood in the plan around it. `planned` is what the ladder and those days leave.
 */
export function ladderWalkAfterTrek(ladder: RaceLadder, date: string, planned: (date: string) => number, step: (minutes: number) => number): number {
  const before: number[] = [];
  for (let back = Math.floor(daysBetween(ladder.start, date) / 7); back >= 0; back--) {
    const most = Math.max(0, ...before.slice(-WINDOW_WEEKS));
    before.push(Math.min(planned(addDays(date, -7 * back)), most ? step(most) : Infinity));
  }
  return before.at(-1) ?? 0;
}
