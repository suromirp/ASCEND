// How a strength split reads on screen. A split the user named themselves
// is shown as they typed it.
export const SPLIT_PRESET_LABEL: Record<string, string> = {
  upper_lower: 'Bovenlichaam en benen',
  full_body: 'Hele lichaam',
  push_pull_legs: 'Push / pull / legs',
  // De opzetten van de Krachtblok-wizard (engine/weekFromRules.ts#layoutsFor).
  auto: 'Automatisch',
  upper_lower_upper: 'Bovenlichaam, benen, bovenlichaam',
  upper_heavy: 'Bovenlichaam, benen, bovenlichaam, zonder benen',
};

export function splitLabel(split: string): string {
  return SPLIT_PRESET_LABEL[split] ?? split;
}

// "3× per week · boven / onder"
export function strengthBlockLabel(sessionsPerWeek: number, split: string): string {
  return `${sessionsPerWeek}× per week · ${splitLabel(split).toLowerCase()}`;
}
