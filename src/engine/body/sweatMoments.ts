// Sweat loss at the two moments where you do not forget it: before the training (a reminder to weigh yourself) and
// when finishing it. The sheet in the Logboek and the finishing use the same rules from here; the formulas are in
// sweat.ts.

import type { SessionLog, SessionTemplate } from '../../models/training';
import type { WeightEntry } from '../../models/metrics';
import type { SweatActivity, SweatEntry, SweatPre } from '../../models/sweat';
import { addDays } from '../../utils/dates';
import { sweatActivityOfLog } from './sweat';
import { templateSport } from '../history/sports';
import { weightsInUse } from './bodyWeight';

/** The setting "Zweetverlies vragen". Absent means on. */
export function asksSweat(setting: boolean | undefined): boolean {
  return setting !== false;
}

/**
 * Whether a planned training gets a weighing, by the same rule as isSweatLog. Swimming, padel, football and a sport
 * of your own do not, because the research only covers running and walking.
 */
export function sweatActivityOfTemplate(t: Pick<SessionTemplate, 'type' | 'sport'> & Partial<Pick<SessionTemplate, 'countedSport' | 'customSport'>>): SweatActivity | undefined {
  return sweatActivityOfLog({ type: t.type, sport: templateSport(t as SessionTemplate), cardioData: undefined, outdoorData: undefined, countedSport: t.countedSport, customSport: t.customSport });
}

const KEEP_PRE_DAYS = 14;
const MIN_KG = 20;
const MAX_KG = 300;

/**
 * The weight before that belongs to this log: that of the day, as long as another training of that day did not take
 * it. When the log already has a measurement, the weight is in there and this gives nothing.
 */
export function preWeightForLog(
  pres: SweatPre[] | undefined,
  entries: SweatEntry[] | undefined,
  log: Pick<SessionLog, 'id' | 'completedDate'>,
): number | undefined {
  const pre = (pres ?? []).find((p) => p.date === log.completedDate);
  if (!pre) return undefined;
  const list = entries ?? [];
  if (list.some((e) => e.logId === log.id)) return undefined;
  const taken = list.some((e) => e.date === log.completedDate && e.weightBeforeKg === pre.weightKg);
  return taken ? undefined : pre.weightKg;
}

export function preWeightOn(pres: SweatPre[] | undefined, date: string): SweatPre | undefined {
  return (pres ?? []).find((p) => p.date === date);
}

/**
 * One per day (a second replaces the first). What is older than two weeks drops off: it is a draft and not history. A
 * weight outside MIN_KG to MAX_KG is not stored.
 */
export function setSweatPre(list: SweatPre[] | undefined, pre: SweatPre, today: string): SweatPre[] {
  const cutoff = addDays(today, -KEEP_PRE_DAYS);
  const ok = Number.isFinite(pre.weightKg) && pre.weightKg >= MIN_KG && pre.weightKg <= MAX_KG;
  const rest = (list ?? []).filter((p) => p.date !== pre.date && p.date >= cutoff);
  return (ok ? [...rest, pre] : rest).sort((a, b) => a.date.localeCompare(b.date));
}

export function clearSweatPre(list: SweatPre[] | undefined, date: string): SweatPre[] {
  return (list ?? []).filter((p) => p.date !== date);
}

/**
 * A weight of today or yesterday as a suggestion with one tap, never taken over silently. With a scale weight next to
 * the trend weight, the scale weight is the number.
 */
export interface WeightSuggestion {
  kg: number;
  date: string;
  source: WeightEntry['source'];
}

export function weightSuggestion(entries: WeightEntry[] | undefined, fromMacroFactor: boolean | undefined, fromHealthConnect: boolean | undefined, today: string): WeightSuggestion | undefined {
  const yesterday = addDays(today, -1);
  const recent = weightsInUse(entries, fromMacroFactor, fromHealthConnect)
    .filter((e) => e.date === today || e.date === yesterday)
    .map((e) => ({ kg: typeof e.scaleKg === 'number' ? e.scaleKg : e.kg, date: e.date, source: e.source }))
    .filter((e) => Number.isFinite(e.kg) && e.kg >= MIN_KG && e.kg <= MAX_KG)
    .sort((a, b) => b.date.localeCompare(a.date));
  return recent[0];
}

export interface SweatInput {
  weightBeforeKg?: number;
  weightAfterKg?: number;
  drankMl?: number;
  peeMl?: number;
  watchMl?: number;
  tempC?: number;
}

const INPUT_KEYS = ['weightBeforeKg', 'weightAfterKg', 'drankMl', 'peeMl', 'watchMl', 'tempC'] as const;

/**
 * Empty fields are not stored, and an existing measurement keeps its id. Without a kind (no run, walk or trek) it is
 * a walk.
 */
export function buildSweatEntry(
  log: Pick<SessionLog, 'id' | 'completedDate' | 'durationMinutes' | 'type' | 'sport' | 'cardioData' | 'outdoorData'>,
  input: SweatInput,
  existing: Pick<SweatEntry, 'id'> | undefined,
  newId: string,
  now: string,
): SweatEntry {
  const entry: SweatEntry = {
    id: existing?.id ?? newId,
    logId: log.id,
    date: log.completedDate,
    activity: sweatActivityOfLog(log) ?? 'walk',
    durationMinutes: log.durationMinutes,
    updatedAt: now,
  };
  for (const key of INPUT_KEYS) if (input[key] !== undefined) entry[key] = input[key];
  return entry;
}
