import type { TrainingGoal } from '../../models/goals';
import { mainGoal, type Ladder } from './mainGoal';

// How a text names the goal. Text only, never behaviour.
const GOAL_FALLBACK = 'je doel';
/**
 * The number of characters that still fits in a sentence at 360 px. A longer name stops at the last whole word that
 * fits, never in the middle of a word.
 */
export const GOAL_REF_MAX = 28;

export function goalRefName(name: string): string {
  const first = name.split(/\s+[/\u2013\u2014-]\s+/)[0].trim().replace(/\s+/g, ' ');
  if (first.length <= GOAL_REF_MAX) return first;
  let out = '';
  for (const word of first.split(' ')) {
    const next = out ? `${out} ${word}` : word;
    if (next.length > GOAL_REF_MAX) break;
    out = next;
  }
  // A first word that is too long already stays whole.
  return `${out || first.split(' ')[0]}…`;
}

export function goalRef(goals: readonly Pick<TrainingGoal, 'id' | 'status' | 'name'>[], milestones: Ladder): string {
  const goal = mainGoal(goals, milestones, 'activeFirst');
  const short = goal ? goalRefName(goal.name) : '';
  return short || GOAL_FALLBACK;
}
