// The sums behind the packing list. The base weight is everything in the pack without food and water; the weight you
// leave a village with adds those two.

import { DEFAULT_PACK_ITEMS, HUT_PACK_ITEMS, PACK_GROUPS, type PackGroup, type PackItem } from '../../data/packList';
import { formatNumberNL } from '../../utils/number';
import { isRecord } from '../../utils/guards';
import { kgLabel } from '../../utils/kg';
import type { TrekShelter } from '../../models/goals';

/**
 * Stored in AppSettings.packList. Absent means the example list. `v` is a version of its own, for a later migration.
 */
export interface PackListState {
  v: 1;
  items: PackItem[];
}

// Dry food is 0.8 to 1.0 kg a day, at 400 to 500 kcal per 100 g. A litre of water weighs a kilo.
export const FOOD_KG_PER_DAY = 0.9;
const FOOD_DAY_OPTIONS = [2, 3, 4];
export const WATER_LITER_OPTIONS = [2, 3];
// The case the goal is compared with: the usual one for leaving a village.
const REFERENCE_FOOD_DAYS = 3;
const REFERENCE_WATER_LITERS = 2;

/**
 * Without a list of your own, the example that fits where you sleep: hut to hut without a tent and cooking gear, and
 * otherwise (also for both) the one with a tent.
 */
export function resolvePackItems(stored: PackListState | undefined, shelter: TrekShelter): PackItem[] {
  if (stored) return stored.items;
  return shelter === 'hut' ? HUT_PACK_ITEMS : DEFAULT_PACK_ITEMS;
}

export function baseWeightGrams(items: PackItem[]): number {
  return items.reduce((sum, i) => sum + i.grams, 0);
}

export function groupWeightGrams(items: PackItem[], group: PackGroup): number {
  return baseWeightGrams(items.filter((i) => i.group === group));
}

export function packProgress(items: PackItem[]): { have: number; total: number } {
  return { have: items.filter((i) => i.have).length, total: items.length };
}

export function departureWeightKg(baseGrams: number, foodDays: number, waterLiters: number): number {
  return baseGrams / 1000 + foodDays * FOOD_KG_PER_DAY + waterLiters;
}

export interface DepartureRow {
  foodDays: number;
  /** In the order of WATER_LITER_OPTIONS. */
  kg: number[];
}

export function departureTable(baseGrams: number): DepartureRow[] {
  return FOOD_DAY_OPTIONS.map((foodDays) => ({
    foodDays,
    kg: WATER_LITER_OPTIONS.map((liters) => departureWeightKg(baseGrams, foodDays, liters)),
  }));
}

/** How the list compares with the pack weight of the goal, or undefined when the goal has none. */
export function packVersusGoal(baseGrams: number, goalKg: number | undefined): string | undefined {
  if (goalKg === undefined || !(goalKg > 0)) return undefined;
  const kg = departureWeightKg(baseGrams, REFERENCE_FOOD_DAYS, REFERENCE_WATER_LITERS);
  const diff = Math.round((kg - goalKg) * 10) / 10;
  const lead = `Je doel is ${kgLabel(goalKg)} en met ${REFERENCE_FOOD_DAYS} dagen eten en ${REFERENCE_WATER_LITERS} liter water vertrek je met ${kgLabel(kg)}`;
  if (diff === 0) return `${lead}: precies op je doel.`;
  return diff < 0
    ? `${lead}: ${kgLabel(-diff)} onder je doel.`
    : `${lead}: ${kgLabel(diff)} boven je doel.`;
}

/** Always in grams, also above a thousand: "1.100 g". */
export function formatGrams(grams: number): string {
  return `${formatNumberNL(grams, 0)} g`;
}

export function formatKg(grams: number): string {
  return kgLabel(grams / 1000);
}

export function updateItem(items: PackItem[], id: string, patch: Partial<Pick<PackItem, 'name' | 'grams' | 'have' | 'group'>>): PackItem[] {
  return items.map((i) => (i.id === id ? { ...i, ...patch } : i));
}

export function addItem(items: PackItem[], item: PackItem): PackItem[] {
  return [...items, item];
}

export function removeItem(items: PackItem[], id: string): PackItem[] {
  return items.filter((i) => i.id !== id);
}

/**
 * A backup can be old, edited by hand or cut off. Keeps the items with a name and a sensible weight and counts the
 * rest; an unknown group becomes "overig". An empty list stays empty, because you may have removed everything. Only a
 * missing or unreadable list means there is none.
 */
export function normalizePackList(raw: unknown): { state?: PackListState; skipped: number } {
  if (!isRecord(raw)) return { state: undefined, skipped: raw === undefined ? 0 : 1 };
  if (!Array.isArray(raw.items)) return { state: undefined, skipped: 1 };
  let skipped = 0;
  const seen = new Set<string>();
  const items: PackItem[] = [];
  for (const r of raw.items) {
    if (!isRecord(r) || typeof r.id !== 'string' || !r.id || typeof r.name !== 'string' || !r.name.trim() || typeof r.grams !== 'number' || !Number.isFinite(r.grams) || r.grams < 0 || seen.has(r.id)) {
      skipped++;
      continue;
    }
    seen.add(r.id);
    items.push({
      id: r.id,
      group: PACK_GROUPS.includes(r.group as PackGroup) ? (r.group as PackGroup) : 'overig',
      name: r.name.trim(),
      grams: Math.round(r.grams),
      have: r.have === true,
    });
  }
  return { state: { v: 1, items }, skipped };
}
