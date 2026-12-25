// Roughly is enough: the weight is used for the pack as a share of body weight, the leg index and protein per kg.

import type { WeightEntry } from '../../models/metrics';
import { addDays, daysBetween } from '../../utils/dates';

export const WEIGHT_REMINDER_DAYS = 14;
const SNOOZE_DAYS = 3;

export function latestWeight(entries: WeightEntry[] | undefined): WeightEntry | undefined {
  return [...(entries ?? [])].sort((a, b) => b.date.localeCompare(a.date))[0];
}

/**
 * `reminderDays` 0 means never. "Niet nu" never waits longer than the interval itself, so a daily reminder is back
 * tomorrow.
 */
export function weightDue(entries: WeightEntry[] | undefined, snoozedAt: string | undefined, asOf: string, reminderDays: number = WEIGHT_REMINDER_DAYS): boolean {
  if (reminderDays <= 0) return false;
  if (snoozedAt && asOf < addDays(snoozedAt, Math.min(SNOOZE_DAYS, reminderDays))) return false;
  const last = latestWeight(entries);
  return !last || daysBetween(last.date, asOf) >= reminderDays;
}

/**
 * A weighing from Health Connect has its own place next to what was typed or read from MacroFactor: at most one of
 * each per day.
 */
export const isHealthConnectWeight = (e: Pick<WeightEntry, 'source'>): boolean => e.source === 'health-connect';
const sameWeightPlace = (a: Pick<WeightEntry, 'date' | 'source'>, b: Pick<WeightEntry, 'date' | 'source'>): boolean => a.date === b.date && isHealthConnectWeight(a) === isHealthConnectWeight(b);

/** A second entry on the same day replaces the first. A weighing from Health Connect of that day stays. */
export function addWeightEntry(entries: WeightEntry[] | undefined, entry: WeightEntry): WeightEntry[] {
  return [...(entries ?? []).filter((e) => !sameWeightPlace(e, entry)), entry].sort((a, b) => a.date.localeCompare(b.date));
}

/** Undefined without a weight. */
export function packSharePct(packKg: number, entries: WeightEntry[] | undefined): number | undefined {
  const last = latestWeight(entries);
  return last && last.kg > 0 ? Math.round((packKg / last.kg) * 100) : undefined;
}

/**
 * Every place that needs the body weight reads this and never the raw list, so that both switches count everywhere.
 * They are required arguments on purpose: a caller that forgets one does not compile. One weight per day: typed or
 * MacroFactor goes before Health Connect, because it was a deliberate choice and a trend is calmer than one weighing.
 */
export function weightsInUse(entries: WeightEntry[] | undefined, fromMacroFactor: boolean | undefined, fromHealthConnect: boolean | undefined): WeightEntry[] {
  const own = new Map<string, WeightEntry>();
  const linked = new Map<string, WeightEntry>();
  for (const e of entries ?? []) {
    if (fromMacroFactor === false && e.source === 'macrofactor') continue;
    if (fromHealthConnect === false && isHealthConnectWeight(e)) continue;
    (isHealthConnectWeight(e) ? linked : own).set(e.date, e);
  }
  const out: WeightEntry[] = [...own.values()].map((e) => {
    const other = linked.get(e.date);
    return e.fatPct === undefined && other?.fatPct !== undefined ? { ...e, fatPct: other.fatPct } : e;
  });
  for (const [date, e] of linked) if (!own.has(date)) out.push(e);
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The latest entry in use. From MacroFactor that is a trend weight. */
export function currentBodyKg(entries: WeightEntry[] | undefined, fromMacroFactor: boolean | undefined, fromHealthConnect: boolean | undefined): number | undefined {
  return latestWeight(weightsInUse(entries, fromMacroFactor, fromHealthConnect))?.kg;
}

export const MACROFACTOR_FRESH_DAYS = 14;

/** A linked weight of the last two weeks: then there is no reason to ask for a weight. */
export function freshLinkedWeight(entries: WeightEntry[] | undefined, fromMacroFactor: boolean | undefined, fromHealthConnect: boolean | undefined, asOf: string): WeightEntry | undefined {
  const last = latestWeight(weightsInUse(entries, fromMacroFactor, fromHealthConnect));
  return last && (last.source === 'macrofactor' || isHealthConnectWeight(last)) && daysBetween(last.date, asOf) <= MACROFACTOR_FRESH_DAYS ? last : undefined;
}

/** Whether anything is stored at all, with the switch on or off. */
export function hasHealthConnectWeight(entries: WeightEntry[] | undefined): boolean {
  return (entries ?? []).some(isHealthConnectWeight);
}

/** Whether anything is stored at all, with the switch on or off. */
export function hasMacroFactorWeight(entries: WeightEntry[] | undefined): boolean {
  return (entries ?? []).some((e) => e.source === 'macrofactor');
}
