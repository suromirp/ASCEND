// ASCEND: de instellingen die het eerste voorstel van de start meegeeft (Krachtblok-wizard fase 4, E4.1). Eerder stond
// dit in StartWizard.tsx; het niveau van de ervaringsvraag komt er nu bij als regel in het krachtmodel. Puur.

import type { FirstPlanSetup } from './firstPlan';
import { withStartLevel } from './levelSheet';
import type { StrengthSettings } from './strengthSettings';

// De patch op de instellingen: wat `buildFirstPlan` zegt, de marathon alleen met een afstand, en het krachtmodel alleen
// als de ervaringsvraag een antwoord kreeg. Het krachtmodel is het opgeslagen model plus één regel achteraan; elke
// regel die er stond blijft staan. `figure` zit al in `setup.settings` (alleen als je man of vrouw koos).
export function startSettingsPatch(setup: FirstPlanSetup, storedModel: StrengthSettings | undefined) {
  const { marathonRaceType, marathonTargetDate, ...settings } = setup.settings;
  const model = withStartLevel(storedModel, setup.levelEntry);
  return {
    ...settings,
    ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}),
    ...(model ? { strengthModel: model } : {}),
  };
}
