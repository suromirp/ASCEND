// The one reason to go easier today, for every place that asks it: "Niet fit", the proposal for your week and Week.
// Your own answer of this morning wins both ways. Without an answer the watch counts, and only against your own
// average: two of its three numbers off (engine/body/morningRule.ts). No fixed limit on sleep, or it speaks daily.

import type { MorningCheckIn } from '../../models/checkIn';
import type { MorningRule } from './morningRule';

/** 'tired' and 'slept' are your own words of this morning, 'watch' is the night against your own average. */
export type TiredReason = 'tired' | 'slept' | 'watch';

export function tiredReason(today: string, checkIns: readonly MorningCheckIn[] | undefined, rule: MorningRule | undefined): TiredReason | undefined {
  const own = (checkIns ?? []).find((c) => c.date === today);
  if (own) {
    if (own.allNormal) return undefined;
    if (own.energy === 'moe' || own.energy === 'op') return 'tired';
    // A sleep answer the app filled in itself is the watch speaking, not you.
    if (own.sleep === 'slecht' && !own.sleepSuggested) return 'slept';
    if (own.energy === 'fit' || own.energy === 'gewoon') return undefined;
  }
  return rule && rule.date === today && rule.askTired ? 'watch' : undefined;
}
