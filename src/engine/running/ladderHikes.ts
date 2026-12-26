// Where the hikes of a beginner with a trek stand: none in the first four weeks, then every Sunday, and on Saturday too
// in Expeditieklaar. How long they are is in engine/planning/beginnerHikes.ts. raceBlock.ts applies it.

import type { Program } from '../../models/program';
import { WEEKS_BEFORE_HIKES } from '../../data/trekLadder';
import { addDays, resolveProgramWeek } from '../../utils/dates';
import { PHASE_EXPEDITION, patternSlotOf } from '../planning/programLayout';
import { isHikeDay } from '../planning/programProgression';
import { metresFor } from '../planning/trekHikes';
import { currentRaceLadder } from '../today/calmStart';

const HIKE = 'tpl_mountain_hike';
const DAY_ONE = 'tpl_hike_day_one';
const LONG_RUN = 'tpl_long_run';
const HILLS = 'tpl_hill_intervals';

export const isHike = (templateId: string): boolean => templateId === HIKE || templateId === DAY_ONE;

/** The climb the plan asks of a training that lasts this long: a hike shorter than its step climbs less too. */
export const askedClimb = (templateId: string, metres: number | undefined, minutes: number): number | undefined =>
  (metres !== undefined && isHike(templateId) ? Math.min(metres, metresFor(minutes)) : metres);

/** The session whose place `templateId` has on that day, or the hike that comes there. Without a ladder it stays. */
export function ladderHikeSlot(templateId: string, date: string, program: Program | null | undefined, afterRace: boolean): string {
  const ladder = currentRaceLadder();
  if (!ladder?.hikes || !program || date < ladder.start) return templateId;
  const slot = patternSlotOf(templateId);
  const tooEarly = date < (ladder.hikes.periods[0]?.from ?? addDays(ladder.start, 7 * WEEKS_BEFORE_HIKES.value));
  if (templateId === HIKE) return tooEarly ? LONG_RUN : templateId;
  // In the easy days after a race there is no hiking Saturday.
  if (templateId === DAY_ONE) return tooEarly || afterRace ? HILLS : templateId;
  if (!isHikeDay(program, date)) return templateId;
  if (slot === LONG_RUN) return HIKE;
  return slot === HILLS && !afterRace && resolveProgramWeek(program, date)?.phase.id === PHASE_EXPEDITION ? DAY_ONE : templateId;
}
