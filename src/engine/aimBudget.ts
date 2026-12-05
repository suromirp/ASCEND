// ASCEND: het richtdoel en de bovengrens per spier bij je krachtdoel (Forge slim, D2; Krachtblok-wizard 5.1). Uit
// forgeSlim.ts gehaald zodat focusPlan.ts ze kan lezen zonder kringverwijzing; forgeSlim.ts geeft ze door. Geldt bij
// Slim en bij Vast. Puur: geen React, geen opslag.

import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import { BUDGET_ADVICE, TARGET_MUSCLES, focusTargets, legsForRunLoad, referenceTargets, type Budget, type MuscleStand } from './muscleBudget';
import type { StrengthAim } from './strengthSettings';

// Sterk voor de berg (code-naam lopen_bergen), de waarden uit het besluit van 2026-12-05 (docs/ontwerp/Krachtblok
// wizard ontwerp en bouwplan 2026-12-05.md, 5.1), per groep: benen 8, bil 4, kuit 6, romp 2, rug, borst en schouders
// 6, armen 4. Per spier: quadriceps, hamstrings en bil 8 (de bil zit ook in de benen); kuit 6; borst, brede rug,
// bovenrug en schouders opzij 6; schouders achter, biceps en triceps 4 (zij krijgen de helft van de sets van roeien en
// drukken erbij); scheen 2; romp 2 (een meelifter wordt doelspier zodra hij een doel boven 0 heeft). Onderrug en
// heupspieren geen eigen doel. De bovenrug blijft 6 (I-304: houding onder de rugzak).
const RUN_HILLS: Partial<Record<MuscleGroup, number>> = {
  quadriceps: BUDGET_ADVICE.kracht, hamstrings: BUDGET_ADVICE.kracht, glutes: BUDGET_ADVICE.kracht, calves: 6,
  chest: 6, lats: 6, upper_back: 6, side_delts: 6,
  rear_delts: BUDGET_ADVICE.onderhoud, biceps: BUDGET_ADVICE.onderhoud, triceps: BUDGET_ADVICE.onderhoud,
  tibialis: 2, core: 2,
};

// De bovengrens per spier bij je doel. Sterk voor de berg (5.1): brede rug en bovenrug 15 (de rug draagt de rugzak;
// alleen een blok met niveaus haalt dat, via focusPlan.ts), schouders opzij en achter 9 (meer is voor schouders bij
// elk doel 9), borst, biceps en triceps 6, benen en kuit 10, romp 4, scheen 4. Spiermassa: groei tot 20
// (BUDGET_ADVICE.groeiMax). Maximale kracht en Algemene fitheid: 10 (uitleg waar het ontwerp open is: zelfde
// bovengrens als de benen bij de berg). Een meelifter zonder doel: 0. Focus mag een doel verhogen, nooit boven deze grens.
const RUN_HILLS_MAX: Partial<Record<MuscleGroup, number>> = {
  quadriceps: 10, hamstrings: 10, glutes: 10, calves: 10,
  lats: 15, upper_back: 15, side_delts: 9, rear_delts: 9, chest: 6, biceps: 6, triceps: 6,
  tibialis: 4, core: 4,
};
export function slimMaxima(aim: StrengthAim): Budget {
  const out = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, 0])) as Budget;
  for (const m of MUSCLE_GROUPS) {
    if (aim === 'lopen_bergen') out[m] = RUN_HILLS_MAX[m] ?? 0;
    else if (TARGET_MUSCLES.includes(m)) out[m] = aim === 'uiterlijk' ? BUDGET_ADVICE.groeiMax : 10;
  }
  return out;
}

export interface SlimTargetOptions {
  // K1: zoveel beenzware duurdagen deze week (legLoad.ts#legHeavyEnduranceDays).
  legHeavyDays?: number;
  // F1: de focusspieren van de actieve strategie (forgePlan[strategyId].focus), als die al ingaat.
  focus?: readonly MuscleGroup[];
}

// Het richtdoel per spier bij je doel (D2 met de standen uit het besluit):
// - uiterlijk, Spiermassa (het advies): elke doelspier op groei;
// - kracht, Maximale kracht: elke doelspier op kracht;
// - fitheid, Algemene fitheid: elke doelspier 6 (BUDGET_ADVICE.groeiMin), hoogstens 10;
// - lopen_bergen, Sterk voor de berg: RUN_HILLS hierboven.
// Daarna, in deze volgorde:
// - focus (F1, muscleBudget.ts#focusTargets): de gekozen spieren keer 1,5, begrensd op slimMaxima;
// - K1 (muscleBudget.ts#legsForRunLoad): bij drie of meer beenzware duurdagen gaan quadriceps, hamstrings en bil
//   naar hoogstens 6, ook als ze in focus staan (herstel voor de benen gaat voor).
export function slimTargets(aim: StrengthAim, opts: SlimTargetOptions = {}): Budget {
  let base: Budget;
  if (aim === 'uiterlijk') base = referenceTargets();
  else if (aim === 'lopen_bergen') base = referenceTargets(RUN_HILLS);
  else if (aim === 'fitheid') base = referenceTargets(Object.fromEntries(TARGET_MUSCLES.map((m) => [m, BUDGET_ADVICE.groeiMin])));
  else {
    const stands: Partial<Record<MuscleGroup, MuscleStand>> = {};
    for (const m of TARGET_MUSCLES) stands[m] = 'kracht';
    base = referenceTargets(stands);
  }
  if (opts.focus && opts.focus.length > 0) {
    const max = slimMaxima(aim);
    // Uitleg waar het ontwerp open is: hier geen weektijd om tegen te toetsen (fits altijd waar); de tijdsgrens per
    // training kort daarna in op vulgraad, en weekFromRules.ts toetst wel tegen de week.
    const focused = focusTargets(base, opts.focus, () => true);
    for (const m of opts.focus) focused[m] = Math.max(base[m], Math.min(focused[m], max[m] > 0 ? max[m] : focused[m]));
    base = focused;
  }
  return legsForRunLoad(base, opts.legHeavyDays ?? 0);
}
