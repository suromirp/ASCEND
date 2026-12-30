// What a guided run asks of you, step by step: the same steps as the watch gets (integrations/watchWorkout.ts), with
// for each what to steer on. The phone keeps their clock. Pure.

import type { Program } from '../../models/program';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { Intensity, StepKind } from '../../data/workoutStructure';
import { buildWorkoutPlan, type PlanStep } from '../forge/session/workoutPlan';
import { DISTANCE_STEPS, PACE_SESSIONS, carriedShortTest, flatRunPlan, type WatchBuildOptions } from '../integrations/watchWorkout';
import type { PaceRange, RacePaces } from './racePaces';
import { shortTestSteps } from './shortTest';
import { SHORT_TEST_RULES } from './shortTestRules';

type RunPart = 'warmup' | 'easy' | 'steady' | 'work' | 'recover' | 'walk' | 'cooldown' | 'test' | 'stand' | 'race';

export interface RunStep {
  part: RunPart;
  /** Absent: it ends with your tap, because it is a distance and not a time. */
  seconds?: number;
  zone: Intensity;
  /** Only where the watch steers on pace too, and for the short test. */
  pace?: PaceRange;
  /** Your heart rate is no goal here: it lags, or you go by talking or by feel. */
  free?: true;
}

// Done by feel, as on the watch.
const BY_FEEL = new Set<StepKind>(['warmup', 'cooldown', 'walk', 'recover']);
const PART: Partial<Record<StepKind, RunPart>> = { warmup: 'warmup', cooldown: 'cooldown', recover: 'recover', walk: 'walk', run: 'easy' };

interface Input {
  session: PlannedSession;
  template: SessionTemplate;
  program: Program | null | undefined;
  paces: RacePaces | undefined;
  /** As for the watch: the stored choice of the place, and the easy runs that carry the short test. */
  options: Pick<WatchBuildOptions, 'places' | 'placeWorkout' | 'shortTest'>;
}

/** A training in one piece gives one step, for what it steers on. Undefined for a training without steps. */
export function runSteps({ session, template, program, paces, options }: Input): RunStep[] | undefined {
  const raw = buildWorkoutPlan(template, session.scheduledDate, program);
  if (!raw) return undefined;
  const stored = options.places?.[session.id];
  const { timeline } = flatRunPlan(raw, template.id, stored, options.placeWorkout);
  const test = carriedShortTest(session, template, raw, stored, options.placeWorkout, options.shortTest);
  return test ? withTest(timeline, test.paceSecKm) : timeline.map((step) => ofPlan(step, template.id, paces));
}

function ofPlan(step: PlanStep, templateId: string, paces: RacePaces | undefined): RunStep {
  const hard = step.kind === 'work' || (step.kind === 'run' && step.intensity >= 3);
  // Zone 3 is not fast: that word would make you run it too hard.
  const part = hard ? (step.intensity <= 3 ? 'steady' : 'work') : (PART[step.kind] ?? 'easy');
  if (step.kind === 'work' && DISTANCE_STEPS[templateId]) return { part: 'race', zone: step.intensity, free: true };
  const pace = step.kind === 'work' && paces && PACE_SESSIONS.has(templateId) ? (templateId === 'tpl_intervals' ? paces.interval : paces.threshold) : undefined;
  const free = step.noTarget || step.byTalking || BY_FEEL.has(step.kind);
  return { part, seconds: step.seconds, zone: step.intensity, ...(pace ? { pace } : {}), ...(free ? { free: true as const } : {}) };
}

function withTest(timeline: readonly PlanStep[], paceSecKm: number): RunStep[] {
  const rest = timeline.find((s) => s.kind === 'run') ?? timeline[0];
  const off = paceSecKm * SHORT_TEST_RULES.paceTolerance;
  return shortTestSteps(timeline.reduce((sum, s) => sum + s.seconds, 0)).map(({ part, seconds }) => {
    if (part === 'test') return { part, seconds, zone: 3, pace: { fast: paceSecKm - off, slow: paceSecKm + off }, free: true };
    if (part === 'stand') return { part, seconds, zone: 1, free: true };
    return { part: part === 'warmup' ? 'warmup' : 'easy', seconds, zone: part === 'warmup' ? 1 : rest.intensity, ...(part === 'warmup' ? { free: true as const } : {}) };
  });
}
