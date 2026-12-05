// ASCEND: Forge slim, stap 3 en 4 (docs/visie forge slim, §11 en §14; docs/beslissingen/2026-12-03-forge-slim-keuzes.md).
// Wat het inkorten op vulgraad (muscleBudget.ts#trimByBudget) nodig heeft: het richtdoel per spier uit je doel, en
// wat elke spier deze week al kreeg of nog krijgt. Alleen bij Slim; bij Vast geeft `slimBudgetFor` niets en blijft
// alles zoals het was. Het doel per spier zelf (`aimTargets`) geldt ook bij Vast (Krachtblok-wizard 5.1): Week per
// spier toont het altijd.
//
// A3: slim kort alleen in binnen de grens die je zelf koos (Hoogstens per krachttraining of de korte versie), voor
// deze sessie. Het verandert nooit de planning over dagen heen; dat komt later en dan alleen via een voorstel.
// Puur: geen React, geen opslag.

import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { MuscleGroup } from '../models/exercise';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { slimTargets } from './aimBudget';
import { doneThisWeek, weekSoFarFor } from './budgetShadow';
import { focusBlock } from './focusAdvice';
import { focusPlan, ownTargets } from './focusPlan';
import { legHeavyEnduranceDays } from './legLoad';
import { BUDGET_ADVICE, type Budget } from './muscleBudget';
import type { CapBudget } from './forgeTimeCap';
import { resolveStrengthSettings, type StrengthSettings } from './strengthSettings';

// Wat slim meekrijgt aan capSlots of exercisesForVariant. Zonder `whenStuck` geldt het advies 'tijd' (I6): eerst
// de minimumrand, en pas als de grens anders niet haalbaar is mag een hoofdspier eronder.
export type SlimBudget = CapBudget;

// Het richtdoel en de maxima per doel staan in aimBudget.ts (ook focusPlan.ts leest ze); hier doorgegeven zodat wie
// ze uit forgeSlim haalt niets merkt.
export { slimMaxima, slimTargets, type SlimTargetOptions } from './aimBudget';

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
  // Aantal trainingen en minuten van dat blok (blockShape), voor een focus met niveaus (focusPlan.ts).
  block?: BlockShape;
}

// De vorm van een blok voor focusPlan: zoveel trainingen per week van zoveel minuten, en de fase van je doel.
export interface BlockShape {
  days: number;
  minutes: number;
  phaseId?: string;
}
// Zonder bekende vorm (uitleg waar het ontwerp open is): drie trainingen van een uur, het midden van de wizard.
export const BLOCK_SHAPE_FALLBACK: BlockShape = { days: 3, minutes: 60 };

// Uit de strategie: het aantal trainingen, en de gemiddelde volle duur van de trainingen die de planner gebruikt.
export function blockShape(strategy: Pick<StrengthProgramStrategy, 'sessionsPerWeek' | 'sessionTemplateIds'> | undefined, templates: readonly Pick<SessionTemplate, 'id' | 'durationVariants'>[]): BlockShape | undefined {
  if (!strategy || !Number.isFinite(strategy.sessionsPerWeek) || strategy.sessionsPerWeek <= 0) return undefined;
  const days = Math.round(strategy.sessionsPerWeek);
  const byId = new Map(templates.map((t) => [t.id, t]));
  const minutes = strategy.sessionTemplateIds.slice(0, days).map((id) => byId.get(id)?.durationVariants.full).filter((m): m is number => typeof m === 'number' && m > 0);
  return { days, minutes: minutes.length > 0 ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : BLOCK_SHAPE_FALLBACK.minutes };
}

// Wat SlimWeek van de actieve strategie meekrijgt: de id (focus) en de vorm van het blok.
export function slimStrategy(strategy: (Pick<StrengthProgramStrategy, 'id' | 'sessionsPerWeek' | 'sessionTemplateIds'>) | undefined, templates: readonly Pick<SessionTemplate, 'id' | 'durationVariants'>[]): Pick<SlimWeek, 'strategyId' | 'block'> {
  if (!strategy) return {};
  const block = blockShape(strategy, templates);
  return { strategyId: strategy.id, ...(block ? { block } : {}) };
}

// Het doel per spier uit je krachtdoel, bij Slim en bij Vast (E1.5). Een blok met niveaus (focus.levels, vanaf de dag
// van kiezen) rekent via focusPlan.ts, met je eigen doelen uit budgetChanges erover (E1.14). Een blok met alleen de
// oude focus.muscles rekent zoals voorheen via focusTargets (E1.15); `oldFocus: false` laat die weg, zoals Week per
// spier altijd deed.
export function aimTargets(args: { model: StrengthSettings | undefined; date: string; strategyId?: string; block?: BlockShape; legHeavyDays?: number; oldFocus?: boolean }): Budget {
  const s = resolveStrengthSettings(args.model);
  const legHeavyDays = args.legHeavyDays ?? 0;
  const focus = args.strategyId ? args.model?.forgePlan?.[args.strategyId]?.focus : undefined;
  if (focus?.levels && args.date >= focus.from) {
    const block = args.block ?? BLOCK_SHAPE_FALLBACK;
    return focusPlan({
      aim: s.strengthAim,
      days: block.days,
      minutes: block.minutes,
      levels: focus.levels,
      legHeavyDays,
      ...(block.phaseId ? { phaseId: block.phaseId } : {}),
      places: s.focusPlaces,
      setsPerSession: s.setsPerSession,
      spareLegs: s.spareLegs,
      fewerPlacesWhenRunning: s.fewerPlacesWhenRunning,
      own: ownTargets(args.model?.budgetChanges, focus.from),
    }).targets;
  }
  const old = args.oldFocus === false ? undefined : focusOn(args.model, args.strategyId, args.date);
  return slimTargets(s.strengthAim, { legHeavyDays, ...(old ? { focus: old } : {}) });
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
  const targets = aimTargets({ model: args.model, date: args.date, legHeavyDays, ...(w?.strategyId ? { strategyId: w.strategyId } : {}), ...(w?.block ? { block: w.block } : {}) });
  return { targets, weekSoFar, whenStuck: s.forgeWhenStuck };
}

// Het sessieplafond (F2): nooit meer dan zoveel harde sets voor één spier in één training.
export const SESSION_CAP = BUDGET_ADVICE.sessionCap;
