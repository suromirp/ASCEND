// The steps of an interval session as a short list, to type into the profile builder of a treadmill. It is only text
// from the plan; there is no treadmill connection. Incline and pace are ranges, not a prescription: the pace follows
// the effort.

import type { PlanStep, WorkoutPlan } from '../forge/session/workoutPlan';
import { formatClock } from '../forge/session/workoutPlan';
import { INTENSITY } from '../../data/workoutStructure';
import { findModalityByKey } from '../../data/modalities';

export interface TreadmillCard {
  title: string;
  // One line per step, with repeats indented under "Herhaal n×".
  lines: string[];
  // The same lines with a heading, as they go to the clipboard.
  text: string;
}

// The incline of the hard and the easy step per way with a treadmill. The flat treadmill has none.
const INCLINE: Record<string, { work?: string; easy?: string } | undefined> = {
  incline_treadmill_intervals: { work: '4 tot 5%', easy: '0 tot 1%' },
  run_treadmill: {},
};

const EASY_PACE: Partial<Record<PlanStep['kind'], string>> = {
  warmup: 'rustig, hele zinnen',
  cooldown: 'rustig, hele zinnen',
  recover: 'wandelen of heel rustig joggen',
};

function stepLine(step: PlanStep, incline: { work?: string; easy?: string }, indent: string): string {
  const work = step.kind === 'work' || step.intensity >= 4;
  const level = INTENSITY[step.intensity];
  const slope = work ? incline.work : incline.easy;
  const pace = work ? `${level.label.toLowerCase()}, ${level.rpe}` : EASY_PACE[step.kind] ?? `${level.label.toLowerCase()}, ${level.rpe}`;
  const name = step.kind === 'recover' ? 'Rust' : step.kind === 'work' ? 'Hard' : step.kind === 'warmup' ? 'Warming-up' : step.kind === 'cooldown' ? 'Uitlopen' : step.label;
  const parts = [name, formatClock(step.seconds), ...(slope ? [`helling ${slope}`] : []), `tempo ${pace}`];
  return `${indent}${parts.join(' · ')}`;
}

// Blocks with a harder part. Walking and jogging in turn needs no other slope or speed list.
const hasBlocks = (plan: WorkoutPlan) => plan.items.some((it) => 'repeat' in it && !it.steps.some((s) => s.byTalking));

// Undefined when the way is no treadmill or the training has no repeats.
export function treadmillCard(plan: WorkoutPlan | undefined, placeKey: string | undefined, name: string): TreadmillCard | undefined {
  const incline = placeKey ? INCLINE[placeKey] : undefined;
  if (!plan || !incline) return undefined;
  if (!hasBlocks(plan)) return undefined;
  const lines = plan.items.flatMap((it) =>
    'step' in it
      ? [stepLine(it.step, incline, '')]
      : [`Herhaal ${it.repeat}×`, ...it.steps.map((s) => stepLine(s, incline, '   '))],
  );
  const title = `${name}, op de loopband`;
  return { title, lines, text: [title, ...lines].join('\n') };
}

export const TREADMILL_HINT = 'Op de band? Kies de band voor het kaartje.';

// The one line that points at "Anders kiezen": only with repeats, only for a place outdoors or not chosen yet, and
// only when choosing is possible and you are not choosing a route already.
export function treadmillHint(plan: WorkoutPlan | undefined, placeKey: string | undefined, canAnother: boolean, choosingRoute: boolean): string | undefined {
  if (!plan || !canAnother || choosingRoute) return undefined;
  if (!hasBlocks(plan)) return undefined;
  const env = findModalityByKey(placeKey)?.environment;
  if (placeKey && env !== 'outdoor') return undefined;
  return TREADMILL_HINT;
}
