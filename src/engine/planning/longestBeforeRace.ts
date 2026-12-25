// The longest training a beginner gets before a race, read from the plan itself: with the lighter weeks, the build-up
// toward the distance and the short days before the race. The warning of a proposal names it, so it must be what Week
// shows after "Akkoord".

import type { TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import type { SessionTemplate } from '../../models/training';
import { LADDER_NO_LONG_DAYS, LADDER_TAPER_DAYS, RACE_LADDER } from '../../data/raceLadder';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { raceBlocks } from '../running/raceBlock';
import { raceLadderWeekOn, type LadderRace, type RaceLadder } from '../today/calmStart';
import { isHikeDay, progressionTarget } from './programProgression';
import { resolveEffectiveFullDuration, withDurationScope } from './substitutions';

const LONG_RUN = 'tpl_long_run';
const EASY_RUN = 'tpl_easy_run';
const HIKE = 'tpl_mountain_hike';

/** `program` has phases up to the race. `days`: the weekday of each training in the week of the plan. A week without a long run has only its easy run. */
export function longestBeforeRace({ ladder, program, templates, days, race, goals, today }: { ladder: RaceLadder; program: Program; templates: readonly SessionTemplate[]; days: ReadonlyMap<string, number>; race: Pick<LadderRace, 'date'>; goals: readonly TrainingGoal[]; today: string }): number {
  const id = days.has(LONG_RUN) ? LONG_RUN : EASY_RUN;
  const template = templates.find((t) => t.id === id);
  const hike = templates.find((t) => t.id === HIKE);
  const weekday = days.get(id);
  const block = raceBlocks([...goals], undefined, undefined, today, { calmStart: ladder.start, calmLadder: ladder.gentle ? 'gentle' : 'steady' }).find((b) => b.raceDate === race.date);
  const ladderTaper = addDays(race.date, -LADDER_TAPER_DAYS.value);
  const taperFrom = block?.taperStart && block.taperStart < ladderTaper ? block.taperStart : ladderTaper;
  let longest = 0;
  if (!template || !weekday) return longest;
  return withDurationScope({ calmStart: ladder.start, raceLadder: ladder }, () => {
    for (let date = addDays(mondayOfWeek(ladder.start), weekday - 1); date < race.date; date = addDays(date, 7)) {
      if (id === LONG_RUN && daysBetween(date, race.date) <= LADDER_NO_LONG_DAYS.value) break;
      const week = raceLadderWeekOn(date);
      const hikes = id === LONG_RUN && hike && isHikeDay(program, date, ladder) ? progressionTarget(hike, program, date)?.minutes : undefined;
      const minutes = hikes ?? (week !== undefined ? RACE_LADDER[week][id === LONG_RUN ? 'long' : 'short'].value.minutes : resolveEffectiveFullDuration(template, date, program));
      longest = Math.max(longest, date >= taperFrom ? Math.min(minutes, template.durationVariants.short ?? minutes) : minutes);
    }
    return longest;
  });
}
