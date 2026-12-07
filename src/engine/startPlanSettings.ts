// ASCEND: de instellingen die het eerste voorstel van de start meegeeft (Krachtblok-wizard fase 4, E4.1). Eerder stond
// dit in StartWizard.tsx. Puur.

import type { FirstPlanSetup } from './firstPlan';

// De patch op de instellingen: wat `buildFirstPlan` zegt, en de marathon alleen met een afstand. Het krachtmodel zit er
// nooit in: de patch is in het geheugen gemaakt en zou bij Akkoord het hele model terugzetten. Het niveau van de
// ervaringsvraag (`setup.levelEntry`) schrijft de start na Akkoord apart, vers gelezen en alleen erbij
// (storage/strengthLevelWrite.ts#writeStartLevel, Warden fase 4 punt C). `figure` zit al in `setup.settings`.
export function startSettingsPatch(setup: FirstPlanSetup) {
  const { marathonRaceType, marathonTargetDate, ...settings } = setup.settings;
  return {
    ...settings,
    ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}),
  };
}
