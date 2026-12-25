// Compares an exercise with its earlier numbers. Besides the main number it also gives reps at the same weight, the
// heaviest weight and the volume, so that progress without a higher 1RM shows too. The numbers are those of the
// strength model, only read at a date. Everything that counts sets goes through `isWorkSet`, so a warm-up set never
// counts.

import type { SessionTemplate } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import type { OneRmReading } from '../../../models/metrics';
import { addDays, daysBetween } from '../../../utils/dates';
import { r1 } from '../../../utils/round';
import { normalizeExerciseName } from '../exercises/exerciseMatch';
import type { ExerciseView } from '../program/strengthHistory';
import type { ForgeSort, OneRmView } from '../program/strengthSettings/strengthChoices';
import { isWorkSet } from './workSets';

export interface ForgePoint {
  date: string;
  // `reps` for an exercise you do on reps, see `isRepsBased`.
  unit: 'kg' | 'reps';
  // The 1RM or the work weight after this training; for an exercise on reps, the reps of the best set.
  value: number;
  // All reps of the work sets together, only for an exercise on reps.
  totalReps?: number;
  // The heaviest work set: the weight as logged and its reps.
  topWeightKg?: number;
  topReps?: number;
  // Weight times reps over the work sets; missing without weight or with assistance.
  volumeKg?: number;
  workSets: SetLog[];
}

/**
 * Sets without a weight or with assistance (stored as a negative weight) do not count, because weight times reps is
 * no load there.
 */
export function volumeOf(sets: SetLog[]): number | undefined {
  let total = 0;
  let counted = 0;
  for (const s of sets) {
    if (!isWorkSet(s) || s.reps <= 0 || s.weightKg === undefined || s.weightKg <= 0) continue;
    total += s.weightKg * s.reps;
    counted++;
  }
  return counted > 0 ? Math.round(total) : undefined;
}


/**
 * No work set has a weight, or it is a body weight exercise that at most now and then gets extra weight. The 1RM is
 * no good number there, so the reps lead. Assisted exercises are left out: there the assistance counts.
 */
export function isRepsBased(view: ExerciseView): boolean {
  const exercise = view.history.exercise;
  if (exercise?.resistance === 'assisted_bodyweight') return false;
  const sets = view.history.sessions.flatMap((s) => s.sets).filter(isWorkSet);
  if (sets.length === 0) return false;
  return exercise?.resistance === 'bodyweight' || !sets.some((s) => (s.weightKg ?? 0) > 0);
}

function repsPoints(view: ExerciseView): ForgePoint[] {
  const out: ForgePoint[] = [];
  for (const p of view.points) {
    const sets = p.workSets.filter((s) => isWorkSet(s) && s.reps > 0);
    if (sets.length === 0) continue;
    const weights = sets.map((s) => s.weightKg ?? 0).filter((w) => w > 0);
    out.push({
      date: p.date,
      unit: 'reps',
      value: Math.max(...sets.map((s) => s.reps)),
      totalReps: sets.reduce((t, s) => t + s.reps, 0),
      ...(weights.length > 0 ? { topWeightKg: Math.max(...weights) } : {}),
      workSets: sets,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Oldest first: one point per training that has a number for this view. */
export function forgePoints(view: ExerciseView, mode: OneRmView): ForgePoint[] {
  if (isRepsBased(view)) return repsPoints(view);
  const lineByDate = new Map<string, number>();
  if (mode === 'work_weight') for (const p of view.line) if (p.date) lineByDate.set(p.date, p.value);
  const out: ForgePoint[] = [];
  for (const p of view.points) {
    const value = mode === 'one_rm' ? p.smoothed : lineByDate.get(p.date);
    if (value === undefined) continue;
    const sets = p.workSets.filter(isWorkSet);
    const volumeKg = volumeOf(sets);
    out.push({
      date: p.date,
      unit: 'kg',
      value,
      ...(p.top ? { topWeightKg: p.top.weightKg, topReps: p.top.reps } : {}),
      ...(volumeKg !== undefined ? { volumeKg } : {}),
      workSets: sets,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** The point of the last training on or before that day. */
export function snapshotAt(points: ForgePoint[], date: string): ForgePoint | undefined {
  let found: ForgePoint | undefined;
  for (const p of points) if (p.date <= date) found = p;
  return found;
}

/** With equal numbers, the first time it was reached. */
export function bestEver(points: ForgePoint[]): ForgePoint | undefined {
  let best: ForgePoint | undefined;
  for (const p of points) if (!best || p.value > best.value) best = p;
  return best;
}

/** In tenths. Above zero is progress, also with assistance, where less assistance gives a higher number. */
export const valueChange = (now: ForgePoint | undefined, then: ForgePoint | undefined): number | undefined =>
  now && then ? r1(now.value - then.value) : undefined;

type ChangeKind = 'top_weight' | 'reps_same_weight' | 'volume' | 'total_reps';

export interface ExtraChange {
  kind: ChangeKind;
  delta: number;
  // The weight the reps belong to, only for `reps_same_weight`.
  atKg?: number;
}

const mostRepsAt = (sets: SetLog[], weightKg: number): number | undefined => {
  let best: number | undefined;
  for (const s of sets) if (isWorkSet(s) && s.weightKg === weightKg && s.reps > 0 && (best === undefined || s.reps > best)) best = s.reps;
  return best;
};

/**
 * What changed besides the main number. Reps are only compared when the heaviest weight is the same, and a kind
 * without data on either side is missing.
 */
export function extraChanges(now: ForgePoint | undefined, then: ForgePoint | undefined): ExtraChange[] {
  if (!now || !then || now.date === then.date) return [];
  const out: ExtraChange[] = [];
  if (now.unit === 'reps') {
    if (now.totalReps !== undefined && then.totalReps !== undefined) out.push({ kind: 'total_reps', delta: now.totalReps - then.totalReps });
    const dw = r1((now.topWeightKg ?? 0) - (then.topWeightKg ?? 0));
    if (dw !== 0) out.push({ kind: 'top_weight', delta: dw });
    return out;
  }
  if (now.topWeightKg !== undefined && then.topWeightKg !== undefined && now.topWeightKg > 0 && then.topWeightKg > 0) {
    const d = r1(now.topWeightKg - then.topWeightKg);
    if (d !== 0) out.push({ kind: 'top_weight', delta: d });
    else {
      const a = mostRepsAt(now.workSets, now.topWeightKg);
      const b = mostRepsAt(then.workSets, now.topWeightKg);
      if (a !== undefined && b !== undefined) out.push({ kind: 'reps_same_weight', delta: a - b, atKg: now.topWeightKg });
    }
  }
  if (now.volumeKg !== undefined && then.volumeKg !== undefined) out.push({ kind: 'volume', delta: now.volumeKg - then.volumeKg });
  return out;
}

interface Moment {
  weeks: number;
  // Today minus this number of weeks.
  asOf: string;
  // `none` means nothing within the window of this moment; `same` is the same training as now or as an earlier
  // moment, so it is not shown again.
  status: 'ok' | 'none' | 'same';
  point?: ForgePoint;
  // The training is close enough to the moment for the row to say "sinds 4 wk"; otherwise it names the date.
  near?: boolean;
  change?: number;
  extras: ExtraChange[];
}

export interface Comparison {
  now?: ForgePoint;
  moments: Moment[];
  best?: ForgePoint;
  atBest: boolean;
  // What the row falls back on when no moment has a training in its window, for an exercise you left for long or just
  // took up again.
  previous?: ForgePoint;
  previousChange?: number;
}

/**
 * Now is the last training, but the moments count back from today, so an exercise you left for a while is really
 * compared with 4 weeks ago.
 */
export function compareExercise(points: ForgePoint[], today: string, weeks: number[]): Comparison {
  const now = points[points.length - 1];
  const best = bestEver(points);
  const seen = new Set<string>();
  const moments: Moment[] = weeks.map((w) => {
    const asOf = addDays(today, -7 * w);
    const found = snapshotAt(points, asOf);
    // The window is as long as the distance back: 4 weeks ago may be at most 28 days off.
    const inWindow = found !== undefined && daysBetween(found.date, asOf) <= 7 * w;
    if (!found || !inWindow) return { weeks: w, asOf, status: 'none', extras: [] };
    if (found.date === now?.date || seen.has(found.date)) return { weeks: w, asOf, status: 'same', extras: [] };
    seen.add(found.date);
    const change = now ? valueChange(now, found) : undefined;
    const near = daysBetween(found.date, asOf) <= Math.max(7, Math.round((7 * w) / 4));
    return { weeks: w, asOf, status: 'ok', point: found, near, ...(change !== undefined ? { change } : {}), extras: extraChanges(now, found) };
  });
  const previous = points.length >= 2 ? points[points.length - 2] : undefined;
  const previousChange = now && previous ? valueChange(now, previous) : undefined;
  return {
    now,
    moments,
    best,
    atBest: !!now && !!best && now.value >= best.value,
    ...(previous ? { previous } : {}),
    ...(previousChange !== undefined ? { previousChange } : {}),
  };
}

/** For the small line in the list: the same number as on the right of the row. Fewer than three give no line. */
export function trendValues(view: ExerciseView, mode: OneRmView, n = 10): number[] {
  const values = forgePoints(view, mode).slice(-n).map((p) => p.value);
  return values.length >= 3 ? values : [];
}

export interface HistoryRow {
  logId: string;
  date: string;
  trainingName: string;
  topWeightKg?: number;
  topReps?: number;
  volumeKg?: number;
  // For an exercise on reps: the reps of the best set and all reps together.
  bestReps?: number;
  totalReps?: number;
  workSetCount: number;
  // Our own 1RM after this training, and that of MacroFactor from that day or one day off.
  ascendKg?: number;
  macroFactorKg?: number;
}

const MACROFACTOR_SLACK_DAYS = 1;

function readingNear(readings: OneRmReading[] | undefined, date: string): OneRmReading | undefined {
  let best: OneRmReading | undefined;
  let bestGap = Infinity;
  for (const r of readings ?? []) {
    const gap = Math.abs(daysBetween(date, r.date));
    if (gap <= MACROFACTOR_SLACK_DAYS && gap < bestGap) {
      best = r;
      bestGap = gap;
    }
  }
  return best;
}

/** Newest first. Our own 1RM is the one of the chart. */
export function historyRows(view: ExerciseView, macroFactor?: OneRmReading[]): HistoryRow[] {
  const sessions = [...view.history.sessions].sort((a, b) => a.date.localeCompare(b.date));
  const rows: HistoryRow[] = [];
  sessions.forEach((s, i) => {
    const p = view.points[i];
    const sets = s.sets.filter(isWorkSet);
    const volumeKg = volumeOf(sets);
    const mf = readingNear(macroFactor, s.date);
    const repCounts = sets.filter((x) => x.reps > 0).map((x) => x.reps);
    const repsLed = isRepsBased(view);
    rows.push({
      logId: s.logId,
      date: s.date,
      trainingName: s.trainingName,
      workSetCount: sets.length,
      ...(repsLed && repCounts.length > 0 ? { bestReps: Math.max(...repCounts), totalReps: repCounts.reduce((a, b) => a + b, 0) } : {}),
      ...(!repsLed && p?.top ? { topWeightKg: p.top.weightKg, topReps: p.top.reps } : {}),
      ...(repsLed && sets.some((x) => (x.weightKg ?? 0) > 0) ? { topWeightKg: Math.max(...sets.map((x) => x.weightKg ?? 0)) } : {}),
      ...(!repsLed && volumeKg !== undefined ? { volumeKg } : {}),
      ...(!repsLed && p?.smoothed !== undefined ? { ascendKg: p.smoothed } : {}),
      ...(!repsLed && mf ? { macroFactorKg: mf.kg } : {}),
    });
  });
  return rows.reverse();
}

// Inserting, leaving out, replacing and swapping two letters next to each other ("sqaut") each count as one error.
// Above `max` the exact distance does not matter.
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      if (i === 0) {
        rows[i][j] = j;
        continue;
      }
      let d = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, rows[i - 2][j - 2] + 1);
      rows[i][j] = d;
    }
  }
  return rows[a.length][b.length];
}

// By the length of the search word: short words must match exactly.
const typosAllowed = (len: number) => (len >= 7 ? 2 : len >= 4 ? 1 : 0);

/**
 * Every word of the query must start a word of the name: "row" does not find "Narrow". A word of five letters or more
 * may also stand inside a compound word ("drukken" in "bankdrukken"). With `typos` a word with one or two errors
 * counts too, if its first letter is right. Case, accents and punctuation do not count, and an empty query fits
 * everything.
 */
export function matchesQuery(name: string, query: string, typos = true): boolean {
  const tokens = normalizeExerciseName(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return true;
  const words = normalizeExerciseName(name).split(' ').filter(Boolean);
  return tokens.every((t) => {
    if (words.some((w) => w.startsWith(t) || (t.length >= 5 && w.includes(t)))) return true;
    const allowed = typos ? typosAllowed(t.length) : 0;
    if (allowed === 0) return false;
    return words.some((w) => w[0] === t[0] && (editDistance(t, w, allowed) <= allowed || editDistance(t, w.slice(0, t.length), allowed) <= allowed));
  });
}

/** The names of the templates in which an exercise was logged, in the order of the templates and without doubles. */
export function trainingFilters(templates: SessionTemplate[], views: ExerciseView[]): string[] {
  const used = new Set<string>();
  for (const v of views) for (const s of v.history.sessions) used.add(s.trainingName);
  const out: string[] = [];
  for (const t of templates) if (used.has(t.name) && !out.includes(t.name)) out.push(t.name);
  return out;
}

// Also finds an exercise by its other names.
const searchNames = (view: ExerciseView): string[] => [view.history.name, ...(view.history.exercise?.aliases ?? [])];

const inTraining = (view: ExerciseView, trainingName: string): boolean => view.history.sessions.some((s) => s.trainingName === trainingName);

const lastDate = (v: ExerciseView) => v.history.sessions.reduce((m, s) => (s.date > m ? s.date : m), '');

export function sortViews(views: ExerciseView[], sort: ForgeSort): ExerciseView[] {
  const byName = (a: ExerciseView, b: ExerciseView) => a.history.name.localeCompare(b.history.name, 'nl');
  const copy = [...views];
  if (sort === 'name') return copy.sort(byName);
  if (sort === 'recent') return copy.sort((a, b) => lastDate(b).localeCompare(lastDate(a)) || byName(a, b));
  return copy.sort((a, b) => b.history.sessions.length - a.history.sessions.length || byName(a, b));
}

/**
 * Exercises you still did in the last `days` days, and older ones. Forge folds the older ones away, so that an old
 * program does not fill the list. An exercise without trainings counts as older.
 */
export function splitByRecency(views: ExerciseView[], today: string, days: number): { recent: ExerciseView[]; older: ExerciseView[] } {
  const from = addDays(today, -days);
  const recent: ExerciseView[] = [];
  const older: ExerciseView[] = [];
  for (const v of views) (lastDate(v) >= from ? recent : older).push(v);
  return { recent, older };
}

// Typing errors only count when there is no exact match, so that "bent" does not also give Bench Press.
function filterByQuery(views: ExerciseView[], query: string): ExerciseView[] {
  const exact = views.filter((v) => searchNames(v).some((n) => matchesQuery(n, query, false)));
  if (exact.length > 0 || query.trim() === '') return exact;
  return views.filter((v) => searchNames(v).some((n) => matchesQuery(n, query)));
}

export function visibleViews(views: ExerciseView[], opts: { query: string; training: string | null; sort: ForgeSort }): ExerciseView[] {
  return sortViews(
    filterByQuery(views.filter((v) => opts.training === null || inTraining(v, opts.training)), opts.query),
    opts.sort,
  );
}
