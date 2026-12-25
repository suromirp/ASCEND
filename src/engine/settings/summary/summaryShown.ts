// Which switches of the page "Laat zien en vraagt" are off now while the advice is on: what you turned off yourself. A
// switch that has no place now does not count.

import { ALL_SHOWN, type ShownId } from '../shownSettings';
import { isOutOfSight } from '../fixedSettings';
import { rowSummary } from '../settingsSummary';
import type { SettingsFacts } from './summaryTypes';

// A phone that never chose anything.
const UNTOUCHED: SettingsFacts['settings'] = { strengthTrackedExternally: false, introSoundEnabled: true };

export const shownOff = (f: SettingsFacts): ShownId[] =>
  ALL_SHOWN.filter((id) => {
    if (isOutOfSight(id, f.settings)) return false;
    const row = rowSummary(id, f);
    return !row.hidden && row.checked === false && rowSummary(id, { ...f, settings: UNTOUCHED }).checked !== false;
  });
