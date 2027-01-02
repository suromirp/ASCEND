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
import { flatChoice } from '../../data/modalities';
import { defaultRolesOf } from '../../data/templateRoles';
import { hasRole } from '../planning/templateRoles';

type RunPart = 'warmup' | 'easy' | 'steady' | 'work' | 'recover' | 'walk' | 'cooldown' | 'test' | 'stand' | 'race' | 'up' | 'down' | 'upDown' | 'stride';

export interface RunStep {
  part: RunPart;
  /** Absent: it ends with your tap, because it is a distance and not a time. */
  seconds?: number;
  zone: Intensity;
  /** Only where the watch steers on pace too, and for the short test. */
  pace?: PaceRange;
  /** Your heart rate is no goal here: it lags, or you go by talking or by feel. */
  free?: true;
  /** Which time it is of how many, in a block that comes back. */
  turn?: { n: number; of: number };
  /** You go up and down one hill here, so the phone follows you back over the same piece. */
  hill?: true;
  /** A distance in place of a time. */
  meters?: number;
}

const HILL_ROLES = ['hills', 'descent'] as const;
// Shorter than this your heart rate comes too late to steer on, and so does the pace of the gps: you go by feel.
const STRIDE_SEC = 30;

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
  const plan = flatRunPlan(raw, template.id, stored, options.placeWorkout);
  const test = carriedShortTest(session, template, raw, stored, options.placeWorkout, options.shortTest);
  if (test) return withTest(plan.timeline, test.paceSecKm);
  // On the flat there is no up and down, whatever your watch shows.
  const hill = HILL_ROLES.some((role) => hasRole(template, role) || defaultRolesOf(template.id).includes(role)) && !flatChoice(template.id, stored);
  const steps = plan.items.flatMap((item) =>
    'step' in item ? [ofPlan(item.step, template.id, paces, hill)] : Array.from({ length: item.repeat }, (_, i) =>
      item.steps.map((step) => ({ ...ofPlan(step, template.id, paces, hill), ...(item.repeat > 1 && item.steps.length > 1 ? { turn: { n: i + 1, of: item.repeat } } : {}) }))).flat());
  return joined(steps);
}

/** Two the same in a row without anything between them are one: a new step that asks nothing else says nothing. */
function joined(steps: readonly RunStep[]): RunStep[] {
  const out: RunStep[] = [];
  for (const step of steps) {
    const last = out.at(-1);
    if (last?.seconds && step.seconds && last.part === step.part && last.zone === step.zone && !step.turn && !last.turn) out[out.length - 1] = { ...last, seconds: last.seconds + step.seconds };
    else out.push(step);
  }
  return out;
}

function partOf(step: PlanStep, hard: boolean, hill: boolean): RunPart {
  if (hill && hard) return 'up';
  if (hill && step.kind === 'recover') return 'down';
  if (hill && step.kind === 'walk') return 'upDown';
  if (step.kind === 'work' && step.seconds <= STRIDE_SEC) return 'stride';
  // Zone 3 is not fast: that word would make you run it too hard.
  return hard ? (step.intensity <= 3 ? 'steady' : 'work') : (PART[step.kind] ?? 'easy');
}

function ofPlan(step: PlanStep, templateId: string, paces: RacePaces | undefined, hill: boolean): RunStep {
  const hard = step.kind === 'work' || (step.kind === 'run' && step.intensity >= 3);
  const part = partOf(step, hard, hill);
  if (step.kind === 'work' && DISTANCE_STEPS[templateId]) return { part: 'race', zone: step.intensity, free: true, meters: parseFloat(DISTANCE_STEPS[templateId]) * 1000 };
  const pace = step.kind === 'work' && paces && PACE_SESSIONS.has(templateId) ? (templateId === 'tpl_intervals' ? paces.interval : paces.threshold) : undefined;
  const free = step.noTarget || step.byTalking || BY_FEEL.has(step.kind) || part === 'stride';
  return { part, seconds: step.seconds, zone: step.intensity, ...(pace ? { pace } : {}), ...(free ? { free: true as const } : {}), ...(part === 'up' || part === 'down' || part === 'upDown' ? { hill: true as const } : {}) };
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
