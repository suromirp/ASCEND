// A trek, and every other goal with a day: your longest hike beside a day of the trek, and what else it asks. Pure.

import { standingText } from '../../../text/standing';
import { trekDemandOf } from '../trekDay';
import { walkingTime } from '../trekGoalView';
import { longestWeeks } from './weekLines';
import type { OwnAnswer } from './raceAnswer';
import { linePicture } from './raceAnswer';
import { meterRows } from './rows';
import type { StandingInputs } from './answerTypes';

const OUTSIDE = ['volhouden', 'verwachteTijd'];

export function trekAnswer(i: StandingInputs): OwnAnswer | undefined {
  const { goal } = i;
  if (!goal) return undefined;
  const demand = trekDemandOf(goal);
  if (!demand || !goal.targetDate) return { answer: { state: 'course' }, lines: [], rows: meterRows(i, [...OUTSIDE, 'langsteDag'], 'progress') };
  const text = standingText.trek;
  const line = longestWeeks(i, 'hiking', goal.targetDate);
  const now = line?.longest?.minutes;
  const picture = line && linePicture(line, { sport: 'mountain', label: text.chart, goal: demand.dayMinutes, until: goal.targetDate });
  return {
    answer: { state: 'trek', ...(picture ? { picture } : {}) },
    lines: [text.day(walkingTime(demand.dayMinutes)), now === undefined ? text.none : text.longest(walkingTime(now))],
    // The longest day is the picture itself.
    rows: meterRows(i, [...OUTSIDE, 'langsteDag'], 'mountain'),
  };
}
