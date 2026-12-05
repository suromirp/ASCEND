// ASCEND: Forge slim, stap 3 en 4 (docs/visie forge slim, §11 en §14; docs/beslissingen/2026-12-03-forge-slim-keuzes.md).
// Wat het inkorten op vulgraad (muscleBudget.ts#trimByBudget) nodig heeft: het richtdoel per spier uit je doel, en
// wat elke spier deze week al kreeg of nog krijgt. Alleen bij Slim; bij Vast geeft `slimBudgetFor` niets en blijft
// alles zoals het was.
//
// A3: slim kort alleen in binnen de grens die je zelf koos (Hoogstens per krachttraining of de korte versie), voor
// deze sessie. Het verandert nooit de planning over dagen heen; dat komt later en dan alleen via een voorstel.
// Puur: geen React, geen opslag.

import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import { doneThisWeek, weekSoFarFor } from './budgetShadow';
import { focusBlock } from './focusAdvice';
import { legHeavyEnduranceDays } from './legLoad';
import { BUDGET_ADVICE, TARGET_MUSCLES, focusTargets, legsForRunLoad, referenceTargets, type Budget, type MuscleStand } from './muscleBudget';
import type { CapBudget } from './forgeTimeCap';
import { resolveStrengthSettings, type StrengthAim, type StrengthSettings } from './strengthSettings';

// Wat slim meekrijgt aan capSlots of exercisesForVariant. Zonder `whenStuck` geldt het advies 'tijd' (I6): eerst
// de minimumrand, en pas als de grens anders niet haalbaar is mag een hoofdspier eronder.
export type SlimBudget = CapBudget;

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

// De focus die op `date` geldt: die van de actieve strategie, en pas vanaf de dag van kiezen.
// Een focus heeft geen einde in de engine: is het blok klaar (focusAdvice.ts#focusBlock, 'klaar'), dan blijft de focus
// gelden tot je met Akkoord een nieuwe kiest (F5 stelt die voor, Forge plant nooit zelf). Alleen 'geen' (geen focus,
// lege lijst of nog niet begonnen) levert undefined.
export function focusOn(model: StrengthSettings | undefined, strategyId: string | undefined, date: string): MuscleGroup[] | undefined {
  if (!strategyId) return undefined;
  const focus = model?.forgePlan?.[strategyId]?.focus;
  if (focusBlock({ focus, date }).state === 'geen') return undefined;
  return focus ? [...focus.muscles] : undefined;
}

// De rest van de week voor deze sessie. Met de planning erbij (A4, I1: gedaan plus gepland), anders alleen gedaan.
export interface SlimWeek {
  plannedSessionId?: string;
  planned?: readonly Pick<PlannedSession, 'id' | 'templateId' | 'scheduledDate' | 'status'>[];
  templates?: readonly SessionTemplate[];
  today?: string;
  // De actieve krachtstrategie (strengthProgram.ts#activeStrengthStrategy), voor de focus uit forgePlan.
  strategyId?: string;
}

// Slim aan: het richtdoel en de weekstand. Vast (het advies): undefined, en dan verandert er niets.
export function slimBudgetFor(args: { model: StrengthSettings | undefined; logs: readonly SessionLog[]; date: string; week?: SlimWeek }): SlimBudget | undefined {
  const s = resolveStrengthSettings(args.model);
  if (s.forgeMode !== 'slim') return undefined;
  const w = args.week;
  const weekSoFar = w?.planned && w.templates && w.today
    ? weekSoFarFor({ planned: w.planned, templates: w.templates, model: args.model ?? {}, date: args.date, today: w.today, logs: args.logs, plannedSessionId: w.plannedSessionId })
    : doneThisWeek(args.logs, args.date, w?.plannedSessionId);
  // K1: de beenzware duurdagen deze week, alleen met de planning erbij (anders weet de engine niet wat er nog komt).
  const legHeavyDays = w?.planned && w.templates && w.today
    ? legHeavyEnduranceDays({ date: args.date, today: w.today, planned: w.planned, logs: args.logs, templates: w.templates })
    : 0;
  const targets = slimTargets(s.strengthAim, { legHeavyDays, focus: focusOn(args.model, w?.strategyId, args.date) });
  return { targets, weekSoFar, whenStuck: s.forgeWhenStuck };
}

// Het sessieplafond (F2): nooit meer dan zoveel harde sets voor één spier in één training.
export const SESSION_CAP = BUDGET_ADVICE.sessionCap;
