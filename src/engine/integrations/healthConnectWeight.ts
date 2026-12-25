// Never changes or removes a weight that you typed in or read from MacroFactor. Those have their own place in the list;
// engine/body/bodyWeight.ts#weightsInUse decides which weight of a day counts.

import type { BodyMetric, WeightEntry } from '../../models/metrics';
import { isPlausibleFatPct } from '../body/bodyFat';
import { addDays } from '../../utils/dates';
import { r1 } from '../../utils/round';

/** A number outside this range is a fault of the source, not a body weight in kilos. */
export const HC_MIN_KG = 30;
export const HC_MAX_KG = 250;
export const HC_WEIGHT_KEEP_DAYS = 365;


export function weightEntryFromBody(m: BodyMetric): WeightEntry | undefined {
  if (m.source !== 'health-connect') return undefined;
  const kg = m.weightKg;
  if (typeof kg !== 'number' || !Number.isFinite(kg) || kg < HC_MIN_KG || kg > HC_MAX_KG) return undefined;
  const entry: WeightEntry = { date: m.date, kg: r1(kg), source: 'health-connect', basis: 'scale' };
  if (isPlausibleFatPct(m.bodyFatPct)) entry.fatPct = r1(m.bodyFatPct);
  return entry;
}

const same = (a: WeightEntry, b: WeightEntry) => a.kg === b.kg && a.fatPct === b.fatPct && a.basis === b.basis;

/**
 * One weighing per day, refreshed when Health Connect says something else. A day that Health Connect no longer returns
 * stays, because it is your measurement; only its weighings past the keep limit go. `changed` counts the new, changed
 * and removed days; at zero `entries` is the list that went in.
 */
export function mergeHealthWeights(existing: WeightEntry[] | undefined, incoming: readonly WeightEntry[], today: string): { entries: WeightEntry[]; changed: number } {
  const list = existing ?? [];
  const cutoff = addDays(today, -HC_WEIGHT_KEEP_DAYS);
  const ours = new Map<string, WeightEntry>();
  const rest: WeightEntry[] = [];
  let changed = 0;
  for (const e of list) {
    if (e.source !== 'health-connect') rest.push(e);
    else if (e.date < cutoff) changed++;
    else ours.set(e.date, e);
  }
  for (const e of incoming) {
    if (e.source !== 'health-connect' || e.date < cutoff) continue;
    const current = ours.get(e.date);
    if (current && same(current, e)) continue;
    ours.set(e.date, e);
    changed++;
  }
  if (changed === 0) return { entries: existing ?? [], changed };
  return { entries: [...rest, ...ours.values()].sort((a, b) => a.date.localeCompare(b.date)), changed };
}
