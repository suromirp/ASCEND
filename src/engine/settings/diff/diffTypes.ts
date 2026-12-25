// The shape of an advice rule.

import type { AppSettings } from '../../../storage/core/database';
import type { SettingsPageId } from '../../../data/settingsLayout';

export type AdviceSettings = AppSettings;


export interface AdviceSpec {
  // An id from the definitions.
  id: string;
  // The title and the group come from the definition, see ADVICE_SPECS.
  title: string;
  page: SettingsPageId;
  // Touches the planning: putting it back goes through a proposal with Akkoord.
  plan?: boolean;
  differs: (s: AdviceSettings) => boolean;
  value: (s: AdviceSettings) => string;
  // May not depend on `s`: the backup (storage/integrations/backupMerge.ts#resetWhenMissingKeys) calls reset with {}
  // to see which keys it touches.
  reset: (s: AdviceSettings) => Partial<AdviceSettings>;
}

// A rule without the title and the group, which are in the definition.
export type AdviceRule = Omit<AdviceSpec, 'title' | 'page'>;
