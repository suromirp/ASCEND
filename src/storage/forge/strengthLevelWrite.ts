// Writes your level without putting the strength model from memory back. A change is a function that makes a new
// model; it runs in one settings transaction on what is stored now, and only what it added to levelHistory,
// levelAsked and levelMode is kept. Every other field stays as stored, also when another tab just changed it.

import { MetaRepo, DEFAULT_SETTINGS, type AppSettings } from '../core/database';
import type { LevelEntry } from '../../engine/forge/program/strengthSettings/levelHistory';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { withStartLevel } from '../../engine/forge/program/levelSheet';

export type LevelChange = (model: StrengthSettings | undefined) => StrengthSettings | undefined;

/** What this needs from the storage; the tests pass their own. */
export type SettingsUpdate = (change: (stored: AppSettings | undefined) => AppSettings) => Promise<AppSettings>;

const settingsUpdate: SettingsUpdate = (change) => MetaRepo.update<AppSettings>('settings', change);

/**
 * Keeps only what was added, so a function that removes or rewrites a line of the history has no effect
 * (append-only). A new line gets the time `at`, which orders a milestone and a choice on the same day.
 */
export function levelOnly(fresh: StrengthSettings | undefined, next: StrengthSettings | undefined, at?: string): StrengthSettings | undefined {
  const had = fresh?.levelHistory ?? [];
  const after = next?.levelHistory ?? [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const prefix = after.length >= had.length && had.every((e, i) => same(e, after[i]));
  const added = (prefix ? after.slice(had.length) : []).map((e) => (at && !e.at ? { ...e, at } : e));
  const asked = { ...(fresh?.levelAsked ?? {}) };
  let askedChanged = false;
  for (const [id, date] of Object.entries(next?.levelAsked ?? {})) {
    if (asked[id] !== date && (!asked[id] || date > asked[id])) { asked[id] = date; askedChanged = true; }
  }
  // The mode is a preference and not a line of the history: only a valid value that differs is written, and without a
  // value the stored one stays.
  const mode = next?.levelMode === 'een' || next?.levelMode === 'onderdeel' ? next.levelMode : undefined;
  const modeChanged = mode !== undefined && mode !== fresh?.levelMode;
  if (added.length === 0 && !askedChanged && !modeChanged) return fresh;
  return {
    ...(fresh ?? {}),
    ...(modeChanged ? { levelMode: mode } : {}),
    ...(added.length > 0 ? { levelHistory: [...had, ...added] } : {}),
    ...(askedChanged ? { levelAsked: asked } : {}),
  } as StrengthSettings;
}

/** Returns the settings as they are now, so the screen can take them over. */
export async function writeLevelChange(change: LevelChange, update: SettingsUpdate = settingsUpdate, now: () => string = () => new Date().toISOString()): Promise<AppSettings> {
  return update((stored) => {
    const base: AppSettings = { ...DEFAULT_SETTINGS, ...stored };
    const model = levelOnly(base.strengthModel, change(base.strengthModel), now());
    return model === base.strengthModel ? base : { ...base, strengthModel: model };
  });
}

/** The answer to the experience question of the start, after Akkoord. */
export function writeStartLevel(entry: LevelEntry, update: SettingsUpdate = settingsUpdate): Promise<AppSettings> {
  return writeLevelChange((m) => withStartLevel(m, entry) ?? m, update);
}
