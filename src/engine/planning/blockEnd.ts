// The proposal at the end of a strength block: a new block with the same trainings, with the light week and the
// return after a pause as switches within one "Akkoord". Also the separate offers for a light week and a restart
// while the block still runs. Nothing here plans: the planner gets the new block only after "Akkoord".

import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { LeavePeriod } from '../../models/leave';
import type { Program } from '../../models/program';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, daysBetween } from '../../utils/dates';
import {
  LIGHT_PROMISE, lightDefaultOn, lightMeaningLine, lightOffered, lightRow, lightWeekDue, lightWeekStartFrom, lightWithPlanDue, openRestWeek, withLightAsked, withLightWeek,
  type LightLevels,
} from '../forge/program/lightWeek';
import { lightWeekText } from '../../text/lightWeek';
import { RESTART_TOGGLE, restartAccepted, restartDeclined, restartDue, restartView, restartWeekActive, type RestartDue, type RestartView } from '../forge/program/restartAfterBreak';
import { dayMonth, strengthBlockView } from '../forge/program/strengthBlock';
import { activeStrengthStrategy, newBlockStart } from '../forge/program/strengthProgram';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../forge/program/strengthSettings/strengthSettings';
import { draftStrengthModel, type StrengthBlockDraft } from '../forge/program/strengthBlockDraft';
import { levelsByPart } from '../forge/program/strengthLevel';
import type { RampEntry } from '../forge/program/strengthSettings/forgePlan';
import type { StrengthSettings } from '../forge/program/strengthSettings/strengthSettingsShape';

// The lengths in weeks that the new block takes over from the old one; any other length becomes the advice.
const NEXT_WEEKS = [4, 6, 8];
const NEXT_WEEKS_ADVICE = 8;
// How long the block runs on after "Liever niet".
const BLOCK_END_DECLINE_DAYS = 28;
export const BLOCK_END_DECLINE_WEEKS = BLOCK_END_DECLINE_DAYS / 7;

const BLOCK_END_EYEBROW = 'Krachtblok';
const BLOCK_END_TITLE = 'Je blok is klaar';
const LIGHT_DUE_TITLE = 'Tijd voor een lichte week';
export const BLOCK_END_SAVE_FAILED = 'Opslaan lukte niet. Er is niets veranderd.';
export const BLOCK_END_SAVE_SLOW = 'Nog niet bevestigd. Kijk zo of het staat.';
export const BLOCK_END_SCREEN_BEHIND = 'Opgeslagen. Het scherm loopt nog achter: open Forge opnieuw.';
export const BLOCK_END_SAVE_CHECK = 'Opslaan lukte niet. Controleer straks of je blok klopt.';
export const BLOCK_END_SAVE_HALF = 'Opslaan lukte maar half. Open het Krachtblok opnieuw.';
const BLOCK_END_LIGHT_TOGGLE = 'Begin met een lichte week';
export const BLOCK_END_RUN_REST = 'Je loopt die week al rustig.';
export const BLOCK_END_ROW_TITLE = 'Je blok is klaar';
export const LIGHT_DUE_ROW_TITLE = 'Tijd voor een lichte week';

type BlockEndKind = 'blokeinde' | 'licht' | 'herstart';

export interface BlockEndView {
  kind: BlockEndKind;
  // The block that ends, or for a light week or a restart the block that runs.
  blockId: string;
  eyebrow: string;
  title: string;
  // For the light week the promise, for a restart the pause.
  factLine?: string;
  // Only at the end of a block.
  weeks?: number;
  // At the end of a block these describe the switch: whether it is there, and whether it starts switched on.
  lightOffered: boolean;
  lightDefault: boolean;
  lightLine: string;
  // A Monday.
  lightWeekStart: string;
  // Only for `licht` in a rest week of your plan: Akkoord then holds for every rest week of the plan.
  withPlanLine?: string;
  // Only when the light week falls in a rest week of your running program.
  runRestLine?: string;
  lightToggle: string;
  // The return after a pause. For `herstart` this is the whole sheet, at the end of a block only the switch.
  restart?: RestartDue;
  restartText?: RestartView;
}

export function nextBlockWeeks(old: StrengthProgramStrategy): number {
  const w = old.plannedBlockWeeks;
  return typeof w === 'number' && NEXT_WEEKS.includes(Math.round(w)) ? Math.round(w) : NEXT_WEEKS_ADVICE;
}

// The trainings the old block really used and that still exist.
function keptTemplateIds(old: StrengthProgramStrategy, templates: readonly Pick<SessionTemplate, 'id'>[]): string[] {
  const have = new Set(templates.map((t) => t.id));
  return (old.sessionTemplateIds ?? []).filter((id) => have.has(id));
}

export interface BlockEndInput {
  strategies: readonly StrengthProgramStrategy[];
  templates: readonly (Pick<SessionTemplate, 'id' | 'name'> & Partial<SessionTemplate>)[];
  // The raw setting, not yet normalised.
  model: unknown;
  logs: readonly SessionLog[];
  levels: LightLevels;
  today: string;
  // The wizard holds a draft for this block: then only the end of a block still asks, because it also tells the review.
  conceptOpen: boolean;
  // To see whether the light week falls in a rest week of your running program.
  program?: Program;
  leave?: readonly LeavePeriod[];
  // `planned` finds the next strength training and `slotsFor` its exercises, for the example. Without `planned` a
  // restart is never offered.
  planned?: readonly PlannedSession[];
  slotsFor?: (templateId: string, date: string) => readonly ExercisePrescription[];
  age?: number;
}

// A growing week of a beginner's build-up is no rest week, and neither is one you train through.
function runRest(program: Program | undefined, weekStart: string): string | undefined {
  if (!program) return undefined;
  try {
    return openRestWeek(program, weekStart) ? BLOCK_END_RUN_REST : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The proposal of today, if there is one. The end of a block goes first; the separate offers only come while the
 * block still runs.
 */
export function blockEndView(input: BlockEndInput): BlockEndView | undefined {
  const { strategies, templates, model, logs, levels, today, conceptOpen, program } = input;
  const strategy = activeStrengthStrategy([...strategies]);
  if (!strategy) return undefined;
  const settings = resolveStrengthSettings(normalizeStrengthSettings(model));
  const view = strengthBlockView({ strategies, templates, strengthModel: model, today });
  const lightWeekStart = lightWeekStartFrom(today);
  const lightLine = lightMeaningLine(settings.lightWeekSets, `De week van ${dayMonth(lightWeekStart, today)}`);
  const pause = input.planned ? restartDue({ model, logs, planned: input.planned, templates, strategies, today, ...(input.age !== undefined ? { age: input.age } : {}) }) : undefined;
  const text = pause ? restartView(pause, { today, slots: input.slotsFor?.(pause.next.templateId, pause.next.scheduledDate) ?? [] }) : undefined;
  const restartPart = pause && text ? { restart: pause, restartText: text } : {};

  if (view.overSince) {
    const kept = keptTemplateIds(strategy, templates);
    if (kept.length === 0) return undefined;
    const weeks = nextBlockWeeks(strategy);
    // After a pause the switch is the restart, also for a short block that gets no light week: it follows the pause
    // and not the block. While a restart week still runs, no light week comes on top of it.
    const offered = !!pause || (!restartWeekActive(model, today) && lightOffered(strategy.plannedBlockWeeks ?? view.weeks, settings.lightWeek));
    return {
      kind: 'blokeinde',
      blockId: strategy.id,
      eyebrow: BLOCK_END_EYEBROW,
      title: BLOCK_END_TITLE,
      weeks,
      lightOffered: offered,
      lightDefault: !!pause || (offered && lightDefaultOn(levels, settings.lightWeek)),
      lightLine: text ? text.planLine : lightLine,
      lightWeekStart: pause ? pause.weekStart : lightWeekStart,
      lightToggle: pause ? RESTART_TOGGLE : BLOCK_END_LIGHT_TOGGLE,
      ...(offered && !pause ? withRunRest(runRest(program, lightWeekStart)) : {}),
      ...restartPart,
    };
  }

  if (conceptOpen) return undefined;
  // A restart goes before the separate light week, because it counts as one.
  if (pause && text) {
    return {
      kind: 'herstart',
      blockId: pause.blockId,
      eyebrow: text.eyebrow,
      title: text.title,
      factLine: text.fact,
      lightOffered: false,
      lightDefault: false,
      lightLine: text.planLine,
      lightWeekStart: pause.weekStart,
      lightToggle: RESTART_TOGGLE,
      ...restartPart,
    };
  }

  // When the block ends before the light week is over, the offer waits for the end of the block, which has the same
  // switch.
  if (view.endDate && addDays(lightWeekStart, 6) >= view.endDate) return undefined;
  const leave = input.leave;
  // One question, also when the maximum has passed: the coming rest week of the plan is a light week either way.
  if (lightWithPlanDue({ model, levels, today, program, ...(leave ? { leave } : {}) })) {
    return {
      kind: 'licht',
      blockId: strategy.id,
      eyebrow: BLOCK_END_EYEBROW,
      title: lightWeekText.plan.title,
      factLine: lightWeekText.plan.fact(dayMonth(lightWeekStart, today)),
      lightOffered: true,
      lightDefault: true,
      lightLine: lightMeaningLine(settings.lightWeekSets, lightWeekText.plan.thatWeek),
      lightWeekStart,
      lightToggle: BLOCK_END_LIGHT_TOGGLE,
      withPlanLine: lightWeekText.plan.every,
    };
  }
  const due = lightWeekDue({ model, strategies, running: strategy, over: false, levels, today, program, ...(leave ? { leave } : {}) });
  if (!due) return undefined;
  return {
    kind: 'licht',
    blockId: strategy.id,
    eyebrow: BLOCK_END_EYEBROW,
    title: LIGHT_DUE_TITLE,
    factLine: LIGHT_PROMISE,
    lightOffered: true,
    lightDefault: true,
    lightLine,
    lightWeekStart,
    lightToggle: BLOCK_END_LIGHT_TOGGLE,
    ...withRunRest(runRest(program, lightWeekStart)),
  };
}

/** A block that is over and still waits for your answer, for the ways to the story outside Forge. */
export function blockEnded(args: Pick<BlockEndInput, 'strategies' | 'templates' | 'model' | 'today'>): boolean {
  const { strategies, templates, model, today } = args;
  const strategy = activeStrengthStrategy([...strategies]);
  return !!strategy && !!strengthBlockView({ strategies, templates, strengthModel: model, today }).overSince && keptTemplateIds(strategy, templates).length > 0;
}

const withRunRest = (line: string | undefined) => (line ? { runRestLine: line } : {});

/** The light week of a new block: its first week, or the next when it starts late in the week. */
export function blockEndLight(args: { start: string; model: unknown; program?: Program | null; today: string }): Pick<BlockEndView, 'lightWeekStart' | 'lightLine' | 'runRestLine'> {
  const { start, model, program, today } = args;
  const lightWeekStart = lightWeekStartFrom(start);
  const { lightWeekSets } = resolveStrengthSettings(normalizeStrengthSettings(model));
  return { lightWeekStart, lightLine: lightMeaningLine(lightWeekSets, lightWeekText.own.weekOf(dayMonth(lightWeekStart, today))), ...withRunRest(runRest(program ?? undefined, lightWeekStart)) };
}

/** The same trainings on the same days, the same number per week, the same split and minutes. */
export function blockEndNext(args: {
  old: StrengthProgramStrategy;
  templates: readonly Pick<SessionTemplate, 'id'>[];
  id: string;
  today: string;
  now: string;
  /** Without the planning the block counts from today. */
  planned?: readonly PlannedSession[];
}): StrengthProgramStrategy {
  const { old, templates, id, today, now } = args;
  const weeks = nextBlockWeeks(old);
  const ids = keptTemplateIds(old, templates);
  const start = args.planned ? newBlockStart({ templateIds: ids, planned: args.planned, today }) : today;
  const perWeek = Number.isFinite(old.sessionsPerWeek) && old.sessionsPerWeek > 0 ? Math.round(old.sessionsPerWeek) : ids.length;
  return {
    id,
    source: old.source,
    startDate: start,
    plannedBlockWeeks: weeks,
    plannedEndDate: addDays(start, weeks * 7),
    sessionsPerWeek: Math.min(perWeek, ids.length),
    splitType: old.splitType,
    sessionTemplateIds: ids,
    ...(old.preferredWeekdays?.length === (old.sessionTemplateIds ?? []).length ? { preferredWeekdays: old.preferredWeekdays.filter((_, i) => ids.includes(old.sessionTemplateIds[i])) } : {}),
    ...(old.minutesPerSession !== undefined ? { minutesPerSession: old.minutesPerSession } : {}),
    ...(old.generated !== undefined ? { generated: old.generated } : {}),
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}

/** The day of the first training of a block that is still to come, as the planning has it. */
export function firstTrainingOn(block: Pick<StrengthProgramStrategy, 'sessionTemplateIds' | 'sessionsPerWeek' | 'startDate'>, planned: readonly PlannedSession[], logs: readonly SessionLog[]): string | undefined {
  const ids = new Set(block.sessionTemplateIds.slice(0, block.sessionsPerWeek));
  const done = new Set(logs.map((l) => l.plannedSessionId));
  return planned.filter((s) => ids.has(s.templateId) && s.status !== 'skipped' && !done.has(s.id) && s.scheduledDate >= block.startDate).map((s) => s.scheduledDate).sort()[0];
}

function withHeavyRunDays(model: StrengthSettings, id: string, heavyRunDays: number | undefined): StrengthSettings {
  const entry = model.forgePlan?.[id];
  return entry?.focus && heavyRunDays !== undefined ? { ...model, forgePlan: { ...model.forgePlan, [id]: { ...entry, focus: { ...entry.focus, heavyRunDays } } } } : model;
}

/**
 * The settings after "Akkoord". The focus of the old block goes along and counts from today, so that it lasts as
 * long again. The old block and all in it stays. With `restart` the switch is about the return after a pause;
 * switched off it is still an answer, so it is stored as declined, or the question would come back. With `chosen` you
 * picked another emphasis, and that takes the place of the old one.
 */
export function blockEndModel(args: {
  model: StrengthSettings | undefined;
  oldId: string;
  newId: string;
  light: boolean;
  /** The switch was there and you turned it off, so the separate offer does not ask it again at once. */
  lightRefused?: boolean;
  /** The first day of the new block; its light week follows from it. */
  start: string;
  today: string;
  now: string;
  restart?: Pick<RestartDue, 'weekStart' | 'weeks' | 'blockId' | 'lastDate'>;
  chosen?: { draft: StrengthBlockDraft; ramp?: RampEntry; heavyRunDays?: number };
}): StrengthSettings {
  const { model, oldId, newId, light, lightRefused, start, today, now, restart, chosen } = args;
  const clean = normalizeStrengthSettings(model) ?? {};
  const base: StrengthSettings = { ...(model ?? {}) };
  const focus = clean.forgePlan?.[oldId]?.focus;
  // With another emphasis on the same trainings the week stays the one they were made with.
  const heavy = chosen?.draft.layout === 'keep' ? focus?.heavyRunDays : chosen?.heavyRunDays;
  let next: StrengthSettings = chosen
    ? withHeavyRunDays(draftStrengthModel(base, chosen.draft, newId, today, chosen.ramp ?? null, undefined, now), newId, heavy)
    : focus
    ? { ...base, forgePlan: { ...(base.forgePlan ?? {}), [newId]: { ...(base.forgePlan?.[newId] ?? {}), focus: { ...focus, muscles: [...focus.muscles], from: today } } } }
    : base;
  if (lightRefused) next = withLightAsked(next, newId, today);
  if (light && restart) return restartAccepted(next, restart, now, newId);
  if (restart) return restartDeclined(next, restart);
  if (light) {
    const row = lightRow({ weekStart: lightWeekStartFrom(start), setsFactor: resolveStrengthSettings(clean).lightWeekSets, from: 'blokeinde', at: now });
    if (row) next = withLightWeek(next, newId, row);
  }
  return next;
}

/**
 * The new block counts with the level you have now, also when that is unknown and so careful; without it the block would
 * count as advanced.
 */
export function withBlockLevel(args: { model: StrengthSettings; newId: string; logs: readonly SessionLog[]; today: string }): StrengthSettings {
  const { model, newId, logs, today } = args;
  return { ...model, forgePlan: { ...(model.forgePlan ?? {}), [newId]: { ...(model.forgePlan?.[newId] ?? {}), level: levelsByPart(model, logs, today) } } };
}

/**
 * The block runs on from its end date, or from yesterday when that is longer ago, so that the facts and the week
 * count stay right. Only the strategy changes, not the planning.
 */
export function blockEndDeclined(strategy: StrengthProgramStrategy, today: string, now: string): StrengthProgramStrategy {
  const view = strengthBlockView({ strategies: [strategy], templates: [], strengthModel: undefined, today });
  const yesterday = addDays(today, -1);
  const end = view.endDate && view.endDate > yesterday ? view.endDate : yesterday;
  const plannedEndDate = addDays(end, BLOCK_END_DECLINE_DAYS);
  const plannedBlockWeeks = Math.max(1, Math.round(daysBetween(strategy.startDate, plannedEndDate) / 7));
  return { ...strategy, plannedEndDate, plannedBlockWeeks, updatedAt: now };
}

/** Stores the day of the answer, so that the separate offer stays away for a while. */
export const lightDeclined = (model: StrengthSettings | undefined, blockId: string, today: string): StrengthSettings => withLightAsked(model, blockId, today);

export function lightAccepted(model: StrengthSettings | undefined, blockId: string, today: string, now: string): StrengthSettings {
  const row = lightRow({ weekStart: lightWeekStartFrom(today), setsFactor: resolveStrengthSettings(normalizeStrengthSettings(model)).lightWeekSets, from: 'blokeinde', at: now });
  return row ? withLightWeek(model, blockId, row) : { ...(model ?? {}) };
}

