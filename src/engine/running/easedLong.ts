// How long the long training can be that the days around a race or a trek really leave in the plan (ladderRaceDays.ts).
// The next one grows from that, not from what the build-up had asked for. Pure.

import { LADDER_EASY_DAYS, LADDER_NO_LONG_DAYS, LADDER_TAPER_DAYS, LONG_RUN_SECOND_WEEK } from '../../data/raceLadder';
import { addDays, daysBetween } from '../../utils/dates';
import { longRunCapAfterRace } from './runGrowth';

// The short days before a marathon with the label Voortop start one day earlier than those of the ladder.
const TAPER_DAYS = LADDER_TAPER_DAYS.value + 1;

// The recovery after a trek is half its days (goalLabels.ts#goalRecoveryDays), and the first long training is always short.
const TREK_RECOVERY_DAYS = 7;

interface Race {
  date: string;
  minutes: number;
  taper?: boolean;
}

// Only the trek that ended then, not one from months before.
function lengthOfTrek(trekDays: readonly string[], home: string): number {
  let days = 1;
  while (trekDays.includes(addDays(home, -days))) days += 1;
  return days;
}

/** In minutes, 0 on a day without a long training. `short` is the short version of the template. */
export function easedLongMinutes(date: string, races: readonly Race[], trekDays: readonly string[], short: number): number {
  if (trekDays.includes(date)) return 0;
  const departures = trekDays.filter((d) => !trekDays.includes(addDays(d, -1))).map((d) => ({ date: d, minutes: 0, taper: true }));
  const home = trekDays.filter((d) => d < date).at(-1);
  let most = home && daysBetween(home, date) <= Math.max(TREK_RECOVERY_DAYS, Math.ceil(lengthOfTrek(trekDays, home) / 2)) ? short : Infinity;
  for (const race of [...races, ...departures]) {
    const after = daysBetween(race.date, date);
    // Until two days before and after it a walk stands there.
    if (after === 0 || (after < 0 && after >= -LADDER_NO_LONG_DAYS.value)) return 0;
    if (after < 0 && after >= -TAPER_DAYS && race.taper) most = Math.min(most, short);
    if (race.minutes > 0 && after > 0 && after <= LADDER_EASY_DAYS.value) {
      if (after <= LADDER_NO_LONG_DAYS.value) return 0;
      most = Math.min(most, LONG_RUN_SECOND_WEEK.value, longRunCapAfterRace({ completedDate: race.date, durationMinutes: race.minutes }, date) ?? Infinity);
    }
  }
  return most;
}
