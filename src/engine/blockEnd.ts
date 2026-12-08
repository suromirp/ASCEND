// ASCEND: het voorstel aan het blokeinde, stap 4 van I-309 en fase 5 van de Krachtblok-wizard (ontwerp 7.3). Eén
// voorstel "Nieuw blok" met dezelfde trainingen; de lichte week is een schakelaar binnen hetzelfde Akkoord, en een
// voorstel voor een hoger niveau gaat ook mee. Liever niet laat het blok vier weken doorlopen.
// Daarnaast het losse voorstel voor een lichte week als het maximum bereikt is en het blok nog loopt (7.2), en Rustig
// terug beginnen na een pauze (fase 6, hoofdstuk 8). Liep het blok af tijdens de pauze, dan staat de herstart als
// schakelaar "Begin rustig terug" in het blad aan het blokeinde: één blad, één Akkoord (R45).
//
// Dit vervangt `budgetTuning.ts` uit de inventaris: dat bestand bestond nooit, en het voorstel gaat over het blok,
// niet over het budget.
//
// Puur: geen React, geen opslag. Akkoord gaat via storage/krachtblokAccept.ts (alles of niets), Liever niet via
// storage/blockEndWrite.ts. Niets hier plant: de planner krijgt het nieuwe blok pas na Akkoord.

import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { StrengthMilestoneRow } from '../models/strengthMilestone';
import type { Program } from '../models/program';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { addDays, daysBetween } from '../utils/dates';
import { FOCUS_LABEL, FOCUS_ORDER, focusWeeks, groupOfFocus } from './focusAdvice';
import {
  LIGHT_PROMISE, lightDefaultOn, lightMeaningLine, lightOffered, lightRow, lightWeekDue, lightWeekStartFrom, withLightAsked, withLightWeek,
  type LightLevels,
} from './lightWeek';
import { restWeekState } from './restWeek';
import { RESTART_TOGGLE, restartAccepted, restartDeclined, restartDue, restartView, restartWeekActive, type RestartDue, type RestartView } from './restartAfterBreak';
import { dayMonth, strengthBlockView } from './strengthBlock';
import { doneLine } from './strengthMilestones';
import { activeStrengthStrategy } from './strengthProgram';
import { normalizeStrengthSettings, resolveStrengthSettings, type ForgePlanEntry, type StrengthSettings } from './strengthSettings';

// De lengtes die het nieuwe blok overneemt; een andere lengte wordt het advies.
const NEXT_WEEKS = [4, 6, 8];
const NEXT_WEEKS_ADVICE = 8;
// Liever niet: zoveel dagen loopt het blok door.
export const BLOCK_END_DECLINE_DAYS = 28;
// Wat Liever niet aan het blokeinde doet, onder de knoppen (Pathfinder fase 5, punt 2).
export const BLOCK_END_DECLINE_LINE = `Liever niet: je blok loopt ${BLOCK_END_DECLINE_DAYS / 7} weken door.`;

export const BLOCK_END_EYEBROW = 'Krachtblok';
export const BLOCK_END_TITLE = 'Je blok is klaar';
export const LIGHT_DUE_TITLE = 'Tijd voor een lichte week';
export const BLOCK_END_SAVE_FAILED = 'Opslaan lukte niet. Er is niets veranderd.';
export const BLOCK_END_SAVE_SLOW = 'Nog niet bevestigd. Kijk zo of het staat.';
export const BLOCK_END_SCREEN_BEHIND = 'Opgeslagen. Het scherm loopt nog achter: open Forge opnieuw.';
export const BLOCK_END_SAVE_CHECK = 'Opslaan lukte niet. Controleer straks of je blok klopt.';
export const BLOCK_END_SAVE_HALF = 'Opslaan lukte maar half. Open het Krachtblok opnieuw.';
export const BLOCK_END_LIGHT_TOGGLE = 'Begin met een lichte week';
export const BLOCK_END_RUN_REST = 'Je loopt die week al rustig.';
export const BLOCK_END_ROW_TITLE = 'Je blok is klaar';
export const LIGHT_DUE_ROW_TITLE = 'Tijd voor een lichte week';

export type BlockEndKind = 'blokeinde' | 'licht' | 'herstart';

export interface BlockEndView {
  kind: BlockEndKind;
  // Het blok dat afloopt (blokeinde) of loopt (licht).
  blockId: string;
  eyebrow: string;
  title: string;
  // De feitregel van het blok dat afloopt; bij het losse voorstel de belofte.
  factLine?: string;
  // Eén mijlpaal uit dit blok, de laatste.
  milestoneLine?: string;
  // "Nieuw blok: zelfde trainingen, 8 weken, tot 26 maart 2027." Alleen aan het blokeinde.
  nextLine?: string;
  weeks?: number;
  // "Je nadruk lag 8 weken op rug en armen." Alleen als het blok nadruk had.
  focusLine?: string;
  // De schakelaar (blokeinde) of de vraag (licht): wordt hij aangeboden, staat hij standaard aan.
  lightOffered: boolean;
  lightDefault: boolean;
  // "Week 1: de helft van je sets, zelfde gewicht. Houd bij elke set 2 herhalingen meer over."
  lightLine: string;
  // De maandag van de lichte week.
  lightWeekStart: string;
  // R40: valt de lichte week samen met een rustweek van je loopprogramma.
  runRestLine?: string;
  // De naam van de schakelaar aan het blokeinde: "Begin met een lichte week", of na een pauze "Begin rustig terug".
  lightToggle: string;
  // Rustig terug beginnen (fase 6): de pauze en de zinnen. Bij `herstart` het hele blad, aan het blokeinde de schakelaar.
  restart?: RestartDue;
  restartText?: RestartView;
}

// "rug", "rug en armen".
function listOf(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} en ${words[words.length - 1]}`;
}

// De nadruk van een blok als woord, ook als de focus al voorbij is: de groepen op Meer, de ene groep, of eigen spieren.
export function focusWords(entry: ForgePlanEntry | undefined): string | undefined {
  const f = entry?.focus;
  if (!f) return undefined;
  const more = f.levels ? FOCUS_ORDER.filter((g) => f.levels?.[g] === 'meer') : [];
  if (more.length > 0) return listOf(more.map((g) => FOCUS_LABEL[g].toLowerCase()));
  if (f.muscles.length === 0) return undefined;
  const group = groupOfFocus(f.muscles);
  return group ? FOCUS_LABEL[group].toLowerCase() : 'eigen spieren';
}

// De lengte van het nieuwe blok: die van het oude als het 4, 6 of 8 weken was, anders 8.
export function nextBlockWeeks(old: StrengthProgramStrategy): number {
  const w = old.plannedBlockWeeks;
  return typeof w === 'number' && NEXT_WEEKS.includes(Math.round(w)) ? Math.round(w) : NEXT_WEEKS_ADVICE;
}

// De trainingen die het oude blok echt gebruikte en die er nog zijn.
function keptTemplateIds(old: StrengthProgramStrategy, templates: readonly Pick<SessionTemplate, 'id'>[]): string[] {
  const have = new Set(templates.map((t) => t.id));
  return (old.sessionTemplateIds ?? []).filter((id) => have.has(id));
}

export interface BlockEndInput {
  strategies: readonly StrengthProgramStrategy[];
  templates: readonly (Pick<SessionTemplate, 'id' | 'name'> & Partial<SessionTemplate>)[];
  // De ruwe instelling `settings.strengthModel`.
  model: unknown;
  logs: readonly SessionLog[];
  levels: LightLevels;
  milestones: readonly StrengthMilestoneRow[];
  today: string;
  // R42: de wizard heeft een concept voor dit blok; dan wacht het voorstel.
  conceptOpen: boolean;
  // R40: het loopprogramma, als dat er is.
  program?: Program;
  // Fase 6: de geplande sessies (voor de eerstvolgende krachttraining) en de oefeningen die Forge die dag geeft, voor
  // het voorbeeld (E6.7). Zonder `planned` komt er geen herstart.
  planned?: readonly PlannedSession[];
  slotsFor?: (templateId: string, date: string) => readonly ExercisePrescription[];
  age?: number;
}

function runRest(program: Program | undefined, weekStart: string, logs: readonly SessionLog[], today: string): string | undefined {
  if (!program) return undefined;
  try {
    return restWeekState(program, weekStart, [...logs], today).isRestWeek ? BLOCK_END_RUN_REST : undefined;
  } catch {
    return undefined;
  }
}

// Het voorstel van nu, of undefined. Aan het blokeinde gaat het blokeinde voor; het losse voorstel komt alleen als het
// blok nog loopt.
export function blockEndView(input: BlockEndInput): BlockEndView | undefined {
  const { strategies, templates, model, logs, levels, milestones, today, conceptOpen, program } = input;
  if (conceptOpen) return undefined;
  const strategy = activeStrengthStrategy([...strategies]);
  if (!strategy) return undefined;
  const settings = resolveStrengthSettings(normalizeStrengthSettings(model));
  const view = strengthBlockView({ strategies, templates, strengthModel: model, today });
  const lightWeekStart = lightWeekStartFrom(today);
  const lightLine = lightMeaningLine(settings.lightWeekSets);
  const pause = input.planned ? restartDue({ model, logs, planned: input.planned, templates, strategies, today, ...(input.age !== undefined ? { age: input.age } : {}) }) : undefined;
  const text = pause ? restartView(pause, { today, slots: input.slotsFor?.(pause.next.templateId, pause.next.scheduledDate) ?? [] }) : undefined;
  const restartPart = pause && text ? { restart: pause, restartText: text } : {};

  if (view.overSince) {
    const kept = keptTemplateIds(strategy, templates);
    if (kept.length === 0) return undefined;
    const weeks = nextBlockWeeks(strategy);
    const end = addDays(today, weeks * 7);
    const entry = normalizeStrengthSettings(model)?.forgePlan?.[strategy.id];
    const words = focusWords(entry);
    // Hoe lang de nadruk in dit blok lag: hoogstens de looptijd van een focus, en nooit langer dan tot het blokeinde.
    const focusSpan = entry?.focus && view.endDate ? Math.max(1, Math.min(focusWeeks(undefined), Math.round(daysBetween(entry.focus.from, addDays(view.endDate, 1)) / 7))) : focusWeeks(undefined);
    const inBlock = milestones
      .filter((m) => m.clearedDate >= strategy.startDate && (!view.endDate || m.clearedDate <= view.endDate))
      .sort((a, b) => a.clearedDate.localeCompare(b.clearedDate));
    const last = inBlock.at(-1);
    // Na een pauze wordt de schakelaar de herstart, ook bij een blok van 4 weken: die volgt de pauze, niet het blok.
    // Loopt er nog een herstartweek, dan geen lichte week erbovenop (Warden fase 6, punt 7).
    const offered = !!pause || (!restartWeekActive(model, today) && lightOffered(strategy.plannedBlockWeeks ?? view.weeks, settings.lightWeek));
    return {
      kind: 'blokeinde',
      blockId: strategy.id,
      eyebrow: BLOCK_END_EYEBROW,
      title: BLOCK_END_TITLE,
      ...(view.factLine ? { factLine: `${view.factLine.charAt(0).toUpperCase()}${view.factLine.slice(1)}.` } : {}),
      ...(last ? { milestoneLine: doneLine(last) } : {}),
      nextLine: `Nieuw blok: zelfde trainingen, ${weeks} weken, tot ${dayMonth(end, today)}.`,
      weeks,
      ...(words ? { focusLine: `Je nadruk lag ${focusSpan} weken op ${words}.` } : {}),
      lightOffered: offered,
      lightDefault: !!pause || (offered && lightDefaultOn(levels, settings.lightWeek)),
      lightLine: text ? text.planLine : lightLine,
      lightWeekStart: pause ? pause.weekStart : lightWeekStart,
      lightToggle: pause ? RESTART_TOGGLE : BLOCK_END_LIGHT_TOGGLE,
      ...(offered && !pause ? withRunRest(runRest(program, lightWeekStart, logs, today)) : {}),
      ...restartPart,
    };
  }

  // Rustig terug beginnen gaat voor het losse voorstel voor een lichte week: de herstart telt als lichte week (E6.9).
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

  // Loopt het blok af voor de lichte week om is, dan wacht het op het blokeinde: daar staat dezelfde schakelaar.
  if (view.endDate && addDays(lightWeekStart, 6) >= view.endDate) return undefined;
  const due = lightWeekDue({ model, strategies, running: strategy, over: false, levels, today });
  if (!due) return undefined;
  return {
    kind: 'licht',
    blockId: strategy.id,
    eyebrow: BLOCK_END_EYEBROW,
    title: LIGHT_DUE_TITLE,
    factLine: LIGHT_PROMISE,
    lightOffered: true,
    lightDefault: true,
    lightLine: lightMeaningLine(settings.lightWeekSets, `De week van ${dayMonth(lightWeekStart, today)}`),
    lightWeekStart,
    lightToggle: BLOCK_END_LIGHT_TOGGLE,
    ...withRunRest(runRest(program, lightWeekStart, logs, today)),
  };
}

const withRunRest = (line: string | undefined) => (line ? { runRestLine: line } : {});

// --- Akkoord aan het blokeinde ---------------------------------------------------------------------------------------

// Het nieuwe blok: dezelfde trainingen, hetzelfde aantal per week, dezelfde opzet en minuten, vanaf vandaag.
export function blockEndNext(args: {
  old: StrengthProgramStrategy;
  templates: readonly Pick<SessionTemplate, 'id'>[];
  id: string;
  today: string;
  now: string;
}): StrengthProgramStrategy {
  const { old, templates, id, today, now } = args;
  const weeks = nextBlockWeeks(old);
  const ids = keptTemplateIds(old, templates);
  const perWeek = Number.isFinite(old.sessionsPerWeek) && old.sessionsPerWeek > 0 ? Math.round(old.sessionsPerWeek) : ids.length;
  return {
    id,
    source: old.source,
    startDate: today,
    plannedBlockWeeks: weeks,
    plannedEndDate: addDays(today, weeks * 7),
    sessionsPerWeek: Math.min(perWeek, ids.length),
    splitType: old.splitType,
    sessionTemplateIds: ids,
    ...(old.minutesPerSession !== undefined ? { minutesPerSession: old.minutesPerSession } : {}),
    ...(old.generated !== undefined ? { generated: old.generated } : {}),
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}

// De instellingen na Akkoord: de nadruk van het oude blok gaat mee naar het nieuwe (vanaf vandaag, zodat hij even lang
// telt; E5.10), met de lichte week als de schakelaar aan staat. Het oude blok en alles erin blijft staan.
// Met `restart` (na een pauze, R45) is de schakelaar de herstart: dan komen de weken van Rustig terug in het nieuwe blok.
// Staat de schakelaar uit, dan is dat ook een antwoord op de pauze: `restartAsked` in het oude blok, net als Liever niet.
export function blockEndModel(args: {
  model: StrengthSettings | undefined;
  oldId: string;
  newId: string;
  light: boolean;
  today: string;
  now: string;
  restart?: Pick<RestartDue, 'weekStart' | 'weeks' | 'blockId' | 'lastDate'>;
}): StrengthSettings {
  const { model, oldId, newId, light, today, now, restart } = args;
  const clean = normalizeStrengthSettings(model) ?? {};
  const base: StrengthSettings = { ...(model ?? {}) };
  const focus = clean.forgePlan?.[oldId]?.focus;
  let next: StrengthSettings = focus
    ? { ...base, forgePlan: { ...(base.forgePlan ?? {}), [newId]: { ...(base.forgePlan?.[newId] ?? {}), focus: { ...focus, muscles: [...focus.muscles], from: today } } } }
    : base;
  if (light && restart) return restartAccepted(next, restart, now, newId);
  if (restart) return restartDeclined(next, restart);
  if (light) {
    const row = lightRow({ weekStart: lightWeekStartFrom(today), setsFactor: resolveStrengthSettings(clean).lightWeekSets, from: 'blokeinde', at: now });
    if (row) next = withLightWeek(next, newId, row);
  }
  return next;
}

// --- Liever niet ---------------------------------------------------------------------------------------------------

// Aan het blokeinde: het blok loopt vier weken door, vanaf zijn einddag (of vanaf gisteren als het al langer voorbij
// is), zodat de feitregel en de weekteller kloppen. Alleen de strategie; de planning blijft gelijk (E5.2).
export function blockEndDeclined(strategy: StrengthProgramStrategy, today: string, now: string): StrengthProgramStrategy {
  const view = strengthBlockView({ strategies: [strategy], templates: [], strengthModel: undefined, today });
  const yesterday = addDays(today, -1);
  const end = view.endDate && view.endDate > yesterday ? view.endDate : yesterday;
  const plannedEndDate = addDays(end, BLOCK_END_DECLINE_DAYS);
  const plannedBlockWeeks = Math.max(1, Math.round(daysBetween(strategy.startDate, plannedEndDate) / 7));
  return { ...strategy, plannedEndDate, plannedBlockWeeks, updatedAt: now };
}

// Liever niet op de lichte week (los of aan het blokeinde met Liever niet): de dag, zodat het losse voorstel vier
// weken wegblijft.
export const lightDeclined = (model: StrengthSettings | undefined, blockId: string, today: string): StrengthSettings => withLightAsked(model, blockId, today);

// Akkoord op het losse voorstel: één rij in het lopende blok.
export function lightAccepted(model: StrengthSettings | undefined, blockId: string, today: string, now: string): StrengthSettings {
  const row = lightRow({ weekStart: lightWeekStartFrom(today), setsFactor: resolveStrengthSettings(normalizeStrengthSettings(model)).lightWeekSets, from: 'blokeinde', at: now });
  return row ? withLightWeek(model, blockId, row) : { ...(model ?? {}) };
}

// Hoort het niveauvoorstel bij dit blad (dan geen losse rij)? Alleen aan het blokeinde.
export const blockEndCarriesLevel = (view: BlockEndView | undefined): boolean => view?.kind === 'blokeinde';
