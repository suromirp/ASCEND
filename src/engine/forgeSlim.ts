// ASCEND: Forge slim, stap 3 en 4 (docs/visie forge slim, §11 en §14; docs/beslissingen/2026-12-03-forge-slim-keuzes.md).
// Wat het inkorten op vulgraad (muscleBudget.ts#trimByBudget) nodig heeft: het richtdoel per spier uit je doel, en
// wat elke spier deze week al kreeg of nog krijgt. Alleen bij Slim; bij Vast geeft `slimBudgetFor` niets en blijft
// alles zoals het was. Het doel per spier zelf (`aimTargets`) geldt ook bij Vast (Krachtblok-wizard 5.1): Week per
// spier toont het altijd.
//
// A3: slim kort alleen in binnen de grens die je zelf koos (Hoogstens per krachttraining of de korte versie), voor
// deze sessie. Het verandert nooit de planning over dagen heen; dat doet alleen een voorstel met Akkoord: samenvoegen
// (engine/mergeSessions.ts) en bijvullen (engine/forgeShortfall.ts, I-387).
// Puur: geen React, geen opslag.

import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { Program } from '../models/program';
import { resolveProgramWeek } from '../utils/dates';
import type { MuscleGroup } from '../models/exercise';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { doneThisWeek, weekSoFarFor } from './budgetShadow';
import { focusBlock } from './focusAdvice';
import { asBlockLayout, type BlockLayout } from './blockLayout';
import { focusDayKinds, focusPlanInput, groupLevelsFor, ownTargets } from './focusPlan';
import { muscleWeekTargets } from './muscleWeekTargets';
import { rampOn } from './strengthRamp';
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
  planned?: readonly (Pick<PlannedSession, 'id' | 'templateId' | 'scheduledDate' | 'status'> & Partial<Pick<PlannedSession, 'forgeAdd' | 'mergedInto'>>)[];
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
  // De opzet uit `splitType` (fase 2b): focusPlan rekent de ruimte per streek uit de dagsoorten. Alleen een bekende
  // opzet; anders rekent het blok als Automatisch.
  layout?: BlockLayout;
}
// Zonder bekende vorm (uitleg waar het ontwerp open is): drie trainingen van een uur, het midden van de wizard.
export const BLOCK_SHAPE_FALLBACK: BlockShape = { days: 3, minutes: 60 };

// De minuten per training die het blok zelf draagt (Krachtblok-wizard 6.3). Alleen een redelijk getal telt; een kapotte
// waarde uit een back-up wordt genegeerd, en dan geldt de duur van de trainingen.
const BLOCK_MINUTES = { min: 20, max: 180 } as const;
export function blockMinutes(strategy: Pick<StrengthProgramStrategy, 'minutesPerSession'> | undefined): number | undefined {
  const m = strategy?.minutesPerSession;
  return typeof m === 'number' && Number.isFinite(m) && m >= BLOCK_MINUTES.min && m <= BLOCK_MINUTES.max ? Math.round(m) : undefined;
}

// Waar en wanneer: het programma (de fase van je doel) op de dag waarvoor je rekent.
export interface BlockAt {
  program?: Program | null;
  date?: string;
}

type ShapeStrategy = Pick<StrengthProgramStrategy, 'sessionsPerWeek' | 'sessionTemplateIds' | 'minutesPerSession'> & Partial<Pick<StrengthProgramStrategy, 'splitType'>>;

// Uit de strategie: het aantal trainingen; de minuten die het blok draagt (minutesPerSession), anders de gemiddelde
// volle duur van de trainingen die de planner gebruikt; en met `at` de fase van je doel op die dag (focusPlan weigert
// Meer voor benen en bil in bergcapaciteit, expeditieklaar en de afbouw).
export function blockShape(strategy: ShapeStrategy | undefined, templates: readonly Pick<SessionTemplate, 'id' | 'durationVariants'>[], at: BlockAt = {}): BlockShape | undefined {
  if (!strategy || !Number.isFinite(strategy.sessionsPerWeek) || strategy.sessionsPerWeek <= 0) return undefined;
  const days = Math.round(strategy.sessionsPerWeek);
  const byId = new Map(templates.map((t) => [t.id, t]));
  const own = blockMinutes(strategy);
  const minutes = strategy.sessionTemplateIds.slice(0, days).map((id) => byId.get(id)?.durationVariants.full).filter((m): m is number => typeof m === 'number' && m > 0);
  const average = minutes.length > 0 ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : BLOCK_SHAPE_FALLBACK.minutes;
  const phaseId = at.program && at.date ? resolveProgramWeek(at.program, at.date)?.phase.id : undefined;
  const layout = asBlockLayout(strategy.splitType);
  return { days, minutes: own ?? average, ...(phaseId ? { phaseId } : {}), ...(layout ? { layout } : {}) };
}

// Wat SlimWeek van de actieve strategie meekrijgt: de id (focus) en de vorm van het blok, met de fase op de dag. De
// ene ingang voor Forge, Vandaag, de uitleg en Week per spier; `at` is verplicht zodat niemand de fase vergeet.
export function slimStrategy(strategy: (Pick<StrengthProgramStrategy, 'id'> & ShapeStrategy) | undefined, templates: readonly Pick<SessionTemplate, 'id' | 'durationVariants'>[], at: BlockAt): Pick<SlimWeek, 'strategyId' | 'block'> {
  if (!strategy) return {};
  const block = blockShape(strategy, templates, at);
  return { strategyId: strategy.id, ...(block ? { block } : {}) };
}

// K1: de beenzware duurdagen in de week van `date`, alleen met de planning erbij (anders weet de engine niet wat er nog
// komt, en dan 0).
function weekLegHeavyDays(week: SlimWeek | undefined, date: string, logs: readonly SessionLog[]): number {
  return week?.planned && week.templates && week.today
    ? legHeavyEnduranceDays({ date, today: week.today, planned: week.planned, logs, templates: week.templates })
    : 0;
}

// Het doel per spier voor een week: de ene bron voor Forge slim en Week per spier. Leest de strategie, de vorm van het
// blok (met fase) en de beenzware dagen uit dezelfde SlimWeek, zodat beide altijd hetzelfde getal geven. Tijdens de
// opbouw van een nieuw blok (I-385, strengthRamp.ts) is het doel per spier hoogstens de opbouw van die week.
export function weekAimTargets(args: { model: StrengthSettings | undefined; logs: readonly SessionLog[]; date: string; week?: SlimWeek; oldFocus?: boolean }): Budget {
  const w = args.week;
  const ramp = rampOn({ model: args.model, strategyId: w?.strategyId, logs: args.logs, date: args.date });
  return aimTargets({
    ...(ramp ? { ramp } : {}),
    model: args.model,
    date: args.date,
    legHeavyDays: weekLegHeavyDays(w, args.date, args.logs),
    ...(w?.strategyId ? { strategyId: w.strategyId } : {}),
    ...(w?.block ? { block: w.block } : {}),
    ...(args.oldFocus === false ? { oldFocus: false } : {}),
  });
}

// Het doel per spier uit je krachtdoel, bij Slim en bij Vast (E1.5). Een blok met niveaus (focus.levels, vanaf de dag
// van kiezen) rekent via focusPlan.ts, met je eigen doelen uit budgetChanges erover (E1.14). Een blok met alleen de
// oude focus.muscles rekent zoals voorheen via focusTargets (E1.15); `oldFocus: false` laat die weg, zoals Week per
// spier altijd deed.
export function aimTargets(args: { model: StrengthSettings | undefined; date: string; strategyId?: string; block?: BlockShape; legHeavyDays?: number; oldFocus?: boolean; ramp?: { targets: Budget; ratio: Budget } }): Budget {
  const ramp = args.ramp ? { ramp: args.ramp } : {};
  const s = resolveStrengthSettings(args.model);
  const legHeavyDays = args.legHeavyDays ?? 0;
  const focus = args.strategyId ? args.model?.forgePlan?.[args.strategyId]?.focus : undefined;
  const blockLevel = args.strategyId ? args.model?.forgePlan?.[args.strategyId]?.level : undefined;
  if (focus?.levels && args.date >= focus.from) {
    const block = args.block ?? BLOCK_SHAPE_FALLBACK;
    const input = focusPlanInput({
      aim: s.strengthAim,
      days: block.days,
      minutes: block.minutes,
      levels: focus.levels,
      legHeavyDays,
      phaseId: block.phaseId,
      places: s.focusPlaces,
      setsPerSession: s.setsPerSession,
      spareLegs: s.spareLegs,
      fewerPlacesWhenRunning: s.fewerPlacesWhenRunning,
      own: ownTargets(args.model?.budgetChanges, focus.from),
      // I-430 stap 3: alleen een blok dat bij Akkoord zijn niveau vastlegde, leest het.
      groupLevels: blockLevel ? groupLevelsFor(blockLevel) : undefined,
    });
    // De dagsoorten zoals weekFromRules ze kiest (fase 2b), met de beenzware dagen als R.
    const dayKinds = focusDayKinds({ ...input, ...(block.layout ? { layout: block.layout } : {}) });
    return muscleWeekTargets({ aim: s.strengthAim, legHeavyDays, plan: { ...input, dayKinds }, ...ramp }).targets;
  }
  const old = args.oldFocus === false ? undefined : focusOn(args.model, args.strategyId, args.date);
  return muscleWeekTargets({ aim: s.strengthAim, legHeavyDays, ...(old ? { focus: old } : {}), ...ramp }).targets;
}

// Slim aan: het richtdoel en de weekstand. Vast (het advies): undefined, en dan verandert er niets.
export function slimBudgetFor(args: { model: StrengthSettings | undefined; logs: readonly SessionLog[]; date: string; week?: SlimWeek }): SlimBudget | undefined {
  const s = resolveStrengthSettings(args.model);
  if (s.forgeMode !== 'slim') return undefined;
  const w = args.week;
  const weekSoFar = w?.planned && w.templates && w.today
    ? weekSoFarFor({ planned: w.planned, templates: w.templates, model: args.model ?? {}, date: args.date, today: w.today, logs: args.logs, plannedSessionId: w.plannedSessionId })
    : doneThisWeek(args.logs, args.date, w?.plannedSessionId);
  const targets = weekAimTargets({ model: args.model, logs: args.logs, date: args.date, ...(w ? { week: w } : {}) });
  return { targets, weekSoFar, whenStuck: s.forgeWhenStuck, order: s.forgeTrimOrder };
}

// Het sessieplafond (F2): nooit meer dan zoveel harde sets voor één spier in één training.
export const SESSION_CAP = BUDGET_ADVICE.sessionCap;
