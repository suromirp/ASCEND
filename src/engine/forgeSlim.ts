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

// Lopen en bergen, vaste getallen uit docs/onderzoek/Forge doel lopen en bergen 2026-12-03.md (doelen per spier):
// quadriceps, hamstrings, bil en kuit op kracht (8, kuit zakt niet mee), de bovenlichaamspieren op onderhoud (4),
// tibialis 2. Overige spieren (onderrug, core, heupabductoren) geen eigen doel.
// Bovenrug met voorrang (I-304, het onderzoek: houding onder de rugzak): 6, de bovenkant van onderhoud. Dat geeft
// hem voorrang bij aanvullen en hij gaat als laatste van het bovenlichaam omlaag bij inkorten; zijn minimum blijft 4.
const UPPER_BACK_FIRST = 6;
const RUN_HILLS: Partial<Record<MuscleGroup, number>> = {
  quadriceps: BUDGET_ADVICE.kracht, hamstrings: BUDGET_ADVICE.kracht, glutes: BUDGET_ADVICE.kracht, calves: BUDGET_ADVICE.kracht,
  chest: BUDGET_ADVICE.onderhoud, lats: BUDGET_ADVICE.onderhoud, upper_back: UPPER_BACK_FIRST, side_delts: BUDGET_ADVICE.onderhoud,
  rear_delts: BUDGET_ADVICE.onderhoud, biceps: BUDGET_ADVICE.onderhoud, triceps: BUDGET_ADVICE.onderhoud,
  tibialis: 2,
};

// De bovengrens per spier bij je doel. Lopen en bergen uit het onderzoek: benen en kuit 10, bovenlichaam 6,
// tibialis 4. Uiterlijk: groei tot 20 (BUDGET_ADVICE.groeiMax). Kracht: 10, net boven het krachtdoel van 8 (uitleg
// waar het ontwerp open is: zelfde bovengrens als de benen bij lopen en bergen). Een meelifter zonder doel: 0.
// Focus (F1) mag een doel verhogen, nooit boven deze grens.
const RUN_HILLS_MAX: Partial<Record<MuscleGroup, number>> = {
  quadriceps: 10, hamstrings: 10, glutes: 10, calves: 10,
  chest: 6, lats: 6, upper_back: 6, side_delts: 6, rear_delts: 6, biceps: 6, triceps: 6,
  tibialis: 4,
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
// - uiterlijk (het advies): elke doelspier op groei;
// - kracht: elke doelspier op kracht;
// - lopen en bergen: RUN_HILLS hierboven (het onderzoek van 2026-12-03).
// Daarna, in deze volgorde:
// - focus (F1, muscleBudget.ts#focusTargets): de gekozen spieren keer 1,5, begrensd op slimMaxima;
// - K1 (muscleBudget.ts#legsForRunLoad): bij drie of meer beenzware duurdagen gaan quadriceps, hamstrings en bil
//   naar hoogstens 6, ook als ze in focus staan (herstel voor de benen gaat voor).
export function slimTargets(aim: StrengthAim, opts: SlimTargetOptions = {}): Budget {
  let base: Budget;
  if (aim === 'uiterlijk') base = referenceTargets();
  else if (aim === 'lopen_bergen') base = referenceTargets(RUN_HILLS);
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
