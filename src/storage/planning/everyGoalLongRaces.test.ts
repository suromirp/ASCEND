import { expect } from 'vitest';
import { everyGoal } from '../../test/everyGoal';
import { LONG_RACES } from '../../test/everyGoalCases';

everyGoal('every half marathon and marathon is prepared as agreed', LONG_RACES, (r) => {
  // Who runs an hour already had no break: the short easy run of the first days never holds the long run back.
  if (r.name.includes('an hour is no trouble')) expect(r.done.filter((x) => x.template === 'tpl_long_run').slice(0, 3).map((x) => x.minutes)).toEqual([50, 55, 60]);
});
