// A closed mountain goal never changes the Krachtblok: the sheet only says so in one line, and the block changes on
// its own page with Akkoord.

import type { TrainingGoal } from '../../models/goals';
import { addDays } from '../../utils/dates';
import { goalKindOf } from './goalLabels';
import { readGoalClosing } from './goalClosingState';
import { MOUNTAIN_KINDS } from '../forge/muscles/mountainMuscles';
import type { StrengthAim } from '../forge/program/strengthSettings/strengthChoices';
import { steeringGoals } from './wishGoal';

export const MOUNTAIN_CLOSED_LINE = 'Je bergdoel is afgesloten. Past je Krachtblok nog?';
const MOUNTAIN_CLOSED_DAYS = 28;

const isMountain = (g: TrainingGoal) => {
  const kind = goalKindOf(g);
  return kind === undefined || MOUNTAIN_KINDS.has(kind);
};

/**
 * The line, or nothing. Only for the aim "Sterk voor de berg", when no other mountain goal runs. A closed goal that
 * was put back is active again, so it does not count.
 */
export function mountainClosedLine(args: { aim: StrengthAim; goals: readonly TrainingGoal[]; today: string; goalWithoutDate?: unknown }): string | undefined {
  if (args.aim !== 'lopen_bergen') return undefined;
  if (steeringGoals(args.goals, args).some((g) => (g.status === 'active' || g.status === 'paused') && isMountain(g))) return undefined;
  const since = addDays(args.today, -MOUNTAIN_CLOSED_DAYS);
  const recent = args.goals.some((g) => {
    if (g.status !== 'completed' || !isMountain(g)) return false;
    const closing = readGoalClosing(g.closing);
    return !!closing && closing.closedAt.slice(0, 10) >= since;
  });
  return recent ? MOUNTAIN_CLOSED_LINE : undefined;
}
