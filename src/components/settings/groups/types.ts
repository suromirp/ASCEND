import type { SettingsFacts } from '../../../engine/settings/summary/summaryTypes';

// `sheet` is the id of the row whose sheet is open. `reload` reads the facts again after a change.
export interface GroupProps {
  facts: SettingsFacts;
  reload: () => void;
  sheet: string | null;
  setSheet: (key: string | null) => void;
}
