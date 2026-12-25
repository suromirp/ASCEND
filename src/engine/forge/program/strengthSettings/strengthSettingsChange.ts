import { BUDGET_CHANGE_LIMITS, intactBudgetChange, type BudgetChange } from './budgetChange';
import type { GymProfile } from './gymProfile';
import type { StrengthSettings } from './strengthSettingsShape';
import { intactLevelEntry, type LevelEntry } from './levelHistory';
import { isRealDay } from './storedValues';
import { resolveStrengthSettings } from './strengthSettings';

/** Adds an entry at the end. An invalid one changes nothing; existing entries stay as they are. */
export function withLevelEntry(raw: StrengthSettings | undefined, entry: LevelEntry): StrengthSettings {
  const row = intactLevelEntry(entry);
  if (!row) return { ...raw };
  // The same entry twice in a row (the start twice on a day, a double tap) is written once.
  const last = [...(raw?.levelHistory ?? [])].reverse().find((e) => (e.part ?? undefined) === (row.part ?? undefined));
  if (last && last.level === row.level && last.from === row.from && last.source === row.source && (last.reason ?? '') === (row.reason ?? '')) return { ...raw };
  return { ...raw, levelHistory: [...(raw?.levelHistory ?? []), row] };
}

/** Liever niet on a proposal: adds the day for every milestone the proposal rested on. The level does not change. */
export function withLevelAsked(raw: StrengthSettings | undefined, rowIds: readonly string[], date: string): StrengthSettings {
  if (!isRealDay(date) || rowIds.length === 0) return { ...raw };
  const asked = { ...(raw?.levelAsked ?? {}) };
  for (const id of rowIds) if (id) asked[id] = date;
  return { ...raw, levelAsked: asked };
}

/**
 * Adds a budget change at the end. The limits hold only here and only for the new row: at most maxSets, the reason
 * cut to maxReason. Existing rows stay as they are, but when the list is full (maxRows) the oldest one falls away. An
 * invalid row changes nothing.
 */
export function withBudgetChange(raw: StrengthSettings | undefined, change: BudgetChange): StrengthSettings {
  const row = intactBudgetChange(change);
  if (!row || row.from > BUDGET_CHANGE_LIMITS.maxSets || row.to > BUDGET_CHANGE_LIMITS.maxSets) return { ...raw };
  const clean = { ...row, reason: row.reason.trim().slice(0, BUDGET_CHANGE_LIMITS.maxReason) };
  const rows = [...(raw?.budgetChanges ?? []), clean];
  return { ...raw, budgetChanges: rows.slice(Math.max(0, rows.length - BUDGET_CHANGE_LIMITS.maxRows)) };
}

/** The settings with the active profile changed. The first time, the default profile becomes a stored one. */
export function withProfile(raw: StrengthSettings | undefined, patch: Partial<GymProfile>): StrengthSettings {
  const resolved = resolveStrengthSettings(raw);
  const current = resolved.profile;
  const next: GymProfile = { ...current, ...patch, id: current.id };
  const others = (raw?.profiles ?? []).filter((p) => p.id !== current.id);
  return { ...raw, activeProfileId: next.id, profiles: [next, ...others] };
}

/** One entry of a record per exercise set or cleared (undefined clears it). */
export function withExerciseValue<K extends 'restSeconds' | 'exerciseNotes'>(
  raw: StrengthSettings | undefined,
  field: K,
  exerciseId: string,
  value: NonNullable<StrengthSettings[K]>[string] | undefined,
): StrengthSettings {
  const current = { ...(raw?.[field] ?? {}) } as Record<string, unknown>;
  if (value === undefined) delete current[exerciseId];
  else current[exerciseId] = value;
  const next = { ...raw, [field]: current };
  if (Object.keys(current).length === 0) delete next[field];
  return next;
}
