// Which setting has an explanation, and how to load the texts. The settings pages load them beforehand; elsewhere the
// first tap on the i does. Whether there is an explanation can be read here without loading anything.

import { deriveHelpKeys } from '../engine/settings/settingsDefs/derive';
import type { SettingsHelp } from './settingsHelp';

const KEYS = new Set(deriveHelpKeys().keys);

export const hasSettingsHelp = (key: string): boolean => KEYS.has(key);

type HelpModule = typeof import('./settingsHelp');
let loaded: HelpModule | undefined;
let loading: Promise<HelpModule> | undefined;

/** Loads the texts once; a failed attempt may be tried again. */
export function loadSettingsHelp(): Promise<HelpModule> {
  if (loaded) return Promise.resolve(loaded);
  loading ??= import('./settingsHelp').then(
    (m) => (loaded = m),
    (e: unknown) => {
      loading = undefined;
      throw e;
    },
  );
  return loading;
}

/** Undefined when the texts are not loaded yet: call loadSettingsHelp first. */
export function settingsHelpIfLoaded(key: string, named: boolean, strengthOn: boolean = true): SettingsHelp | undefined {
  return loaded?.settingsHelp(key, named, strengthOn);
}
