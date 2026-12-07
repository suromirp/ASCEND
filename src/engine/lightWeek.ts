// ASCEND: de lichte week (Krachtblok-wizard fase 5, ontwerp 7.1 tot 7.4). Eén week met ongeveer de helft van de sets,
// hetzelfde gewicht en bij elke set twee herhalingen meer over. Het is een markering op een week
// (`forgePlan[blok].lightWeeks`), geen andere training: de planner plaatst dezelfde trainingen op dezelfde dagen en
// alleen Forge leest de markering als hij de training van die dag opbouwt (forgeWorkout.ts#planExercise). Logs worden
// nooit aangepast.
//
// Hier: wanneer (aan het blokeinde, of los na het maximum), hoeveel, en wat een week licht maakt. Puur: geen React,
// geen opslag. Het woord op het scherm is altijd "lichte week".

import type { ExercisePrescription } from '../models/training';
import type { SessionLog } from '../models/training';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { StrengthLevel } from '../data/goalGrowth';
import type { WorkoutRow } from './forgeWorkout';
import type { EasedRange } from './dayRules';
import { addDays, daysBetween, isoWeekday, mondayOfWeek } from '../utils/dates';
import { levelsByPart, resolveLevelMode } from './strengthLevel';
import {
  LIGHT_WEEK_MAX_ADVICE, LIGHT_WEEK_SETS_ADVICE, intactLightWeek, isoMoment, normalizeStrengthSettings, resolveStrengthSettings,
  type ForgePlanEntry, type LightWeekRow, type LightWeekSource, type StrengthSettings,
} from './strengthSettings';

// Twee herhalingen meer over bij elke set (7.1).
export const LIGHT_RIR_EXTRA = 2;
// Pas vanaf een blok van zoveel weken biedt het blokeinde de lichte week aan (bij 4 weken niet, E5.1).
export const LIGHT_MIN_BLOCK_WEEKS = 6;
// Na Liever niet komt het losse voorstel pas zoveel dagen later terug.
export const LIGHT_ASK_PAUSE_DAYS = 28;

export const LIGHT_WORD = 'lichte week';
// Bovenaan de training, in ijsblauw (7.4).
export const LIGHT_WORKOUT_LINE = 'Lichte week. Zelfde gewicht, minder sets, houd 2 herhalingen meer over.';
// Week per spier in een lichte week (E5.5).
export const LIGHT_MUSCLE_LINE = 'Lichte week. De doelen zijn deze week lager.';
// De belofte, zonder iets over groei (7.1).
export const LIGHT_PROMISE = 'Een week met minder sets om te herstellen.';

const SHARE_WORD: Record<string, string> = { '0.33': 'een derde', '0.5': 'de helft', '0.67': 'twee derde', '0.75': 'driekwart' };
// "de helft", "een derde", "twee derde" of "driekwart"; een andere factor als percentage.
export const shareWord = (factor: number): string => SHARE_WORD[String(factor)] ?? `${Math.round(factor * 100)} procent`;

// "Week 1: de helft van je sets, zelfde gewicht. Houd bij elke set 2 herhalingen meer over." `lead` is "Week 1" of
// "De week van 14 december".
export const lightMeaningLine = (factor: number, lead = 'Week 1'): string =>
  `${lead}: ${shareWord(factor)} van je sets, zelfde gewicht. Houd bij elke set ${LIGHT_RIR_EXTRA} herhalingen meer over.`;

// --- hoeveel -------------------------------------------------------------------------------------------------------

// De sets van een oefening in een lichte week: het deel, naar boven afgerond, nooit minder dan 1 (E5.3).
export function lightSets(sets: number, factor: number): number {
  if (!Number.isFinite(sets) || sets <= 0) return sets;
  return Math.max(1, Math.ceil(sets * factor - 1e-9));
}

export interface LightPlan {
  setsFactor: number;
  rirExtra: number;
  // Rustig terug beginnen na een pauze (fase 6): alleen minder sets, geen reserve erbij (rirExtra 0).
  restart?: true;
}

// Rustig terug beginnen (fase 6) bovenaan de training en in Week per spier, in ijsblauw. Het woord is "rustig terug",
// geen lichte week: het gewicht blijft van Forge (besluit 2026-12-07-krachtblok-fase-6-sets-en-geen-gewicht.md).
export const restartWorkoutLine = (factor: number): string => `Rustig terug: ${shareWord(factor)} van je sets.`;
export const RESTART_MUSCLE_LINE = 'Rustig terug. De doelen zijn deze week lager.';

// De rijen van één oefening in een lichte week: de opwarmsets blijven, van de werksets de eerste `lightSets`. Elke
// werkset houdt zijn gewicht en vraagt twee herhalingen meer over: het doel en de ingevulde herhalingen zakken met
// twee (minstens 1), tot falen wordt twee over. Een houding of een set op tijd heeft geen reserve: alleen minder sets.
export function lightRows(rows: readonly WorkoutRow[], light: LightPlan): WorkoutRow[] {
  const work = rows.filter((r) => r.kind === 'work');
  const keep = new Set(work.slice(0, lightSets(work.length, light.setsFactor)).map((r) => r.id));
  const extra = light.rirExtra;
  return rows.flatMap((r) => {
    if (r.kind !== 'work') return [r];
    if (!keep.has(r.id)) return [];
    // Zonder reserve erbij (rustig terug): de set blijft precies zoals Forge hem gaf.
    if (extra <= 0) return [r];
    const t = r.target;
    if (t.rir === undefined && !t.failure) return [r];
    const low = Math.max(1, t.repsLow - extra);
    const high = Math.max(low, t.repsHigh - extra);
    const rir = t.failure ? extra : (t.rir ?? 0) + extra;
    const target = { ...t, repsLow: low, repsHigh: high, rir };
    delete target.failure;
    delete target.open;
    const reps = r.reps !== undefined ? Math.max(1, r.reps - extra) : undefined;
    const forgeReps = r.forgeReps !== undefined ? Math.max(1, r.forgeReps - extra) : undefined;
    return [{
      ...r,
      target,
      ...(reps !== undefined ? { reps } : {}),
      ...(forgeReps !== undefined ? { forgeReps } : {}),
      ...(r.rir !== undefined && r.rirAssumed ? { rir } : {}),
    }];
  });
}

// Het voorschrift van een geplande training in een lichte week, voor Week per spier: dezelfde sets als Forge geeft.
export function lightSlot(slot: ExercisePrescription, factor: number): ExercisePrescription {
  if (slot.setTargets && slot.setTargets.length > 0) {
    const setTargets = slot.setTargets.slice(0, lightSets(slot.setTargets.length, factor));
    return { ...slot, setTargets, sets: setTargets.length };
  }
  return { ...slot, sets: lightSets(slot.sets, factor) };
}

// --- de markering lezen --------------------------------------------------------------------------------------------

const entriesOf = (model: unknown): [string, ForgePlanEntry][] => Object.entries(normalizeStrengthSettings(model)?.forgePlan ?? {});

// De lichte week die op `date` geldt: een rij die niet teruggedraaid is en waarvan de week `date` bevat. Bij twee rijen
// voor dezelfde week telt de laatst geschreven. Zonder rij undefined: dan is alles zoals voor deze fase.
export function lightWeekOn(model: unknown, date: string): (LightWeekRow & { blockId: string }) | undefined {
  const monday = mondayOfWeek(date);
  let best: (LightWeekRow & { blockId: string }) | undefined;
  for (const [blockId, entry] of entriesOf(model)) {
    for (const row of entry.lightWeeks ?? []) {
      if (row.undoneAt || mondayOfWeek(row.weekStart) !== monday) continue;
      if (!best || row.at > best.at) best = { ...row, blockId };
    }
  }
  return best;
}

// De lichte week als rustige week (dayRules.ts#EasedRange), voor de ijkset: daarin komt geen set tot bijna falen bij
// (calibration.ts, 'quiet'). Leeg zonder lichte week op `date`.
export function lightQuietWeeks(model: unknown, date: string): EasedRange[] {
  return lightWeekOn(model, date) ? [lightQuietWeek(date)] : [];
}

// De week van `date` als rustige week. Forge gebruikt hem met de markering die vastligt bij het openen van de
// training (`PlanContext.light`), zodat de ijkset en de rijen dezelfde stand volgen.
export function lightQuietWeek(date: string): EasedRange {
  const from = mondayOfWeek(date);
  return { from, until: addDays(from, 6) };
}

// Wat Forge in een lichte week doet, of undefined.
export function lightPlanOn(model: unknown, date: string): LightPlan | undefined {
  const row = lightWeekOn(model, date);
  if (!row) return undefined;
  return row.from === 'pauze' ? { setsFactor: row.setsFactor, rirExtra: 0, restart: true } : { setsFactor: row.setsFactor, rirExtra: LIGHT_RIR_EXTRA };
}

// De maandag van de lichte week die een blok vandaag begint: deze week als het nog maandag tot en met woensdag is,
// anders de volgende (een week van drie dagen is geen week).
export function lightWeekStartFrom(today: string): string {
  const monday = mondayOfWeek(today);
  return isoWeekday(today) <= 3 ? monday : addDays(monday, 7);
}

// --- wanneer -------------------------------------------------------------------------------------------------------

export interface LightLevels {
  mode: 'een' | 'onderdeel';
  boven: StrengthLevel;
  benen: StrengthLevel;
}

export function lightLevels(model: StrengthSettings | undefined, logs: readonly SessionLog[], today: string): LightLevels {
  const by = levelsByPart(model, logs, today);
  return { mode: resolveLevelMode(model?.levelMode), ...by };
}

// Staat de schakelaar standaard aan (E5.1)? Bij Beginner uit. In de stand Per onderdeel aan zodra één onderdeel
// Gevorderd of hoger is. De instelling Lichte week uit: uit.
export function lightDefaultOn(levels: LightLevels, settingOn = true): boolean {
  if (!settingOn) return false;
  if (levels.mode === 'onderdeel') return levels.boven !== 'beginner' || levels.benen !== 'beginner';
  return levels.boven !== 'beginner';
}

// Biedt het blokeinde de schakelaar aan? Bij een blok van 6 of 8 weken (en langer), bij 4 weken niet, en niet als de
// instelling Lichte week uit staat.
export const lightOffered = (blockWeeks: number | undefined, settingOn = true): boolean =>
  settingOn && typeof blockWeeks === 'number' && blockWeeks >= LIGHT_MIN_BLOCK_WEEKS;

// De dag na de laatste lichte week die niet teruggedraaid is, over alle blokken.
export function lastLightEnd(model: unknown): string | undefined {
  let last: string | undefined;
  for (const [, entry] of entriesOf(model)) {
    for (const row of entry.lightWeeks ?? []) {
      if (row.undoneAt) continue;
      const end = addDays(mondayOfWeek(row.weekStart), 7);
      if (!last || end > last) last = end;
    }
  }
  return last;
}

const latestAsked = (model: unknown): string | undefined =>
  entriesOf(model).map(([, e]) => e.lightAsked).filter((d): d is string => !!d).sort().at(-1);

// Het maximum (7.2, E5.6): loopt het blok nog en zijn er sinds de laatste lichte week (of zonder lichte week sinds de
// eerste dag van je eerste blok) het ingestelde aantal weken voorbij, dan komt het voorstel los. Niet als er al een
// lichte week deze of een volgende week staat, niet binnen vier weken na Liever niet, niet bij Beginner en niet met de
// instelling uit.
export function lightWeekDue(args: {
  model: unknown;
  strategies: readonly StrengthProgramStrategy[];
  running: StrengthProgramStrategy | undefined;
  over: boolean;
  levels: LightLevels;
  today: string;
}): boolean {
  const { model, strategies, running, over, levels, today } = args;
  const s = resolveStrengthSettings(normalizeStrengthSettings(model));
  if (!running || over || !lightDefaultOn(levels, s.lightWeek)) return false;
  const thisMonday = mondayOfWeek(today);
  for (const [, entry] of entriesOf(model)) {
    if ((entry.lightWeeks ?? []).some((r) => !r.undoneAt && mondayOfWeek(r.weekStart) >= thisMonday)) return false;
  }
  const asked = latestAsked(model);
  if (asked && daysBetween(asked, today) < LIGHT_ASK_PAUSE_DAYS) return false;
  const firstStart = strategies.map((x) => x.startDate).filter((d) => typeof d === 'string').sort()[0];
  const ref = lastLightEnd(model) ?? firstStart;
  if (!ref) return false;
  return daysBetween(ref, today) >= (s.lightWeekMax || LIGHT_WEEK_MAX_ADVICE) * 7;
}

// --- schrijven (puur: de nieuwe instellingen; opslaan doet storage/lightWeekWrite.ts) -------------------------------

export function lightRow(args: { weekStart: string; setsFactor?: number; from: LightWeekSource; at: string; weightFactor?: number }): LightWeekRow | undefined {
  return intactLightWeek({
    weekStart: mondayOfWeek(args.weekStart),
    setsFactor: args.setsFactor ?? LIGHT_WEEK_SETS_ADVICE,
    ...(args.weightFactor !== undefined ? { weightFactor: args.weightFactor } : {}),
    from: args.from,
    at: args.at,
  });
}

const entryOf = (model: StrengthSettings | undefined, blockId: string): ForgePlanEntry => ({ ...(model?.forgePlan?.[blockId] ?? {}) });
const withEntry = (model: StrengthSettings | undefined, blockId: string, entry: ForgePlanEntry): StrengthSettings => ({
  ...(model ?? {}),
  forgePlan: { ...(model?.forgePlan ?? {}), [blockId]: entry },
});

// Een lichte week erbij, achteraan. Een ongeldige rij verandert niets.
export function withLightWeek(model: StrengthSettings | undefined, blockId: string, row: LightWeekRow): StrengthSettings {
  const clean = intactLightWeek(row);
  if (!clean || !blockId) return { ...(model ?? {}) };
  const entry = entryOf(model, blockId);
  return withEntry(model, blockId, { ...entry, lightWeeks: [...(entry.lightWeeks ?? []), clean] });
}

// Terugdraaien (R39): `undoneAt` op de rij van die week die nog geldt. Geen andere rij en geen ander veld verandert.
export function withLightUndone(model: StrengthSettings | undefined, blockId: string, weekStart: string, at: string): StrengthSettings {
  const when = isoMoment(at);
  const entry = entryOf(model, blockId);
  const monday = mondayOfWeek(weekStart);
  if (!when || !entry.lightWeeks?.some((r) => !r.undoneAt && r.weekStart === monday)) return { ...(model ?? {}) };
  return withEntry(model, blockId, { ...entry, lightWeeks: entry.lightWeeks.map((r) => (!r.undoneAt && r.weekStart === monday ? { ...r, undoneAt: when } : r)) });
}

// Liever niet op het losse voorstel: de dag, zodat het vier weken wegblijft.
export function withLightAsked(model: StrengthSettings | undefined, blockId: string, day: string): StrengthSettings {
  if (!blockId || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ...(model ?? {}) };
  return withEntry(model, blockId, { ...entryOf(model, blockId), lightAsked: day });
}
