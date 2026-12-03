// ASCEND: Forge slim, stap 3 (docs/visie forge slim, §11 en §14; docs/beslissingen/2026-12-03-forge-slim-keuzes.md).
// Wat het inkorten op vulgraad (muscleBudget.ts#trimByBudget) nodig heeft: het richtdoel per spier uit je doel, en
// wat elke spier deze week al kreeg of nog krijgt. Alleen bij Slim; bij Vast geeft `slimBudgetFor` niets en blijft
// alles zoals het was.
//
// A3: slim kort alleen in binnen de grens die je zelf koos (Hoogstens per krachttraining of de korte versie), voor
// deze sessie. Het verandert nooit de planning over dagen heen; dat komt later en dan alleen via een voorstel.
// Puur: geen React, geen opslag.

import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { MuscleGroup } from '../models/exercise';
import { doneThisWeek, weekSoFarFor } from './budgetShadow';
import { BUDGET_ADVICE, TARGET_MUSCLES, referenceTargets, type Budget, type MuscleStand } from './muscleBudget';
import type { CapBudget } from './forgeTimeCap';
import { resolveStrengthSettings, type StrengthAim, type StrengthSettings } from './strengthSettings';

// Wat slim meekrijgt aan capSlots of exercisesForVariant. Zonder `whenStuck` geldt het advies 'tijd' (I6): eerst
// de minimumrand, en pas als de grens anders niet haalbaar is mag een hoofdspier eronder.
export type SlimBudget = CapBudget;

// Lopen en bergen, vaste getallen uit docs/onderzoek/Forge doel lopen en bergen 2026-12-03.md (doelen per spier):
// quadriceps, hamstrings, bil en kuit op kracht (8, kuit zakt niet mee), de zeven bovenlichaamspieren op onderhoud
// (4), tibialis 2. Overige spieren (onderrug, core, heupabductoren) geen eigen doel. De maxima uit het onderzoek
// (10 voor benen en kuit, 6 voor het bovenlichaam, 4 voor de scheen) zijn geen doel en staan hier niet in.
const RUN_HILLS: Partial<Record<MuscleGroup, number>> = {
  quadriceps: BUDGET_ADVICE.kracht, hamstrings: BUDGET_ADVICE.kracht, glutes: BUDGET_ADVICE.kracht, calves: BUDGET_ADVICE.kracht,
  chest: BUDGET_ADVICE.onderhoud, lats: BUDGET_ADVICE.onderhoud, upper_back: BUDGET_ADVICE.onderhoud, side_delts: BUDGET_ADVICE.onderhoud,
  rear_delts: BUDGET_ADVICE.onderhoud, biceps: BUDGET_ADVICE.onderhoud, triceps: BUDGET_ADVICE.onderhoud,
  tibialis: 2,
};

// Het richtdoel per spier bij je doel (D2 met de standen uit het besluit):
// - uiterlijk (het advies): elke doelspier op groei;
// - kracht: elke doelspier op kracht;
// - lopen en bergen: RUN_HILLS hierboven (het onderzoek van 2026-12-03). K1 (benen naar 6 bij drie of meer
//   beenzware duurdagen, muscleBudget.ts#legsForRunLoad) zit er nog niet in: de engine telt die dagen nog niet.
export function slimTargets(aim: StrengthAim): Budget {
  if (aim === 'uiterlijk') return referenceTargets();
  if (aim === 'lopen_bergen') return referenceTargets(RUN_HILLS);
  const stands: Partial<Record<MuscleGroup, MuscleStand>> = {};
  for (const m of TARGET_MUSCLES) stands[m] = 'kracht';
  return referenceTargets(stands);
}

// De rest van de week voor deze sessie. Met de planning erbij (A4, I1: gedaan plus gepland), anders alleen gedaan.
export interface SlimWeek {
  plannedSessionId?: string;
  planned?: readonly Pick<PlannedSession, 'id' | 'templateId' | 'scheduledDate' | 'status'>[];
  templates?: readonly Pick<SessionTemplate, 'id' | 'type' | 'exercises'>[];
  today?: string;
}

// Slim aan: het richtdoel en de weekstand. Vast (het advies): undefined, en dan verandert er niets.
export function slimBudgetFor(args: { model: StrengthSettings | undefined; logs: readonly SessionLog[]; date: string; week?: SlimWeek }): SlimBudget | undefined {
  const s = resolveStrengthSettings(args.model);
  if (s.forgeMode !== 'slim') return undefined;
  const w = args.week;
  const weekSoFar = w?.planned && w.templates && w.today
    ? weekSoFarFor({ planned: w.planned, templates: w.templates, model: args.model ?? {}, date: args.date, today: w.today, logs: args.logs, plannedSessionId: w.plannedSessionId })
    : doneThisWeek(args.logs, args.date, w?.plannedSessionId);
  return { targets: slimTargets(s.strengthAim), weekSoFar };
}

// Het sessieplafond (F2): nooit meer dan zoveel harde sets voor één spier in één training.
export const SESSION_CAP = BUDGET_ADVICE.sessionCap;
