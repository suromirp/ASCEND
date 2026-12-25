// The heart rate of a walking workout as fixed beats per minute. In intervals.icu walking falls under Andere, which
// has no heart rate zones of its own, and its workout language converts bpm to a percentage of the threshold on
// import. A zone target on a walking step then has no measure. So a walking workout gets a line with beats from the
// running zones, above the steps and in the Briefing, and no zone target on a step.

import type { WorkoutPlan } from '../forge/session/workoutPlan';
import { zoneBpm, type HeartRateSettings } from './heartRateZones';
import { hasAscendHeartRate, stepBpm } from '../integrations/watchHeartRate';

// In a shorter hard block the heart rate lags behind, so it gets no beats (the same limit as a target on the watch).
const HARD_MIN_SECONDS = 120;

export interface WalkBpm {
  // Easy: only an upper limit, because while walking you easily drop below zone 1, and that is fine.
  top?: number;
  // Hard blocks that are long enough: from and to.
  hard?: [number, number];
  // Hard blocks that are too short, without beats of their own: the upper limit then only holds in between.
  shortHard?: boolean;
}

/** The setting "Hartslag bij wandelen". Absent means on. */
export function resolveWalkBpm(on: boolean | undefined): boolean {
  return on !== false;
}

/** Undefined without a threshold or maximum heart rate, or without a step with a target. */
export function walkBpm(plan: Pick<WorkoutPlan, 'timeline'> | undefined, heartRate: HeartRateSettings | undefined): WalkBpm | undefined {
  if (!plan || !heartRate || !hasAscendHeartRate(heartRate)) return undefined;
  const steps = plan.timeline.filter((s) => s.kind !== 'warmup' && s.kind !== 'cooldown' && !s.noTarget);
  const calm = steps.filter((s) => s.intensity <= 2);
  const hard = steps.filter((s) => s.intensity >= 3 && s.kind !== 'recover' && s.seconds >= HARD_MIN_SECONDS);
  const out: WalkBpm = {};
  if (calm.length) {
    const zone = zoneBpm(calm.some((s) => s.intensity === 2) ? 2 : 1, heartRate);
    if (zone) out.top = zone[1];
  }
  if (hard.length) {
    const range = stepBpm(hard.some((s) => s.intensity === 4) ? 4 : 3, heartRate, false);
    if (range) out.hard = range;
  } else if (out.top !== undefined && steps.some((s) => s.intensity >= 3 && s.kind !== 'recover')) {
    out.shortHard = true;
  }
  return out.top !== undefined || out.hard ? out : undefined;
}

/**
 * "Hartslag onder 150 bpm. Stevige blokken 160 tot 175 bpm." With only short hard blocks it says "Tussen de blokken
 * onder 150 bpm.", because otherwise the upper limit reads as a ceiling for the whole training.
 */
export function walkBpmText(bpm: WalkBpm): string {
  const parts: string[] = [];
  if (bpm.top !== undefined) parts.push(`${bpm.shortHard ? 'Tussen de blokken' : 'Hartslag'} onder ${bpm.top} bpm.`);
  if (bpm.hard) parts.push(`${bpm.top !== undefined ? 'Stevige blokken' : 'Hartslag'} ${bpm.hard[0]} tot ${bpm.hard[1]} bpm.`);
  return parts.join(' ');
}

/** The line in the Briefing: the same numbers, with where they come from. */
export function walkBpmBriefing(bpm: WalkBpm): string {
  return `${walkBpmText(bpm).replace(/\.$/, '')}, uit je hardloopzones.`;
}

/** The one place that sending, the state and the Briefing go through, so that their fingerprints stay equal. */
export function walkHrFromSettings(s: { watchWalkBpm?: boolean; heartRate?: HeartRateSettings }): HeartRateSettings | undefined {
  return resolveWalkBpm(s.watchWalkBpm) ? s.heartRate : undefined;
}
