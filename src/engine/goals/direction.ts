// The direction of a week without a goal is derived: a goal on Ascend is the direction, without a goal it is your
// choice in AppSettings.direction, and without a choice the advice.

import { ADVICE_DIRECTION, DIRECTIONS, DIRECTION_IDS, IMPROVE_FLOOR, MINUTES_CEILING, type DirectionId } from '../../data/directions';
import type { TrainingGoal } from '../../models/goals';
import type { Program, ProgramDirection } from '../../models/program';
import { isoWeekday } from '../../utils/dates';
import { listedGoals } from './goalList';
import { mainGoal, type Ladder } from './mainGoal';
import { wavesHeld } from './noGoalWaves';
import { steeringGoals } from './wishGoal';

/** Only a known value survives, whether it comes from a file or from the settings. */
export function parseDirection(raw: unknown): DirectionId | undefined {
  return DIRECTION_IDS.find((id) => id === raw);
}

/**
 * With strength training off, "Sterker worden" promises something the plan does not give, so it is not offered. When
 * it is already chosen it stays visible, so that you see what you have.
 */
export function directionChoices(strengthOn: boolean, current: DirectionId | undefined): DirectionId[] {
  return DIRECTION_IDS.filter((id) => strengthOn || id !== 'stronger' || current === 'stronger');
}

/** Only a real date that is a Monday. */
export function parseDirectionStart(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const parsed = Date.parse(`${raw}T00:00:00Z`);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== raw) return undefined;
  return isoWeekday(raw) === 1 ? raw : undefined;
}

export type ActiveDirection =
  | { kind: 'goal' }
  | { kind: 'direction'; id: DirectionId; chosen: boolean };

/**
 * `allGoals` are the goals as the Ascend tab lists them (goalList.ts#listedGoals), so that "zonder doel" means the
 * same everywhere. A goal of the kind "Fit blijven" or "Sterker worden" is itself the direction.
 */
export function activeDirection(
  settings: { direction?: unknown; goalWithoutDate?: unknown },
  allGoals: readonly Pick<TrainingGoal, 'id' | 'status' | 'kind' | 'targetDate'>[],
  milestones: Ladder,
): ActiveDirection {
  // A wish steers nothing: a list with only wishes counts as no goal.
  const goals = steeringGoals(allGoals, settings);
  if (goals.length > 0) {
    if (mainGoal(goals, milestones, 'live') || goals.some((g) => !!g.targetDate)) return { kind: 'goal' };
    const light = goals.find((g) => g.kind === 'fit' || g.kind === 'stronger');
    if (light && goals.every((g) => g.kind === 'fit' || g.kind === 'stronger')) {
      return { kind: 'direction', id: light.kind === 'stronger' ? 'stronger' : 'maintain', chosen: true };
    }
    return { kind: 'goal' };
  }
  const chosen = parseDirection(settings.direction);
  return { kind: 'direction', id: chosen ?? ADVICE_DIRECTION, chosen: chosen !== undefined };
}

const ceil5 = (n: number) => Math.ceil(n / 5) * 5;

/**
 * The counted minutes a direction starts with. "Fitter worden" starts at your average of the last four weeks, rounded
 * up to 5 and kept between the floor and the ceiling.
 */
export function startMinutes(id: DirectionId, recentAverage?: number): number {
  const spec = DIRECTIONS[id];
  if (id !== 'improve' || recentAverage === undefined || !(recentAverage > 0)) return spec.minutes.value;
  return Math.min(MINUTES_CEILING, Math.max(IMPROVE_FLOOR, ceil5(recentAverage)));
}

/**
 * What the planning pass reads: whether it plans without a goal, in neutral waves, and with which direction. An end
 * day of the plan (`anchor`) always wins. A plan that does not run in waves yet, without your Akkoord for it
 * (noGoalWaves.ts#wavesHeld), stays as it is (`held`).
 */
export function planDirection(
  settings: { direction?: unknown; directionStart?: unknown; noGoalWaves?: unknown; goalWithoutDate?: unknown },
  goals: readonly TrainingGoal[],
  ladder: ReadonlySet<string>,
  today: string,
  anchor: string | undefined,
  current?: Pick<Program, 'phases'> | null,
): { free: boolean; held?: true; direction?: ProgramDirection; waveStart?: string } {
  if (anchor) return { free: false };
  const active = activeDirection(settings, listedGoals(goals, ladder, today).map((l) => l.goal), ladder);
  if (active.kind !== 'direction') return { free: false };
  if (wavesHeld(settings, current)) return { free: false, held: true };
  const start = active.chosen ? parseDirectionStart((settings as { directionStart?: unknown }).directionStart) : undefined;
  return { free: true, ...(active.chosen ? { direction: { id: active.id } } : {}), ...(start ? { waveStart: start } : {}) };
}
