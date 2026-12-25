// Which exercise stands in each slot of the warming-up. The advice follows from the equipment of your gym, and the
// choice is yours. This never changes your planning.

import { DEFAULT_WARMUP_GEAR, WARMUP_LOWER, WARMUP_UPPER } from '../../../data/strengthWarmup';
import type { SessionTemplate } from '../../../models/training';
import { isLegHeavyTemplate } from '../../planning/scheduler';
import type { StrengthWarmup, WarmupGear, WarmupMove, WarmupNeed, WarmupSlot } from '../../../data/strengthWarmup';

export interface WarmupStepPlan {
  slot: WarmupSlot;
  move: WarmupMove;
  // The first one that is possible: what the app chooses itself.
  advice: WarmupMove;
  // What is possible, the advice first.
  available: WarmupMove[];
  // What is not possible in your gym.
  others: WarmupMove[];
  // The chosen exercise is not the advice.
  own: boolean;
}

interface WarmupBlockPlan {
  title: string;
  optional: boolean;
  steps: WarmupStepPlan[];
  line?: string;
}

export interface WarmupPlan {
  blocks: WarmupBlockPlan[];
  minutes: number;
  // The steps that count in "1 van 2"; those of an optional block do not.
  counted: string[];
}

// In a gym the equipment of the profile (absent: the default) and dumbbells; without a gym only your own weight.
function warmupNeeds(gear: WarmupGear[] | undefined, gym: boolean): Set<WarmupNeed> {
  if (!gym) return new Set();
  return new Set<WarmupNeed>([...(gear ?? DEFAULT_WARMUP_GEAR), 'dumbbell']);
}

function planWarmupSlot(slot: WarmupSlot, have: Set<WarmupNeed>, saved?: string, today?: string): WarmupStepPlan {
  const available = slot.moves.filter((m) => !m.needs || have.has(m.needs));
  const others = slot.moves.filter((m) => m.needs && !have.has(m.needs));
  // Every slot has an exercise without equipment, so the last one is only a safety net.
  const advice = available[0] ?? slot.moves[slot.moves.length - 1];
  const move = slot.moves.find((m) => m.id === today) ?? available.find((m) => m.id === saved) ?? advice;
  return { slot, move, advice, available, others, own: move.id !== advice.id };
}

export function planWarmup(
  warmup: StrengthWarmup,
  opts: { gear?: WarmupGear[]; gym: boolean; picks?: Record<string, string>; today?: Record<string, string> },
): WarmupPlan {
  const have = warmupNeeds(opts.gear, opts.gym);
  let seconds = 0;
  const counted: string[] = [];
  const blocks = warmup.blocks.map((b): WarmupBlockPlan => {
    const steps = b.slots.map((s) => planWarmupSlot(s, have, opts.picks?.[s.id], opts.today?.[s.id]));
    if (!b.optional) {
      seconds += b.seconds ?? 0;
      for (const st of steps) {
        seconds += st.move.seconds;
        counted.push(st.slot.id);
      }
    }
    return { title: b.title, optional: !!b.optional, steps, ...(b.line ? { line: b.line } : {}) };
  });
  return { blocks, minutes: Math.max(1, Math.round(seconds / 60)), counted };
}

/** For the progress bar: only the steps that count, so a tick on an optional step does not move it. */
export function warmupProgress(plan: WarmupPlan, done: ReadonlySet<string>): { done: number; total: number; value: number } {
  const n = plan.counted.filter((id) => done.has(id)).length;
  return { done: n, total: plan.counted.length, value: plan.counted.length ? n / plan.counted.length : 0 };
}

/** The next open step that counts, for going on by itself after a tick or a finished timer. */
export function nextWarmupStep(plan: WarmupPlan, afterId: string, done: ReadonlySet<string>): WarmupStepPlan | undefined {
  const steps = plan.blocks.flatMap((b) => b.steps);
  const from = steps.findIndex((s) => s.slot.id === afterId);
  return steps.slice(from + 1).find((s) => plan.counted.includes(s.slot.id) && !done.has(s.slot.id));
}

/** A leg day gets ankles and hips, everything else the shoulders. */
export function warmupFor(template: SessionTemplate): StrengthWarmup {
  return isLegHeavyTemplate(template) ? WARMUP_LOWER : WARMUP_UPPER;
}

export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
