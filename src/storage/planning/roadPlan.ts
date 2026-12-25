import type { TrainingGoal } from '../../models/goals';
import type { SessionLog, SessionTemplate } from '../../models/training';
import { goalKindOf } from '../../engine/goals/goalLabels';
import { isTrekKind } from '../../engine/goals/journeyAccess';
import type { FirstHikeStep } from '../../engine/planning/firstHikeStep';
import { hikeRoad, otherHikes, type HikeRoad, type OtherHikes } from '../../engine/planning/hikeRoad';
import { programEndDate } from '../../engine/planning/programLayout';
import { carriedOnTo, runRoad, type RoadPlan, type RunRoad } from '../../engine/running/runRoad';
import type { HorizonOverrides, HorizonRun } from '../core/database';

/** What a proposal hands to a screen that draws it, and to nothing else: no training follows from it. */
export interface RoadPart {
  /** The longest run per week up to the race that was asked for. */
  runRoad?: RunRoad;
  /** The longest training per week up to the trek that was asked for. */
  hikeRoad?: HikeRoad;
  /** Hikes that stay on their day and still change, which `lengths` does not hold. */
  otherHikes?: OtherHikes;
  /** A hike that is a big step from what you do now. Its line is also one of the notes. */
  bigStep?: FirstHikeStep;
}

interface Done { run: HorizonRun; templates: SessionTemplate[]; overrides: HorizonOverrides }
type Preview = (overrides: HorizonOverrides) => Promise<HorizonRun>;

/** A rolling plan whose rows stop before this day, carried on in memory up to it. Undefined when the rows reach it, and for a plan that ends sooner. */
export const carriedOn = async (date: string, { run, overrides }: Done, preview: Preview): Promise<HorizonRun | undefined> =>
  run.program && !run.anchor && date >= programEndDate(run.program)
    ? preview({ ...overrides, sessions: run.after, program: run.program, through: carriedOnTo(date) })
    : undefined;

/**
 * The longest training of every week up to the goal, as the proposal leaves it. A rolling plan is carried on in memory up
 * to that day; a plan that ends sooner has no weeks after its end.
 */
export async function roadPlan(
  goal: TrainingGoal | undefined,
  done: Done,
  preview: Preview,
  today: string,
  logs: readonly SessionLog[],
  before: RoadPlan,
): Promise<RoadPart> {
  const { run, templates, overrides } = done;
  const day = goal?.targetDate;
  if (!day || !run.program) return {};
  const scope = overrides.registers;
  const further = await carriedOn(day, done, preview);
  const plan = { program: run.program, templates, sessions: run.after, scope };
  const carried = further && { program: further.program, templates, sessions: further.after, scope };
  const kind = goalKindOf(goal);
  if (kind && isTrekKind(kind)) {
    const hikes = hikeRoad(plan, day, today, logs, carried);
    const other = otherHikes(before, plan, today, logs);
    return { ...(hikes ? { hikeRoad: hikes } : {}), ...(other ? { otherHikes: other } : {}) };
  }
  const runs = runRoad(plan, day, today, logs, carried);
  return runs ? { runRoad: runs } : {};
}
