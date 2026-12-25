// For a training on foot everything you arrange beforehand lives in the Briefing, and the card shows only the name,
// the minutes, how to take turns and one button. A warning never hides behind a tap: bad weather and a failed
// transfer to the watch stay on the card.

import type { MissionChip } from './missionFacts';

type MissionCardButton = 'elsewhere' | 'start' | 'briefing' | 'done';

export interface MissionCardInput {
  // On foot, and not strength in MacroFactor (briefingEntry).
  briefingReach: boolean;
  // See missionButton.
  briefingButton: boolean;
  // Strength tracked in MacroFactor: the short form on the card.
  quickComplete: boolean;
  // Strength in ASCEND: "Training starten".
  inAppStrength: boolean;
  // A training is already running and its pill stands above the tab bar.
  trainingRunning?: boolean;
}

export interface MissionCardView {
  nameOpensBriefing: boolean;
  // `otherFacts` are loose facts such as "Praten kan" or the climb.
  zone: boolean;
  pace: boolean;
  otherFacts: boolean;
  weather: 'full' | 'warning';
  watch: 'full' | 'failed';
  // Hills nearby, the route and clothing.
  beforehand: boolean;
  button: MissionCardButton;
  // False while a training runs: the pill is then the way in.
  startShown: boolean;
}

export function missionCardView(input: MissionCardInput): MissionCardView {
  const briefing = input.briefingReach && !input.quickComplete;
  const button: MissionCardButton = input.quickComplete ? 'elsewhere' : input.inAppStrength ? 'start' : input.briefingButton ? 'briefing' : 'done';
  return {
    nameOpensBriefing: briefing,
    zone: !briefing,
    pace: !briefing,
    otherFacts: !briefing,
    weather: briefing ? 'warning' : 'full',
    watch: briefing ? 'failed' : 'full',
    beforehand: !briefing,
    button,
    startShown: !input.trainingRunning,
  };
}

// The duration and what you cannot do the training without always show, because they are the mission itself.
export function missionChipsShown(chips: readonly MissionChip[], view: Pick<MissionCardView, 'zone' | 'pace' | 'otherFacts'>): MissionChip[] {
  return chips.filter((c) => (c.kind === 'duur' || c.kind === 'kern' ? true : c.kind === 'zone' ? view.zone : c.kind === 'tempo' ? view.pace : view.otherFacts));
}
