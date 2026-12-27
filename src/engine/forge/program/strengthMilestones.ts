// Which strength milestones you reached. Always from real sets and never from an estimate: two trainings at least
// seven days apart, each with a working set at or above the weight for at least 5 reps. The same exercise under two
// names is one series (`exerciseKey`). What is found becomes a row in a list that only grows: a stored row is never
// rewritten or removed, also not when your weight, figure or a log changes later.

import { BODY_KG_MAX, BODY_KG_MIN, ENDURANCE_COUNTS, LIFT_MILESTONES, MILESTONE_DAYS_APART, MILESTONE_REPS, PROGRESS_FACTOR, PROGRESS_START_SESSIONS, partOfExerciseId, type LiftMilestone, type StrengthPart } from '../../../data/strengthMilestones';
import type { Exercise } from '../../../models/exercise';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import type { WeightEntry } from '../../../models/metrics';
import { isFigure, type StrengthMilestoneRow } from '../../../models/strengthMilestone';
import type { Figure, ResolvedFigure } from '../../settings/figureSettings';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';
import { exerciseKey, fromTotalSource } from './strengthHistory';
import { onDumbbellBasis } from './strengthModel/readBasis';
import type { ResolvedStrengthSettings } from './strengthSettings/strengthSettingsShape';
import { cleanExerciseName } from '../exercises/exerciseMatch';
import { isWorkSet } from '../session/workSets';
import { daysBetween } from '../../../utils/dates';
import { formatNumberNL } from '../../../utils/number';

const EPS = 1e-9;

type Log = Pick<SessionLog, 'id' | 'completedDate' | 'completedAt' | 'strengthData' | 'exerciseCorrections' | 'source' | 'manualMeasured'>;

// A set that counts as a weight for 5: real reps, without a band and without holding.
const repSet = (s: SetLog): boolean => typeof s.reps === 'number' && Number.isFinite(s.reps) && s.seconds === undefined && s.band === undefined;

// A set that makes a training count: a working set with at least one real rep, without a band and without holding. An
// empty working set or only a hold makes no strength training of a log.
const countedSet = (s: SetLog | undefined): boolean => !!s && isWorkSet(s) && repSet(s) && s.reps > 0;
const hasCountedSet = (log: Log): boolean => (effectiveStrengthData(log) ?? []).some((e) => Array.isArray(e?.sets) && e.sets.some(countedSet));

const byTime = (a: Log, b: Log): number => a.completedDate.localeCompare(b.completedDate) || (a.completedAt ?? '').localeCompare(b.completedAt ?? '') || a.id.localeCompare(b.id);

/**
 * Up to and including today, oldest first, every log once. With a part only the trainings with a working set on an
 * exercise of that part.
 */
export function strengthTrainings<T extends Log>(logs: readonly T[], today: string, part?: StrengthPart): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const log of logs) {
    if (!log || typeof log.completedDate !== 'string' || log.completedDate > today || seen.has(log.id)) continue;
    if (part ? !entriesOf(log).some((e) => e.part === part && e.sets.some(countedSet)) : !hasCountedSet(log)) continue;
    seen.add(log.id);
    out.push(log);
  }
  return out.sort(byTime);
}

interface Entry {
  key: string;
  name: string;
  part?: StrengthPart;
  exercise?: Exercise;
  /** From a source that logs the total of two dumbbells. */
  totalSource?: true;
  sets: SetLog[];
}

function entriesOf(log: Log): Entry[] {
  const out: Entry[] = [];
  for (const e of effectiveStrengthData(log) ?? []) {
    if (!e || !Array.isArray(e.sets)) continue;
    const { key, exercise } = exerciseKey(e.exerciseId ?? '', e.exerciseName ?? '');
    out.push({ key, name: cleanExerciseName(e.exerciseName ?? '') || exercise?.name || key, part: exercise ? partOfExerciseId(exercise.id) : undefined, exercise, ...(fromTotalSource(log, e.exerciseName ?? '') ? { totalSource: true as const } : {}), sets: e.sets.filter((s) => s && isWorkSet(s)) });
  }
  return out;
}


/**
 * The last weighing on or before that day, else the first one after it. Undefined without any weighing. Not limited
 * here; liftNeedKg counts with at most 113.
 */
export function bodyKgOn(date: string, weights: readonly WeightEntry[]): number | undefined {
  return weightLookup(weights)(date);
}

/**
 * The same rule as bodyKgOn, but sorted once and then a binary search, because it is asked for every training,
 * exercise and step. On the same day the last one in the list holds, and the stable sort keeps that.
 */
export function weightLookup(weights: readonly WeightEntry[]): (date: string) => number | undefined {
  const sorted = weights
    .filter((w) => !!w && typeof w.kg === 'number' && w.kg > 0 && typeof w.date === 'string')
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return (date) => {
    if (sorted.length === 0) return undefined;
    // The first index with a day after `date`.
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].date <= date) lo = mid + 1;
      else hi = mid;
    }
    return (lo > 0 ? sorted[lo - 1] : sorted[0]).kg;
  };
}

// The weight a step counts with: at most 113 kg.
const cappedBodyKg = (kg: number): number => Math.min(kg, BODY_KG_MAX);

/** The sentence for a body weight below 50 or above 113 kg, or for none. */
export function bodyWeightNote(bodyKg: number | undefined): string | undefined {
  if (bodyKg === undefined) return 'Vul je gewicht in, dan tellen ook je tilmijlpalen.';
  if (bodyKg < BODY_KG_MIN || bodyKg > BODY_KG_MAX) return 'Je gewicht valt buiten waar deze treden voor gemaakt zijn.';
  return undefined;
}

/** The sentence when the figure is not known. */
export const FIGURE_NOTE = 'Kies man of vrouw, dan tellen je tilmijlpalen.';

/** The figure the steps count with: only from your own choice or a connection, never from the fallback. */
export const milestoneFigure = (resolved: ResolvedFigure): Figure | undefined => (resolved.source === 'fallback' ? undefined : resolved.figure);

const liftMilestoneId = (lift: LiftMilestone['id'], step: number): string => `lift:${lift}:${step}`;
const rowId = (milestoneId: string, figure?: Figure): string => (figure ? `${milestoneId}|${figure}` : milestoneId);

// The weight a step asks for at this body weight, without rounding.
const liftNeedKg = (lift: LiftMilestone, figure: Figure, step: number, bodyKg: number): number => lift.steps[figure][step - 1] * cappedBodyKg(bodyKg);

interface Hit { log: Log; weightKg?: number; reps: number; bodyKg?: number }

// The best set of a training for a step.
function liftHit(log: Log, entries: readonly Entry[], lift: LiftMilestone, figure: Figure, step: number, body: number | undefined): Hit | undefined {
  const sets = entries.filter((e) => lift.exerciseIds.includes(e.key)).flatMap((e) => e.sets.filter(repSet));
  if (lift.measure === 'reps') {
    const need = lift.steps[figure][step - 1];
    const best = sets.filter((s) => s.reps >= need).sort((a, b) => b.reps - a.reps)[0];
    return best ? { log, reps: best.reps, ...(best.weightKg ? { weightKg: best.weightKg } : {}) } : undefined;
  }
  if (body === undefined) return undefined;
  const need = liftNeedKg(lift, figure, step, body);
  const best = sets
    .filter((s) => s.reps >= MILESTONE_REPS && typeof s.weightKg === 'number' && s.weightKg + EPS >= need)
    .sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0) || b.reps - a.reps)[0];
  return best ? { log, weightKg: best.weightKg, reps: best.reps, bodyKg: cappedBodyKg(body) } : undefined;
}

// The second training that counts: the first one at least seven days after the first valid training.
function secondHit(hits: Hit[]): Hit | undefined {
  const first = hits[0];
  return first ? hits.find((h) => daysBetween(first.log.completedDate, h.log.completedDate) >= MILESTONE_DAYS_APART) : undefined;
}

const progressMilestoneId = (key: string): string => `vooruitgang:${key}`;

// A quarter above the start, rounded up to 0.5 kg.
const progressGoalKg = (startKg: number): number => Math.ceil(startKg * PROGRESS_FACTOR * 2 - EPS) / 2;

export interface ExerciseProgress {
  key: string;
  name: string;
  part?: StrengthPart;
  /** The middle one of the first three trainings; undefined while there are no three yet. */
  startKg?: number;
  goalKg?: number;
  /** Your heaviest set for 5 in the last training of this exercise. */
  lastKg: number;
  lastDate: string;
  lastLogId: string;
  /** The trainings of this exercise with a weight for 5, oldest first. */
  sessions: { log: Log; kg: number; reps: number }[];
}

/**
 * All exercises with weight (machines too, not body weight or help), and per training your heaviest working set for
 * at least 5 reps.
 */
export function exerciseProgress(logs: readonly Log[], today: string, strength?: ResolvedStrengthSettings): ExerciseProgress[] {
  const trainings = strengthTrainings(logs, today);
  return progressOf(trainings, onOneDumbbellBasis(trainings, entriesOf, strength));
}

/**
 * Two dumbbells written down in one way over all trainings, as Forge reads them. Otherwise a change from the total of
 * two to a weight per hand looks like losing half, and the other way round like a milestone.
 */
function onOneDumbbellBasis(trainings: readonly Log[], entries: (log: Log) => Entry[], strength: ResolvedStrengthSettings | undefined): (log: Log) => Entry[] {
  if (!strength) return entries;
  // Read once, because `entries` may make them anew at every call.
  const perLog = new Map(trainings.map((log) => [log, entries(log)]));
  // One row per training, as Forge has it: a lighter second entry on its own would be taken for a weight per hand.
  const byKey = new Map<string, { date: string; sets: SetLog[]; totalSource?: true; first: Entry }[]>();
  for (const log of trainings) {
    const inLog = new Map<string, { date: string; sets: SetLog[]; totalSource?: true; first: Entry }>();
    for (const entry of perLog.get(log) ?? []) {
      if (entry.exercise?.resistance !== 'dumbbell') continue;
      const row = inLog.get(entry.key);
      if (row) row.sets = [...row.sets, ...entry.sets];
      else inLog.set(entry.key, { date: log.completedDate, sets: entry.sets, ...(entry.totalSource ? { totalSource: true as const } : {}), first: entry });
    }
    for (const [key, row] of inLog) {
      const rows = byKey.get(key);
      if (rows) rows.push(row);
      else byKey.set(key, [row]);
    }
    perLog.set(log, (perLog.get(log) ?? []).filter((e) => !inLog.has(e.key) || inLog.get(e.key)?.first === e));
  }
  const read = new Map<Entry, Entry>();
  for (const rows of byKey.values()) {
    for (const row of onDumbbellBasis(rows[0].first.exercise, strength, rows)) read.set(row.first, { ...row.first, sets: row.sets });
  }
  return (log) => (perLog.get(log) ?? []).map((e) => read.get(e) ?? e);
}

// The same for trainings that were already chosen, with the exercises per log from a cache of the caller.
function progressOf(trainings: readonly Log[], entries: (log: Log) => Entry[]): ExerciseProgress[] {
  const map = new Map<string, ExerciseProgress>();
  for (const log of trainings) {
    const best = new Map<string, { kg: number; reps: number; entry: Entry }>();
    for (const e of entries(log)) {
      if (e.exercise?.resistance === 'bodyweight' || e.exercise?.resistance === 'assisted_bodyweight') continue;
      for (const s of e.sets) {
        if (!repSet(s) || s.reps < MILESTONE_REPS || typeof s.weightKg !== 'number' || !(s.weightKg > 0)) continue;
        const was = best.get(e.key);
        if (!was || s.weightKg > was.kg || (s.weightKg === was.kg && s.reps > was.reps)) best.set(e.key, { kg: s.weightKg, reps: s.reps, entry: e });
      }
    }
    for (const [key, b] of best) {
      const p = map.get(key) ?? { key, name: b.entry.name, part: b.entry.part, lastKg: b.kg, lastDate: log.completedDate, lastLogId: log.id, sessions: [] };
      p.sessions.push({ log, kg: b.kg, reps: b.reps });
      // The name as the last log calls it.
      p.name = b.entry.name;
      p.lastKg = b.kg;
      p.lastDate = log.completedDate;
      p.lastLogId = log.id;
      map.set(key, p);
    }
  }
  for (const p of map.values()) {
    if (p.sessions.length < PROGRESS_START_SESSIONS) continue;
    const first = p.sessions.slice(0, PROGRESS_START_SESSIONS).map((s) => s.kg).sort((a, b) => a - b);
    p.startKg = first[Math.floor(PROGRESS_START_SESSIONS / 2)];
    p.goalKg = progressGoalKg(p.startKg);
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key));
}

export interface MilestoneInput {
  logs: readonly SessionLog[];
  /** The weighings the app uses (weightsInUse in bodyWeight.ts). */
  weights: readonly WeightEntry[];
  /** From milestoneFigure(resolveFigure(...)): undefined with the fallback. */
  figure: Figure | undefined;
  /** The strength blocks, for the milestone of the first finished Krachtblok. */
  blocks?: readonly { startDate: string; plannedEndDate?: string }[];
  today: string;
  /** How two dumbbells are written down. Absent: every weight counts as it stands in the log. */
  strength?: ResolvedStrengthSettings;
}

/** Everything the logs reach now, as rows. Deterministic: the same input gives the same rows with the same ids. */
export function reachedMilestones(input: MilestoneInput): StrengthMilestoneRow[] {
  const { logs, weights, figure, today } = input;
  const trainings = strengthTrainings(logs, today);
  const rows: StrengthMilestoneRow[] = [];
  // The exercises and the body weight once per training, and not again for every step.
  const entryCache = new Map<Log, Entry[]>();
  const entries = (log: Log): Entry[] => {
    let e = entryCache.get(log);
    if (!e) { e = entriesOf(log); entryCache.set(log, e); }
    return e;
  };

  if (figure) {
    const bodyOn = weightLookup(weights);
    const bodies = trainings.map((log) => bodyOn(log.completedDate));
    for (const lift of LIFT_MILESTONES) {
      for (const step of [1, 2, 3]) {
        const hits = trainings.map((log, i) => liftHit(log, entries(log), lift, figure, step, bodies[i])).filter((h): h is Hit => !!h);
        const second = secondHit(hits);
        if (!second) continue;
        const milestoneId = liftMilestoneId(lift.id, step);
        rows.push({
          id: rowId(milestoneId, figure), milestoneId, clearedDate: second.log.completedDate, sourceSessionLogId: second.log.id,
          ...(second.weightKg !== undefined ? { weightKg: second.weightKg } : {}), reps: second.reps,
          ...(second.bodyKg !== undefined ? { bodyKg: second.bodyKg } : {}), figure,
        });
      }
    }
  }

  for (const count of ENDURANCE_COUNTS) {
    const log = trainings[count - 1];
    if (log) rows.push({ id: `volhouden:${count}`, milestoneId: `volhouden:${count}`, clearedDate: log.completedDate, sourceSessionLogId: log.id });
  }

  const block = firstFinishedBlock(input.blocks ?? [], trainings, today);
  if (block) rows.push({ id: 'volhouden:blok', milestoneId: 'volhouden:blok', clearedDate: block.completedDate, sourceSessionLogId: block.id });

  for (const p of progressOf(trainings, onOneDumbbellBasis(trainings, entries, input.strength))) {
    if (p.startKg === undefined || p.goalKg === undefined) continue;
    const goal = p.goalKg;
    const hits: Hit[] = p.sessions.slice(PROGRESS_START_SESSIONS).filter((s) => s.kg + EPS >= goal).map((s) => ({ log: s.log, weightKg: s.kg, reps: s.reps }));
    const second = secondHit(hits);
    if (!second) continue;
    const milestoneId = progressMilestoneId(p.key);
    rows.push({ id: milestoneId, milestoneId, clearedDate: second.log.completedDate, sourceSessionLogId: second.log.id, weightKg: second.weightKg, reps: second.reps, exerciseKey: p.key, exerciseName: p.name, startKg: p.startKg });
  }

  return rows.sort((a, b) => a.clearedDate.localeCompare(b.clearedDate) || a.id.localeCompare(b.id));
}

// The first block that is over (end date on or before today) and in which you did at least one strength training. The
// row points at the last training in that block.
function firstFinishedBlock(blocks: readonly { startDate: string; plannedEndDate?: string }[], trainings: Log[], today: string): Log | undefined {
  const done = blocks
    .filter((b) => b && typeof b.startDate === 'string' && typeof b.plannedEndDate === 'string' && b.plannedEndDate <= today)
    .sort((a, b) => (a.plannedEndDate ?? '').localeCompare(b.plannedEndDate ?? ''));
  for (const b of done) {
    const inBlock = trainings.filter((t) => t.completedDate >= b.startDate && t.completedDate <= (b.plannedEndDate ?? ''));
    if (inBlock.length > 0) return inBlock[inBlock.length - 1];
  }
  return undefined;
}

/** The rows to add: what is reached now and is not in the list yet. What is there stays. */
export function newMilestoneRows(stored: readonly StrengthMilestoneRow[], input: MilestoneInput): StrengthMilestoneRow[] {
  const have = new Set(stored.map((r) => r.id));
  return reachedMilestones(input).filter((r) => !have.has(r.id));
}

/**
 * Only these rows get a line when the training is finished. Rows that come from old logs, after an import or the
 * first time the app opens, have another log and give no message.
 */
export const milestonesOfLog = (rows: readonly StrengthMilestoneRow[], logId: string): StrengthMilestoneRow[] => rows.filter((r) => r.sourceSessionLogId === logId);

const LIFT_BY_ID = new Map(LIFT_MILESTONES.map((l) => [l.id, l]));

export interface ParsedMilestone {
  kind: 'lift' | 'volhouden' | 'blok' | 'vooruitgang';
  lift?: LiftMilestone;
  step?: number;
  count?: number;
  key?: string;
}

export function parseMilestoneId(id: string): ParsedMilestone | undefined {
  const [kind, a, b] = id.split(':');
  if (kind === 'lift') {
    const lift = LIFT_BY_ID.get(a as LiftMilestone['id']);
    const step = Number(b);
    return lift && [1, 2, 3].includes(step) ? { kind: 'lift', lift, step } : undefined;
  }
  if (kind === 'volhouden') return a === 'blok' ? { kind: 'blok' } : Number.isInteger(Number(a)) && Number(a) > 0 ? { kind: 'volhouden', count: Number(a) } : undefined;
  if (kind === 'vooruitgang' && id.length > 'vooruitgang:'.length) return { kind: 'vooruitgang', key: id.slice('vooruitgang:'.length) };
  return undefined;
}

/** The part of a row: that of its lift, or of the exercise for own progress. Endurance belongs to no part. */
export function partOfRow(row: Pick<StrengthMilestoneRow, 'milestoneId'>): StrengthPart | undefined {
  const p = parseMilestoneId(row.milestoneId);
  if (p?.kind === 'lift') return p.lift?.part;
  if (p?.kind === 'vooruitgang' && p.key) return partOfExerciseId(p.key);
  return undefined;
}

const MONTHS = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];

/** "3 december", with the year when it is not that of today. */
export function milestoneDate(iso: string, today: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${iso.slice(0, 4) === today.slice(0, 4) ? '' : ` ${y}`}`;
}

const kg = (n: number): string => `${formatNumberNL(n, 2)} kg`;
const ratio = (n: number): string => formatNumberNL(n, 2);
const ORDINAL = ['eerste', 'tweede', 'derde'];
// "Keer je gewicht" is only right when the step counted with your real weight: above 113 kg it counts with 113, and
// then the sentence names the step. The row stores the limited weight, so 113 counts as limited.
const ratioHolds = (row: StrengthMilestoneRow): boolean => row.bodyKg !== undefined && row.bodyKg < BODY_KG_MAX;

/** "Squat: 100 kg voor 5, dat is 1,25 keer je gewicht. 3 december." */
export function clearedLine(row: StrengthMilestoneRow, today: string): string {
  const date = milestoneDate(row.clearedDate, today);
  const p = parseMilestoneId(row.milestoneId);
  if (p?.kind === 'lift' && p.lift && p.step && isFigure(row.figure)) {
    const step = p.lift.steps[row.figure][p.step - 1];
    if (p.lift.measure === 'reps') return `${p.lift.label}: ${row.reps ?? step} keer${row.weightKg ? ` met ${kg(row.weightKg)} extra` : ''}. ${date}.`;
    const what = ratioHolds(row) ? `dat is ${ratio(step)} keer je gewicht` : `de ${ORDINAL[p.step - 1]} trede`;
    return `${p.lift.label}: ${kg(row.weightKg ?? 0)} voor ${row.reps ?? MILESTONE_REPS}, ${what}. ${date}.`;
  }
  if (p?.kind === 'volhouden') return `${p.count} krachttrainingen. ${date}.`;
  if (p?.kind === 'blok') return `Je eerste Krachtblok afgemaakt. ${date}.`;
  if (p?.kind === 'vooruitgang') return `${row.exerciseName ?? 'Oefening'}: ${kg(row.weightKg ?? 0)} voor ${row.reps ?? MILESTONE_REPS}. Je begon op ${kg(row.startKg ?? 0)}. ${date}.`;
  return `Mijlpaal. ${date}.`;
}

/** The one line at the end of the training that reached it: "Mijlpaal: 1,25 keer je gewicht op de squat." */
export function doneLine(row: StrengthMilestoneRow): string {
  const p = parseMilestoneId(row.milestoneId);
  if (p?.kind === 'lift' && p.lift && p.step && isFigure(row.figure)) {
    const step = p.lift.steps[row.figure][p.step - 1];
    if (p.lift.measure === 'reps') return `Mijlpaal: ${step} keer ${p.lift.inSentence}.`;
    return ratioHolds(row) ? `Mijlpaal: ${ratio(step)} keer je gewicht op ${p.lift.inSentence}.` : `Mijlpaal: de ${ORDINAL[p.step - 1]} trede op ${p.lift.inSentence}.`;
  }
  if (p?.kind === 'volhouden') return `Mijlpaal: ${p.count} krachttrainingen.`;
  if (p?.kind === 'blok') return 'Mijlpaal: je eerste Krachtblok afgemaakt.';
  if (p?.kind === 'vooruitgang') return `Mijlpaal: een kwart meer op ${row.exerciseName ?? 'deze oefening'} dan bij je start.`;
  return 'Mijlpaal gehaald.';
}

/**
 * "Nog 5 kg voor 5 herhalingen op Leg Press." Undefined when the start is not known yet or the weight is already
 * reached.
 */
export function nextProgressLine(p: ExerciseProgress): string | undefined {
  if (p.goalKg === undefined || p.lastKg + EPS >= p.goalKg) return undefined;
  return `Nog ${kg(p.goalKg - p.lastKg)} voor ${MILESTONE_REPS} herhalingen op ${p.name}.`;
}

/**
 * "Nog 7,5 kg voor 5 herhalingen", with your weight of now and rounded up to 0.5 kg. Undefined without a figure,
 * without a weight (except for pull-ups), or when all steps are reached.
 */
export function nextLiftLine(lift: LiftMilestone, figure: Figure | undefined, bodyKg: number | undefined, rows: readonly StrengthMilestoneRow[], bestKg: number | undefined): string | undefined {
  if (!figure) return undefined;
  const step = [1, 2, 3].find((s) => !rows.some((r) => r.id === rowId(liftMilestoneId(lift.id, s), figure)));
  if (!step) return undefined;
  if (lift.measure === 'reps') return `${lift.label}: ${lift.steps[figure][step - 1]} keer met je eigen gewicht.`;
  if (bodyKg === undefined) return undefined;
  const need = Math.ceil(liftNeedKg(lift, figure, step, bodyKg) * 2 - EPS) / 2;
  const missing = need - (bestKg ?? 0);
  if (bestKg === undefined || missing <= EPS) return `${lift.label}: ${kg(need)} voor ${MILESTONE_REPS} herhalingen.`;
  return `${lift.label}: nog ${kg(missing)} voor ${MILESTONE_REPS} herhalingen.`;
}
