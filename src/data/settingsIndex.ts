// The index for the search field of the settings (engine/settings/settingsSearch.ts), derived from the declarations
// in engine/settings/settingsDefs/. The keywords hold what somebody may type ("horloge" finds Garmin); the first one
// counts a little more. `route` is the page that opens the setting itself.

import { deriveIndex } from '../engine/settings/settingsDefs/derive';
import type { SettingsPageId } from './settingsLayout';

export type SettingsGroupId = SettingsPageId;

export interface SettingsIndexItem {
  id: string;
  title: string;
  note: string;
  group: SettingsGroupId;
  keywords: string[];
  route?: string;
}

export const SETTINGS_INDEX: SettingsIndexItem[] = deriveIndex();
