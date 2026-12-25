// The explanation behind the InfoButton in the settings, joined from engine/settings/settingsDefs/help/ by the id
// of the setting. These texts are long, so this file never loads at the start of the app: everything reads them
// through data/settingsHelpKeys.ts.

import { ALL_DEFS } from '../engine/settings/settingsDefs/index';
import { PLANNING_HELP } from '../engine/settings/settingsDefs/help/planning';
import { GOAL_HELP, GOAL_WITHOUT_STRENGTH } from '../engine/settings/settingsDefs/help/goal';
import { FORGE_HELP } from '../engine/settings/settingsDefs/help/forge';
import { BODY_HELP, BODY_WITHOUT_NAMES } from '../engine/settings/settingsDefs/help/body';
import { TODAY_HELP } from '../engine/settings/settingsDefs/help/today';
import { CONNECTIONS_HELP } from '../engine/settings/settingsDefs/help/connections';
import { DATA_HELP } from '../engine/settings/settingsDefs/help/data';
import { GUIDES_HELP } from '../engine/settings/settingsDefs/help/guides';

export interface SettingsHelp {
  title: string;
  lead: string;
  points: { head: string; text: string }[];
}

export const HELP: Record<string, SettingsHelp> = {
  ...PLANNING_HELP, ...GOAL_HELP, ...FORGE_HELP, ...BODY_HELP, ...TODAY_HELP, ...CONNECTIONS_HELP, ...DATA_HELP, ...GUIDES_HELP,
};
const WITHOUT_STRENGTH: Record<string, SettingsHelp> = { ...GOAL_WITHOUT_STRENGTH };
const WITHOUT_NAMES: Record<string, SettingsHelp> = { ...BODY_WITHOUT_NAMES };

/** By `helpKey ?? id` of every setting with `help: true`. */
export const SETTINGS_HELP: Record<string, SettingsHelp> = Object.fromEntries(
  ALL_DEFS.flatMap((d) => (d.help === true && HELP[d.id] ? [[d.helpKey ?? d.id, HELP[d.id]]] : [])),
);

// Without naming alcohol and cannabis, for when "Voorbeelden bij naam noemen" is off.
const NEUTRAL_HELP: Record<string, SettingsHelp> = Object.fromEntries(
  ALL_DEFS.flatMap((d) => (d.help === true && WITHOUT_NAMES[d.id] ? [[d.helpKey ?? d.id, WITHOUT_NAMES[d.id]]] : [])),
);

/**
 * `named` is the setting "Voorbeelden bij naam noemen". `strengthOn` is "Krachttraining": when that is off, the
 * explanation without strength is used if there is one.
 */
export function settingsHelp(key: string, named: boolean = true, strengthOn: boolean = true): SettingsHelp | undefined {
  return (!strengthOn && WITHOUT_STRENGTH[key]) || (!named && NEUTRAL_HELP[key]) || SETTINGS_HELP[key];
}
