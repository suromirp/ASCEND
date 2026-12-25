import { DEFS } from '../../../engine/settings/settingsDefs';
import { isOutOfSight } from '../../../engine/settings/fixedSettings';
import { rowSummary } from '../../../engine/settings/settingsSummary';
import { type SettingsFacts } from '../../../engine/settings/summary/summaryTypes';

// Whether a row is there now (the conditions are in data/settingsLayout.ts and fixedSettings.ts). A heading or block
// around rows asks anyShown over all of them, never rowShown of the first. A heading with a list only draws when at
// least one row is there, so there is no empty frame.
export const rowShown = (id: string, facts: SettingsFacts): boolean => !rowSummary(id, facts).hidden && !isOutOfSight(id, facts.settings);
export const anyShown = (ids: string[], facts: SettingsFacts): boolean => ids.some((id) => rowShown(id, facts));
// The line behind "Fijn afstellen": the titles of the rows that show there now.
export const shownTitles = (ids: string[], facts: SettingsFacts): string => ids.filter((id) => rowShown(id, facts)).map((id) => DEFS[id].rowTitle ?? DEFS[id].title).join(', ');
