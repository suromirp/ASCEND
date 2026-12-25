import { strengthBlockText } from '../text/strengthBlock';

/** A split you named yourself is shown as you typed it. */
export const SPLIT_PRESET_LABEL: Record<string, string> = {
  upper_lower: 'Upper / lower',
  full_body: 'Full body',
  push_pull_legs: 'Push / pull / legs',
  // The layouts of the strength block wizard.
  auto: 'Automatisch',
  upper_lower_upper: 'Upper, lower, upper',
  upper_heavy: 'Upper, lower, upper, zonder benen',
  push_pull_lower: strengthBlockText.layout.pushPullLower,
};

export function splitLabel(split: string): string {
  return SPLIT_PRESET_LABEL[split] ?? split;
}

/** The layout in words; push, pull, lower has two more days with five trainings. */
export function layoutWords(sessionsPerWeek: number, split: string): string {
  return (split === 'push_pull_lower' && sessionsPerWeek >= 5 ? strengthBlockText.layout.upperLowerPushPullLower : splitLabel(split)).toLowerCase();
}

/** "3× per week · boven / onder". */
export function strengthBlockLabel(sessionsPerWeek: number, split: string): string {
  return `${sessionsPerWeek}× per week · ${layoutWords(sessionsPerWeek, split)}`;
}
