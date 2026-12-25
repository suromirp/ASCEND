// Puts one change of the strength model over what is stored now. A screen builds a whole new model from the one it has
// in memory; meanwhile another tab, or the end of a block, can have stored something else. Only what differs between
// the model the change was built from and the new one is written.

import { isRecord } from '../../../../utils/guards';
import { stableJson } from '../../../planning/weeklyPrescriptionDiff';
import { carrySwaps } from '../../session/exerciseSwaps';
import { BUDGET_CHANGE_LIMITS } from './budgetChange';
import type { GymProfile } from './gymProfile';
import { resolveStrengthSettings } from './strengthSettings';
import type { StrengthSettings } from './strengthSettingsShape';

type Row = Record<string, unknown>;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const recordOf = (value: unknown): Row => (isRecord(value) ? value : {});

// How many layers of a field are compared one by one; below that a value goes as a whole. The rest is one layer.
const LAYERS: Record<string, number> = { forgePlan: 2, stepSwaps: 2 };
// One choice made at once: half of one and half of another would be a program or a rack nobody has.
const WHOLE = new Set(['program', 'dumbbells']);

function changedFields(base: Row, next: Row, stored: Row, layers: (key: string) => number): Row {
  const out: Row = { ...stored };
  for (const key of new Set([...Object.keys(base), ...Object.keys(next)])) {
    if (same(base[key], next[key])) continue;
    const deeper = WHOLE.has(key) ? 0 : layers(key);
    // Emptying a field takes away what this screen knew, not what was added to it elsewhere.
    if (deeper > 0 && isRecord(stored[key]) && (isRecord(next[key]) || (next[key] === undefined && isRecord(base[key])))) {
      const merged = changedFields(recordOf(base[key]), recordOf(next[key]), stored[key] as Row, () => deeper - 1);
      if (next[key] === undefined && Object.keys(merged).length === 0) delete out[key];
      else out[key] = merged;
    } else if (next[key] === undefined) delete out[key];
    else out[key] = next[key];
  }
  return out;
}

/** A list that only grows: every stored row stays, and what was added since `base` comes after it. */
function grown<T>(base: readonly T[], next: readonly T[], stored: readonly T[]): T[] {
  const keys = (rows: readonly T[]) => rows.map((row) => stableJson(row));
  const [was, now, there] = [keys(base), keys(next), new Set(keys(stored))];
  const follows = was.every((key, i) => key === now[i]);
  // The same row again counts (a budget there and back), unless another tab is the one that stored it.
  const added = next.filter((_, i) => (follows ? i >= base.length && !(there.has(now[i]) && !was.includes(now[i])) : !there.has(now[i])));
  return [...stored, ...added];
}

function mergedProfiles(base: StrengthSettings | undefined, next: readonly GymProfile[], stored: StrengthSettings | undefined): GymProfile[] {
  // Without stored gyms the screen worked on the default one.
  const known = resolveStrengthSettings(base).profiles;
  const now = stored?.profiles ?? [];
  const out: GymProfile[] = [];
  for (const profile of next) {
    const before = known.find((p) => p.id === profile.id);
    const current = now.find((p) => p.id === profile.id);
    if (current) out.push(changedFields((before ?? {}) as unknown as Row, profile as unknown as Row, current as unknown as Row, () => 1) as unknown as GymProfile);
    // Removed elsewhere, and not touched here: it stays removed.
    else if (!before || !same(before, profile) || !base?.profiles) out.push(profile);
  }
  return [...out, ...now.filter((p) => !known.some((k) => k.id === p.id) && !next.some((n) => n.id === p.id))];
}

/** Rows of your level and your muscle budgets are history: a write never takes one away. */
export function keepStrengthHistory(stored: StrengthSettings | undefined, next: StrengthSettings | undefined, base: StrengthSettings | undefined = stored): StrengthSettings | undefined {
  const levels = grown(base?.levelHistory ?? [], next?.levelHistory ?? [], stored?.levelHistory ?? []);
  const budgets = grown(base?.budgetChanges ?? [], next?.budgetChanges ?? [], stored?.budgetChanges ?? []).slice(-BUDGET_CHANGE_LIMITS.maxRows);
  const asked = { ...(next?.levelAsked ?? {}) };
  for (const [id, day] of Object.entries(stored?.levelAsked ?? {})) if (!asked[id] || asked[id] < day) asked[id] = day;
  if (!next && levels.length === 0 && budgets.length === 0 && Object.keys(asked).length === 0) return undefined;
  return {
    ...next,
    ...(levels.length > 0 ? { levelHistory: levels } : {}),
    ...(budgets.length > 0 ? { budgetChanges: budgets } : {}),
    ...(Object.keys(asked).length > 0 ? { levelAsked: asked } : {}),
  };
}

/** `base` is the model that `next` was built from, `stored` what is there now. */
export function mergeStrengthChange(base: StrengthSettings | undefined, next: StrengthSettings | undefined, stored: StrengthSettings | undefined): StrengthSettings | undefined {
  const merged = changedFields(recordOf(base), recordOf(next), recordOf(stored), (key) => LAYERS[key] ?? 1) as StrengthSettings;
  if (next?.profiles && !same(base?.profiles, next.profiles)) merged.profiles = mergedProfiles(base, next.profiles, stored);
  if (!same(base?.exerciseSwaps, next?.exerciseSwaps)) {
    const swaps = carrySwaps(stored?.exerciseSwaps, base?.exerciseSwaps, next?.exerciseSwaps);
    if (swaps) merged.exerciseSwaps = swaps;
    else delete merged.exerciseSwaps;
  }
  // Never a gym that was removed in the other tab.
  const { profiles } = merged;
  if (merged.activeProfileId && profiles) {
    merged.activeProfileId = [merged.activeProfileId, stored?.activeProfileId, next?.activeProfileId, profiles[0]?.id].find((id) => profiles.some((p) => p.id === id));
  }
  const kept = keepStrengthHistory(stored, { ...merged, levelHistory: next?.levelHistory, budgetChanges: next?.budgetChanges }, base);
  for (const key of ['levelHistory', 'budgetChanges'] as const) if (kept && kept[key] === undefined) delete kept[key];
  return kept && (next || Object.keys(kept).length > 0) ? kept : undefined;
}
