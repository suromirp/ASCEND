// All definitions of the settings, one file per group. The explanations are in help/ and do not load at the start
// (data/settingsHelpKeys.ts).

import type { SettingsPageId } from '../../../data/settingsLayout';
import type { SettingDef } from './types';
import { PLANNING } from './planning';
import { GOAL } from './goal';
import { FORGE } from './forge';
import { BODY } from './body';
import { TODAY } from './today';
import { CONNECTIONS } from './connections';
import { DATA } from './data';
import { GUIDES } from './guides';

// The order of the groups on the overview (SETTINGS_PAGES).
export const PAGE_ORDER: readonly SettingsPageId[] = ['planning', 'doel', 'forge', 'lichaam', 'app', 'laat-zien', 'gidsen'];

export const ALL_DEFS: readonly SettingDef[] = [...PLANNING, ...GOAL, ...FORGE, ...BODY, ...TODAY, ...CONNECTIONS, ...DATA, ...GUIDES];

export const DEFS: Readonly<Record<string, SettingDef>> = Object.fromEntries(ALL_DEFS.map((d) => [d.id, d]));
