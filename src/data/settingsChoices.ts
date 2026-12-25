// The choices in the settings. The choice sheet and the summary (engine/settings/settingsSummary.ts) both read them
// here, so the row and the sheet never say something else. The choices themselves are per group in
// engine/settings/settingsDefs/. A line below an option is a fact about what the choice does.

import { PLANNING_CHOICES } from '../engine/settings/settingsDefs/planning';
import { GOAL_CHOICES } from '../engine/settings/settingsDefs/goal';
import { FORGE_CHOICES } from '../engine/settings/settingsDefs/forge';
import { BODY_CHOICES } from '../engine/settings/settingsDefs/body';
import { TODAY_CHOICES } from '../engine/settings/settingsDefs/today';
import { CONNECTIONS_CHOICES } from '../engine/settings/settingsDefs/connections';
import { DATA_CHOICES } from '../engine/settings/settingsDefs/data';

export type { ChoiceDef } from '../engine/settings/settingsDefs/types';

export const CHOICES = {
  ...PLANNING_CHOICES,
  ...GOAL_CHOICES,
  ...FORGE_CHOICES,
  ...BODY_CHOICES,
  ...TODAY_CHOICES,
  ...CONNECTIONS_CHOICES,
  ...DATA_CHOICES,
} as const;

export type ChoiceId = keyof typeof CHOICES;

/** The value of a choice in the row: `short` when the option has one, otherwise the label. */
export function choiceShort(id: ChoiceId, value: string | number): string {
  const def = CHOICES[id] as { options: readonly { value: string | number; label: string; short?: string }[]; time?: { prefix?: string } };
  const option = def.options.find((o) => o.value === value);
  return option ? option.short ?? option.label : `${def.time?.prefix ?? ''}${value}`;
}
