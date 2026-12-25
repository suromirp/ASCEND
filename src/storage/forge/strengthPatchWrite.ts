// Stores one preference of the strength model without putting the rest back from memory. A switch changes only its
// own field; `forgePlan` and the level history stay as stored, also when another tab or the end of a block just
// changed them.

import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { DEFAULT_SETTINGS, MetaRepo, type AppSettings } from '../core/database';

export type SettingsUpdate = (change: (stored: AppSettings | undefined) => AppSettings) => Promise<AppSettings>;

const settingsUpdate: SettingsUpdate = (change) => MetaRepo.update<AppSettings>('settings', change);

/** A fixed patch, or a function on the freshly read model. */
export type StrengthPatch = Partial<StrengthSettings> | ((fresh: StrengthSettings | undefined) => Partial<StrengthSettings>);

export function strengthPatchOn(fresh: StrengthSettings | undefined, patch: StrengthPatch): StrengthSettings {
  const fields = typeof patch === 'function' ? patch(fresh) : patch;
  return { ...(fresh ?? {}), ...fields };
}

export function writeStrengthPatch(patch: StrengthPatch, update: SettingsUpdate = settingsUpdate): Promise<AppSettings> {
  return update((stored) => {
    const base: AppSettings = { ...DEFAULT_SETTINGS, ...stored };
    return { ...base, strengthModel: strengthPatchOn(base.strengthModel, patch) };
  });
}
