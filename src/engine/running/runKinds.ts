// The runs the race block chooses between (raceBlock.ts).

export const TEMPO_TEMPLATE_ID = 'tpl_tempo_run';
export const TEST_TEMPLATE_ID = 'tpl_test_run';
export const INTERVALS_TEMPLATE_ID = 'tpl_intervals';
export const HILLS_TEMPLATE_ID = 'tpl_hill_intervals';
export const HILLS_DESCENT_TEMPLATE_ID = 'tpl_hills_descent';
export const SATURDAY_FAMILY = [HILLS_TEMPLATE_ID, INTERVALS_TEMPLATE_ID, HILLS_DESCENT_TEMPLATE_ID];
export const EASY_TEMPLATE_ID = 'tpl_easy_run';
// The quiet run a Saturday becomes in a week with one quality session.
export const QUIET_TEMPLATE_ID = 'tpl_strides_run';

export const RACE_BLOCK_WEEKS = 8;
/** Weeks before race week with a 5 km test: just before the block and halfway. A first test 20 weeks out,
 * so the pace is known long before the block. */
export const TEST_WEEKS_BEFORE_RACE = [20, RACE_BLOCK_WEEKS + 1, 4];
