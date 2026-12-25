// The help center of MacroFactor names the weights in its exports but not the column headings, so columns are found by
// name, as in engine/integrations/macrofactorImport.ts. The trend weight goes before the scale weight: it smooths out
// water and the time of day, and one heavy morning would be noise in the share of the backpack and the leg index.

import type { WeightEntry } from '../../models/metrics';
import { addDays } from '../../utils/dates';
import { isPlausibleFatPct } from '../body/bodyFat';
import { isHealthConnectWeight } from '../body/bodyWeight';
import { headingKey, headingUnit, LB_TO_KG, MacroFactorFormatError, parseCsv, parseDateCell, parseNumber } from './macrofactorImport';
import { cellText, type Cell } from './sheetTable';

export interface MacroFactorWeightDay {
  date: string;
  scaleKg?: number;
  trendKg?: number;
  /** Only when it is plausible. */
  fatPct?: number;
}

export interface MacroFactorWeightResult {
  /** One per day, oldest first. */
  days: MacroFactorWeightDay[];
  /** Rows without a usable date or without a plausible weight. */
  skippedRows: number;
  hasTrend: boolean;
  /** Whether there is a column for body fat with at least one valid value. */
  hasFat: boolean;
}

export type WeightColumn = 'date' | 'trend' | 'scale' | 'fat';

// A sheet with one kind of weight may call its column plain "Weight"; the sheet name ("Weight Trend") then says which.
export type WeightHint = 'trend' | 'scale';

const GENERIC_WEIGHT = ['weight', 'gewicht', 'bodyweight', 'lichaamsgewicht'];

export function weightHintFromName(name: string | undefined): WeightHint | undefined {
  const key = headingKey(name ?? '');
  if (key.includes('trend')) return 'trend';
  if (key.includes('scale') || key.includes('weegschaal')) return 'scale';
  return undefined;
}

const ALIASES: Record<WeightColumn, string[]> = {
  date: ['date', 'datum', 'day', 'dag', 'datetime', 'datumtijd', 'weighdate', 'weighindate', 'measurementdate'],
  // The trend first: "Weight Trend" must not be read as the scale weight.
  trend: ['trendweight', 'weighttrend', 'trendgewicht', 'gewichtstrend', 'trend', 'smoothedweight'],
  scale: ['scaleweight', 'weightscale', 'scalewt', 'scale', 'weegschaalgewicht', 'gewichtweegschaal', 'weegschaal', 'weight', 'gewicht', 'bodyweight', 'lichaamsgewicht'],
  // The export of MacroFactor says "Fat Percent"; the others are variants.
  fat: ['fatpercent', 'fatpercentage', 'fatpct', 'bodyfat', 'bodyfatpercent', 'bodyfatpercentage', 'bodyfatpct', 'vetpercentage'],
};

const COLUMN_LABEL: Record<WeightColumn, string> = {
  date: 'datum (Date)',
  trend: 'trendgewicht (Trend Weight)',
  scale: 'weegschaalgewicht (Scale Weight)',
  fat: 'vetpercentage (Fat Percent)',
};

// Any of these makes the file a workout log, also when a column of it is missing. The reader of the Workout Log then
// gives the message, and its "Weight (kg)" column is never taken for body weight.
const WORKOUT_KEYS = [
  'exercise', 'exercisename', 'oefening', 'oefeningnaam',
  'reps', 'rep', 'repetitions', 'herhalingen', 'herhaling',
  'settype', 'rir', 'workout', 'workoutname', 'workoutduration', 'workoutnaam', 'sets', 'set',
];

export function mapWeightColumns(header: string[], hint?: WeightHint): Partial<Record<WeightColumn, number>> {
  const keys = header.map(headingKey);
  const index: Partial<Record<WeightColumn, number>> = {};
  for (const id of ['date', 'trend', 'scale', 'fat'] as WeightColumn[]) {
    const aliases = id === 'trend' && hint === 'trend' ? [...ALIASES.trend, ...GENERIC_WEIGHT] : ALIASES[id];
    for (const alias of aliases) {
      const at = keys.findIndex((k, i) => k === alias && !Object.values(index).includes(i));
      if (at >= 0) {
        index[id] = at;
        break;
      }
    }
  }
  return index;
}

export function isWorkoutLog(header: string[]): boolean {
  return header.map(headingKey).some((k) => WORKOUT_KEYS.includes(k));
}

// Outside this range a number is not a body weight in kilograms, but something else or pounds without a unit.
const MIN_KG = 25;
const MAX_KG = 400;

function plausibleKg(value: number | undefined, factor: number): number | undefined {
  if (value === undefined) return undefined;
  const kg = Math.round(value * factor * 100) / 100;
  return kg >= MIN_KG && kg <= MAX_KG ? kg : undefined;
}

export function readMacroFactorWeightCsv(text: string): MacroFactorWeightResult {
  return readMacroFactorWeightRows(parseCsv(text));
}

/** The first row is the heading. `sheetName` settles which kind of weight a plain "Weight" column is. */
export function readMacroFactorWeightRows(rows: Cell[][], sheetName?: string): MacroFactorWeightResult {
  if (rows.length === 0) throw new MacroFactorFormatError('Het bestand is leeg.');
  const [headerCells, ...body] = rows;
  const header = headerCells.map(cellText);
  const index = mapWeightColumns(header, weightHintFromName(sheetName));
  if (index.trend === undefined && index.scale === undefined) {
    throw new MacroFactorFormatError(
      `Dit bestand heeft geen kolom met gewicht. Het bestand moet een kolom ${COLUMN_LABEL.scale} of ${COLUMN_LABEL.trend} hebben. Kies in MacroFactor bij Granular Export ook het gewicht.`,
      [COLUMN_LABEL.scale, COLUMN_LABEL.trend],
    );
  }
  if (index.date === undefined) {
    const found = header.map((h) => h.trim()).filter(Boolean);
    throw new MacroFactorFormatError(
      `Er ontbreekt een kolom in dit bestand: ${COLUMN_LABEL.date}. Gevonden kolommen: ${found.slice(0, 14).join(', ') || 'geen'}.`,
      [COLUMN_LABEL.date],
    );
  }
  const factorOf = (column: number | undefined) => (column !== undefined && /\b(lb|lbs|pound|pounds)\b/.test(headingUnit(header[column] ?? '')) ? LB_TO_KG : 1);
  const trendFactor = factorOf(index.trend);
  const scaleFactor = factorOf(index.scale);

  const byDate = new Map<string, MacroFactorWeightDay>();
  let skippedRows = 0;
  for (const cells of body) {
    const when = parseDateCell(cells[index.date]);
    const trendKg = index.trend === undefined ? undefined : plausibleKg(parseNumber(cells[index.trend]), trendFactor);
    const scaleKg = index.scale === undefined ? undefined : plausibleKg(parseNumber(cells[index.scale]), scaleFactor);
    const fatRaw = index.fat === undefined ? undefined : parseNumber(cells[index.fat]);
    const fatPct = isPlausibleFatPct(fatRaw) ? Math.round(fatRaw * 100) / 100 : undefined;
    if (!when || (trendKg === undefined && scaleKg === undefined)) {
      skippedRows++;
      continue;
    }
    // A second row for the same day completes the first; the later value wins.
    const day: MacroFactorWeightDay = { ...(byDate.get(when.date) ?? { date: when.date }) };
    if (trendKg !== undefined) day.trendKg = trendKg;
    if (scaleKg !== undefined) day.scaleKg = scaleKg;
    if (fatPct !== undefined) day.fatPct = fatPct;
    byDate.set(when.date, day);
  }
  if (byDate.size === 0) {
    throw new MacroFactorFormatError('In dit bestand staat geen gewicht met een datum. Kies in MacroFactor een periode waarin je je hebt gewogen.');
  }
  const days = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { days, skippedRows, hasTrend: days.some((d) => d.trendKg !== undefined), hasFat: days.some((d) => d.fatPct !== undefined) };
}

// A file of years must not fill the settings with a weight per day. Older MacroFactor entries go at the next import.
const KEEP_DAYS = 120;
const KEEP_OLD_DAYS = 365;

/** With a trend, the weighing of that day is kept next to it. */
export function weightEntryFromDay(day: MacroFactorWeightDay): WeightEntry | undefined {
  if (day.trendKg !== undefined) {
    const entry: WeightEntry = { date: day.date, kg: day.trendKg, source: 'macrofactor', basis: 'trend' };
    if (day.scaleKg !== undefined) entry.scaleKg = day.scaleKg;
    if (day.fatPct !== undefined) entry.fatPct = day.fatPct;
    return entry;
  }
  if (day.scaleKg !== undefined) {
    const entry: WeightEntry = { date: day.date, kg: day.scaleKg, source: 'macrofactor', basis: 'scale' };
    if (day.fatPct !== undefined) entry.fatPct = day.fatPct;
    return entry;
  }
  return undefined;
}

export interface WeightConflict {
  own: WeightEntry;
  incoming: WeightEntry;
}

export interface WeightImportPlan {
  // New days, and refreshed days that were already from MacroFactor.
  add: WeightEntry[];
  // Days where the user typed in a weight that differs from the file.
  conflicts: WeightConflict[];
  // Days where the same value was already there.
  same: number;
}

const SAME_KG = 0.05;

/**
 * Nothing the user typed in is overwritten: such a day becomes a conflict, and the user chooses (applyWeightImport).
 */
export function planWeightImport(existing: WeightEntry[] | undefined, days: MacroFactorWeightDay[]): WeightImportPlan {
  const newest = days.reduce((max, d) => (d.date > max ? d.date : max), '');
  const from = newest ? addDays(newest, -KEEP_DAYS) : '';
  // A weighing from Health Connect has a place of its own and is never a conflict
  // (engine/body/bodyWeight.ts#sameWeightPlace).
  const byDate = new Map((existing ?? []).filter((e) => !isHealthConnectWeight(e)).map((e) => [e.date, e]));
  const plan: WeightImportPlan = { add: [], conflicts: [], same: 0 };
  for (const day of days) {
    if (day.date < from) continue;
    const incoming = weightEntryFromDay(day);
    if (!incoming) continue;
    const current = byDate.get(day.date);
    // A file without body fat leaves the stored body fat of that day in place.
    if (incoming.fatPct === undefined && current?.fatPct !== undefined) incoming.fatPct = current.fatPct;
    // A measurement typed in without body fat gets it from the file, and nothing else.
    const withFat = current && current.fatPct === undefined && incoming.fatPct !== undefined ? { ...current, fatPct: incoming.fatPct } : undefined;
    if (!current) {
      plan.add.push(incoming);
    } else if (current.source === 'macrofactor') {
      if (Math.abs(current.kg - incoming.kg) < 0.005 && current.basis === incoming.basis && current.scaleKg === incoming.scaleKg && current.fatPct === incoming.fatPct) plan.same++;
      else plan.add.push(incoming);
    } else if (Math.abs(current.kg - incoming.kg) < SAME_KG) {
      if (withFat) plan.add.push(withFat);
      else plan.same++;
    } else {
      if (withFat) plan.add.push(withFat);
      plan.conflicts.push({ own: current, incoming });
    }
  }
  return plan;
}

/** Conflicts stay as the user typed them in, unless the choice was "MacroFactor gebruiken" (`overwriteOwn`). */
export function applyWeightImport(existing: WeightEntry[] | undefined, plan: WeightImportPlan, overwriteOwn = false): WeightEntry[] {
  const incoming = [...plan.add, ...(overwriteOwn ? plan.conflicts.map((c) => c.incoming) : [])];
  const dates = new Set(incoming.map((e) => e.date));
  const newest = incoming.reduce((max, e) => (e.date > max ? e.date : max), '');
  const cutoff = newest ? addDays(newest, -KEEP_OLD_DAYS) : '';
  const kept = (existing ?? []).filter((e) => isHealthConnectWeight(e) || (!dates.has(e.date) && !(e.source === 'macrofactor' && e.date < cutoff)));
  return [...kept, ...incoming].sort((a, b) => a.date.localeCompare(b.date));
}
