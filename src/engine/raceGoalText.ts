// ASCEND: de uitleg bij een nieuwe wedstrijd zonder ladder (I-465). Een wedstrijd zonder ladder bepaalt niet de
// fasen van het plan en niet de dag waarop het eindigt; hij geeft een wedstrijdblok van acht weken, tests en een
// afbouw. Deze tekst zegt dat, met de datum uit raceBlocks. Puur: geen React, geen IndexedDB.

import type { GoalMilestone, TrainingGoal } from '../models/goals';
import { addDays, formatWeekdayDayMonthNL, daysBetween, mondayOfWeek } from '../utils/dates';
import { mainGoal } from './mainGoal';
import { TEST_WEEKS_BEFORE_RACE, raceBlocks } from './raceBlock';

const TAIL = 'Eerst een voorstel, pas na Akkoord verandert er iets. Wat je al deed en zelf vastzette, blijft staan.';
export const GENERIC_GOAL_EXPLANATION = `Een doel bepaalt de fasen van je planning en de dag waarop het eindigt. ${TAIL}`;

const list = (nums: number[]) => (nums.length > 1 ? `${nums.slice(0, -1).join(', ')} en ${nums[nums.length - 1]}` : String(nums[0]));

// De uitleg voor dit doel. Een wedstrijd zonder ladder krijgt de waarheid over zijn blok; elk ander doel de
// vaste tekst.
export function goalCreatedExplanation(
  draft: TrainingGoal,
  goals: readonly TrainingGoal[],
  milestones: readonly Pick<GoalMilestone, 'goalId'>[],
  today: string,
): string {
  const main = mainGoal(goals.filter((g) => g.id !== draft.id), milestones, 'activeFirst');
  const block = raceBlocks([...goals.filter((g) => g.id !== draft.id), draft], main?.id, undefined, today).find((b) => b.goalId === draft.id);
  if (!block || milestones.some((m) => m.goalId === draft.id) || block.priority === 'verkenning') return GENERIC_GOAL_EXPLANATION;
  const thisWeek = mondayOfWeek(today);
  const tests = TEST_WEEKS_BEFORE_RACE.filter((n) => addDays(block.raceWeek, -7 * n) >= thisWeek).sort((a, b) => b - a);
  const parts = [
    `Je plan loopt door en de indeling van je plan blijft gelijk.`,
    `Het wedstrijdblok van acht weken ${block.blockStart < today ? 'loopt sinds' : 'begint op'} ${formatWeekdayDayMonthNL(block.blockStart)}.`,
  ];
  if (tests.length > 0) parts.push(`Testlopen staan ${list(tests)} weken voor je wedstrijdweek.`);
  if (daysBetween(today, block.blockStart) >= 14) parts.push('Voor de weken tot dat blok kan Vandaag een voorstel Aanloop naar je wedstrijd tonen; dat is aan jou.');
  parts.push(TAIL);
  return parts.join(' ');
}
