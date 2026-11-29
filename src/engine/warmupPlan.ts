// ASCEND: welke oefening per plek van de warming-up (docs/beslissingen/2026-11-29-warming-up-kracht.md).
// Puur en deterministisch: advies volgt uit het gereedschap van je sportschool, de keuze is van jou.
// Nooit een verandering van je planning; dit kiest alleen een oefening in een lijstje.

import { DEFAULT_WARMUP_GEAR, WARMUP_LOWER, WARMUP_UPPER } from '../data/strengthWarmup';
import type { SessionTemplate } from '../models/training';
import { isLegHeavyTemplate } from './scheduler';
import type { StrengthWarmup, WarmupGear, WarmupMove, WarmupNeed, WarmupSlot } from '../data/strengthWarmup';

export interface WarmupStepPlan {
  slot: WarmupSlot;
  move: WarmupMove;
  // De eerste die kan: wat de app zelf kiest.
  advice: WarmupMove;
  // Wat kan, het advies eerst.
  available: WarmupMove[];
  // Wat niet kan met je sportschool (voor "Heb je er een bij je?").
  others: WarmupMove[];
  // De gekozen oefening is niet het advies.
  own: boolean;
}

export interface WarmupBlockPlan {
  title: string;
  optional: boolean;
  steps: WarmupStepPlan[];
  line?: string;
}

export interface WarmupPlan {
  blocks: WarmupBlockPlan[];
  minutes: number;
  // De stappen die meetellen in "1 van 2" (niet Op temperatuur).
  counted: string[];
}

// Wat er is. In een sportschool: het gereedschap van het profiel (afwezig: de standaard) en dumbbells.
// Zonder sportschool alleen eigen gewicht.
export function warmupNeeds(gear: WarmupGear[] | undefined, gym: boolean): Set<WarmupNeed> {
  if (!gym) return new Set();
  return new Set<WarmupNeed>([...(gear ?? DEFAULT_WARMUP_GEAR), 'dumbbell']);
}

export function planWarmupSlot(slot: WarmupSlot, have: Set<WarmupNeed>, saved?: string, today?: string): WarmupStepPlan {
  const available = slot.moves.filter((m) => !m.needs || have.has(m.needs));
  const others = slot.moves.filter((m) => m.needs && !have.has(m.needs));
  // Elke plek heeft een oefening zonder gereedschap (scan in warmupPlan.test.ts); de laatste is de vangnet.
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

// De stand van de voortgangsbalk: alleen de stappen die meetellen (Op temperatuur is optioneel en telt niet mee).
// Een vinkje op een stap die niet meetelt verschuift de balk niet; de balk is vol als alle tellende stappen klaar zijn.
export function warmupProgress(plan: WarmupPlan, done: ReadonlySet<string>): { done: number; total: number; value: number } {
  const n = plan.counted.filter((id) => done.has(id)).length;
  return { done: n, total: plan.counted.length, value: plan.counted.length ? n / plan.counted.length : 0 };
}

// De volgende open stap die meetelt, na `afterId` (Vanzelf: na een vinkje of een afgelopen timer).
export function nextWarmupStep(plan: WarmupPlan, afterId: string, done: ReadonlySet<string>): WarmupStepPlan | undefined {
  const steps = plan.blocks.flatMap((b) => b.steps);
  const from = steps.findIndex((s) => s.slot.id === afterId);
  return steps.slice(from + 1).find((s) => plan.counted.includes(s.slot.id) && !done.has(s.slot.id));
}

// Een beendag krijgt enkels en heupen, al het andere de schouders.
export function warmupFor(template: SessionTemplate): StrengthWarmup {
  return isLegHeavyTemplate(template) ? WARMUP_LOWER : WARMUP_UPPER;
}

// "0:45", "1:05": de aftelling van de timer.
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
