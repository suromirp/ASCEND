// ASCEND: één voorkeur van het krachtmodel opslaan zonder de rest uit het geheugen terug te zetten (Warden fase 5,
// punt 3). Een schakelaar in Instellingen of in het blad Krachtblok verandert alleen zijn eigen veld; `forgePlan`
// (met lightWeeks en undoneAt) en de niveauregels blijven zoals ze in de opslag staan, ook als een ander tabblad of
// het blokeinde ze net veranderde. Eén settings-transactie; het scherm neemt daarna de opslag over.

import type { StrengthSettings } from '../engine/strengthSettings';
import { DEFAULT_SETTINGS, MetaRepo, type AppSettings } from './database';

export type SettingsUpdate = (change: (stored: AppSettings | undefined) => AppSettings) => Promise<AppSettings>;

const settingsUpdate: SettingsUpdate = (change) => MetaRepo.update<AppSettings>('settings', change);

// Een vaste patch, of een functie op het vers gelezen model (zoals withProfile).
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
