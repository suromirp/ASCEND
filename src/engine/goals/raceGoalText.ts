// The explanation with a new race that has no ladder. Such a race does not set the phases of the plan or the day it
// ends; it brings a race block of eight weeks, tests and a taper. The text says so, with the date from raceBlocks.

import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import { addDays, formatWeekdayDayMonthNL, daysBetween, mondayOfWeek } from '../../utils/dates';
import { goalKindOf } from './goalLabels';
import { noBuildUpText } from './goalRunway';
import { mainGoal } from './mainGoal';
import { raceBlocks, testWeeksOf } from '../running/raceBlock';
import { TEST_WEEKS_BEFORE_RACE } from '../running/runKinds';
import { raceBuildUpConsent } from '../running/raceBuildUp';
import { blockTempoFrom } from '../running/ladderRaces';
import { raceLadderEnd } from '../today/calmStart';
import type { RaceLadder } from '../today/calmStart';
import { PROPOSAL_LINE } from '../../data/proposalLine';
import { ladderText } from '../../text/ladder';
import { inDutch } from '../../text/language';

// Weeks after the ladder before every test run is back.
const RAMP_AFTER_LADDER = 8;
const TAIL = `${PROPOSAL_LINE} Wat je al deed en zelf vastzette, blijft staan.`;
export const GENERIC_GOAL_EXPLANATION = `Een doel bepaalt de fasen van je planning en de dag waarop het eindigt. ${TAIL}`;

const list = (nums: number[]) => (nums.length > 1 ? `${nums.slice(0, -1).join(', ')} en ${nums[nums.length - 1]}` : String(nums[0]));

export function goalCreatedExplanation(
  draft: TrainingGoal,
  goals: readonly TrainingGoal[],
  milestones: readonly Pick<GoalMilestone, 'goalId'>[],
  today: string,
  ladder?: RaceLadder,
  // With the ladder of a beginner a trail run or triathlon has a day of its own.
  ownDay = false,
): string {
  const without = inDutch(() => noBuildUpText(goalKindOf(draft), ownDay));
  if (without) return `${without} ${TAIL}`;
  const main = mainGoal(goals.filter((g) => g.id !== draft.id), milestones, 'activeFirst');
  // The proposal carries the consent for the build-up around several races.
  const blocks = raceBlocks([...goals.filter((g) => g.id !== draft.id), draft], main?.id, undefined, today, raceBuildUpConsent);
  const block = blocks.find((b) => b.goalId === draft.id);
  if (!block || milestones.some((m) => m.goalId === draft.id) || block.priority === 'verkenning') return GENERIC_GOAL_EXPLANATION;
  const thisWeek = mondayOfWeek(today);
  // A beginner's build-up comes first: the block starts later then, or not at all.
  const tempoFrom = blockTempoFrom(block, ladder);
  const held = tempoFrom !== block.blockStart;
  // While a build-up runs, and in the weeks of getting used after it, the plan decides which test runs stay, so
  // none is named.
  const building = !!ladder && today < addDays(raceLadderEnd(ladder), 7 * RAMP_AFTER_LADDER);
  const testWeeks = testWeeksOf(blocks);
  const tests = building ? [] : TEST_WEEKS_BEFORE_RACE.filter((n) => { const monday = addDays(block.raceWeek, -7 * n); return monday >= thisWeek && testWeeks.has(monday); }).sort((a, b) => b - a);
  const parts = [
    `Je plan loopt door en de indeling van je plan blijft gelijk.`,
    !held ? `Het wedstrijdblok van acht weken ${block.blockStart < today ? 'loopt sinds' : 'begint op'} ${formatWeekdayDayMonthNL(block.blockStart)}.`
      : tempoFrom ? inDutch(() => (tempoFrom < today ? ladderText.blockSince : ladderText.blockLater)(formatWeekdayDayMonthNL(tempoFrom)))
        : inDutch(() => ladderText.blockNone),
  ];
  if (tests.length > 0) parts.push(`Testlopen staan ${list(tests)} weken voor je wedstrijdweek.`);
  if (!ladder && daysBetween(today, block.blockStart) >= 14) parts.push('Voor de weken tot dat blok kan Vandaag een voorstel Aanloop naar je wedstrijd tonen; dat is aan jou.');
  parts.push(TAIL);
  return parts.join(' ');
}
