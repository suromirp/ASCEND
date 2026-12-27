import { MAX_ZONE_ANSWERS, type ZoneAnswer } from '../../models/zoneAnswer';
import type { TestJudgment } from '../../models/testJudgment';
import { isUsableBestEffort } from '../../engine/running/bestEffort';
import { cleanForgeLog } from '../../engine/forge/session/forgeLog/cleanForgeLog';
import { validLinkedLater } from '../../engine/week/missedTraining';
import { capTestJudgments } from '../../engine/running/testJudgment';
import type { SessionLog } from '../../models/training';
import { SET_BANDS, type BestEffort, type ExerciseSetLog, type ManualMeasured, type ManualStrength, type MeasuredField, type MetricSource, type SetBand, type SetLog } from '../../models/sessionMeasures';
import { isObj, ISO_DAY } from './migrationsShared';

// Reads `SessionLog.manualMeasured`: the numbers made by hand that the watch replaced, for putting them back. A
// damaged field is dropped as a whole and the log keeps the rest, because putting back from damaged values writes
// nonsense into the log.
const MEASURED_KEYS: MeasuredField[] = ['durationMinutes', 'distanceKm', 'elevationGainM', 'elevationLossM', 'avgHeartRate', 'maxHeartRate', 'cadence', 'estimatedElevation'];

export function migrateManualMeasured(raw: unknown): ManualMeasured | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const m = raw as Record<string, unknown>;
  const strength = migrateManualStrength(m.strength);
  if (m.strength !== undefined && !strength) return undefined;
  // A takeover of strength data has no block; every other one has.
  if (typeof m.at !== 'string' || (!strength && m.block !== 'cardioData' && m.block !== 'outdoorData')) return undefined;
  if (m.block !== undefined && m.block !== 'cardioData' && m.block !== 'outdoorData') return undefined;
  if (typeof m.values !== 'object' || m.values === null || Array.isArray(m.values)) return undefined;
  const values: ManualMeasured['values'] = {};
  for (const [key, value] of Object.entries(m.values as Record<string, unknown>)) {
    if (!MEASURED_KEYS.includes(key as MeasuredField)) return undefined;
    const numeric = key !== 'estimatedElevation';
    if (value === null || (numeric ? typeof value === 'number' && Number.isFinite(value) : typeof value === 'boolean')) values[key as MeasuredField] = value as number | boolean | null;
    else return undefined;
  }
  const ids = m.clearedProgressIds;
  return {
    at: m.at,
    values,
    ...(m.block === 'cardioData' || m.block === 'outdoorData' ? { block: m.block } : {}),
    ...(m.blockAdded === true ? { blockAdded: true as const } : {}),
    ...(typeof m.blockSource === 'string' ? { blockSource: m.blockSource as ManualMeasured['blockSource'] } : {}),
    ...(Array.isArray(ids) && ids.every((i) => typeof i === 'string') && ids.length > 0 ? { clearedProgressIds: ids as string[] } : {}),
    ...(strength ? { strength } : {}),
  };
}

const isExerciseSets = (v: unknown): v is NonNullable<SessionLog['strengthData']> =>
  Array.isArray(v) &&
  v.every(
    (e) =>
      typeof e === 'object' && e !== null && typeof (e as { exerciseId?: unknown }).exerciseId === 'string' &&
      typeof (e as { exerciseName?: unknown }).exerciseName === 'string' && Array.isArray((e as { sets?: unknown }).sets),
  );

// The strength part of a takeover by MacroFactor. Undefined when it is damaged.
function migrateManualStrength(raw: unknown): ManualStrength | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const s = raw as Record<string, unknown>;
  if (typeof s.workoutId !== 'string') return undefined;
  const out: ManualStrength = { workoutId: s.workoutId };
  if ('strengthData' in s) {
    if (s.strengthData !== null && !isExerciseSets(s.strengthData)) return undefined;
    out.strengthData = s.strengthData;
  }
  if ('strengthRir' in s) {
    if (s.strengthRir !== null && !(typeof s.strengthRir === 'number' && Number.isFinite(s.strengthRir))) return undefined;
    out.strengthRir = s.strengthRir;
  }
  if (s.tied !== undefined) {
    const t = s.tied as { source?: unknown } | null;
    if (typeof t !== 'object' || t === null || typeof t.source !== 'string') return undefined;
    out.tied = { source: t.source as MetricSource };
  }
  return out;
}

// Keeps `manualMeasured` only when it is whole.
export function migrateLogManualMeasured(log: SessionLog): SessionLog {
  if (!('manualMeasured' in log)) return log;
  const valid = migrateManualMeasured((log as { manualMeasured?: unknown }).manualMeasured);
  const { manualMeasured: _damaged, ...rest } = log;
  void _damaged;
  return valid ? { ...rest, manualMeasured: valid } : rest;
}

// `gymProfileId` stays only as a text of at most 60 characters that is not empty, so that a damaged one cannot make a
// training silently drop out of every gym.
export function migrateLogGymProfile(log: SessionLog): SessionLog {
  if (!('gymProfileId' in log)) return log;
  const raw = (log as { gymProfileId?: unknown }).gymProfileId;
  if (typeof raw === 'string' && raw.trim() !== '' && raw.length <= 60) return log;
  const { gymProfileId: _damaged, ...rest } = log;
  void _damaged;
  return rest;
}

// `fileDurationMinutes`, the duration a MacroFactor file gave when you changed it yourself, stays only as a finite
// number above zero.
export function migrateLogFileDuration(log: SessionLog): SessionLog {
  if (!('fileDurationMinutes' in log)) return log;
  const raw = (log as { fileDurationMinutes?: unknown }).fileDurationMinutes;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return log;
  const { fileDurationMinutes: _damaged, ...rest } = log;
  void _damaged;
  return rest;
}

// `linkedLater`, the moment a log was tied to a planned training after your "Akkoord", stays only as a whole moment.
// The log and its link stay either way.
export function migrateLogLinkedLater(log: SessionLog): SessionLog {
  if (!('linkedLater' in log)) return log;
  if (validLinkedLater((log as { linkedLater?: unknown }).linkedLater)) return log;
  const { linkedLater: _damaged, ...rest } = log;
  void _damaged;
  return rest;
}

// Reads `exerciseCorrections`, the layer "Dit was eigenlijk" over the strength data, line by line. A line stays when
// it is whole; a damaged one, or a second one for the same place, is dropped. The field goes when nothing is left,
// the log always stays.
const MAX_CORRECTION_ID = 120;
const isCorrectionId = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= MAX_CORRECTION_ID;
export function migrateLogExerciseCorrections(log: SessionLog): SessionLog {
  if (!('exerciseCorrections' in log)) return log;
  const raw = (log as { exerciseCorrections?: unknown }).exerciseCorrections;
  const kept: NonNullable<SessionLog['exerciseCorrections']> = [];
  const seen = new Set<number>();
  let changed = !Array.isArray(raw);
  for (const c of Array.isArray(raw) ? raw : []) {
    const ok = isObj(c) && Number.isInteger(c.entryIndex) && (c.entryIndex as number) >= 0 && !seen.has(c.entryIndex as number)
      && isCorrectionId(c.wasExerciseId) && isCorrectionId(c.nowExerciseId) && c.wasExerciseId !== c.nowExerciseId
      && typeof c.at === 'string' && c.at.length <= 40 && !Number.isNaN(Date.parse(c.at));
    if (!ok) {
      changed = true;
      continue;
    }
    seen.add(c.entryIndex as number);
    const whole = { entryIndex: c.entryIndex as number, wasExerciseId: c.wasExerciseId as string, nowExerciseId: c.nowExerciseId as string, at: c.at as string };
    if (Object.keys(c).length !== 4) changed = true;
    kept.push(whole);
  }
  if (!changed && kept.length > 0) return log;
  const { exerciseCorrections: _old, ...rest } = log;
  void _old;
  return kept.length > 0 ? { ...rest, exerciseCorrections: kept } : rest;
}

// Reads `gymCorrection`, the layer "Sportschool wijzigen" over `gymProfileId`. It stays only when it is whole and
// really changes something; otherwise only the field goes.
export function migrateLogGymCorrection(log: SessionLog): SessionLog {
  if (!('gymCorrection' in log)) return log;
  const c = (log as { gymCorrection?: unknown }).gymCorrection;
  const gym = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= 60;
  const ok = isObj(c) && gym(c.nowGymProfileId) && (c.wasGymProfileId === undefined || gym(c.wasGymProfileId)) && c.wasGymProfileId !== c.nowGymProfileId
    && typeof c.at === 'string' && c.at.length <= 40 && !Number.isNaN(Date.parse(c.at));
  if (ok) {
    const whole = { ...(c.wasGymProfileId !== undefined ? { wasGymProfileId: c.wasGymProfileId as string } : {}), nowGymProfileId: c.nowGymProfileId as string, at: c.at as string };
    if (Object.keys(c).length === Object.keys(whole).length) return log;
    return { ...log, gymCorrection: whole };
  }
  const { gymCorrection: _damaged, ...rest } = log;
  void _damaged;
  return rest;
}

// Reads `dayCorrection`, the day from before "Dag wijzigen". A damaged one, or one that changes nothing, loses only the
// field: the training stays on the day it has.
export function migrateLogDayCorrection(log: SessionLog): SessionLog {
  if (!('dayCorrection' in log)) return log;
  const c = (log as { dayCorrection?: unknown }).dayCorrection;
  const moment = (v: unknown): v is string => typeof v === 'string' && v.length <= 40 && v.includes('T') && !Number.isNaN(Date.parse(v));
  const { dayCorrection: _raw, ...rest } = log;
  void _raw;
  if (!isObj(c) || typeof c.wasDate !== 'string' || !ISO_DAY.test(c.wasDate) || c.wasDate === log.completedDate || !moment(c.wasAt) || !moment(c.at)) return rest;
  return { ...rest, dayCorrection: { wasDate: c.wasDate, wasAt: c.wasAt, at: c.at } };
}

// Reads `valueCorrection`, the duration and rating from before a correction. Putting back from damaged values writes
// nonsense into the log, so a damaged one loses the whole field: the log keeps the numbers it has.
export function migrateLogValueCorrection(log: SessionLog): SessionLog {
  if (!('valueCorrection' in log)) return log;
  const c = (log as { valueCorrection?: unknown }).valueCorrection;
  const { valueCorrection: _raw, ...rest } = log;
  void _raw;
  const minutes = (v: unknown): v is number | undefined => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= 0);
  const rating = (v: unknown): v is number | null | undefined => v === undefined || v === null || (typeof v === 'number' && v >= 1 && v <= 10);
  if (!isObj(c) || !minutes(c.wasDurationMinutes) || !minutes(c.wasBlockMinutes) || !rating(c.wasRpe) || (c.wasDurationMinutes === undefined && c.wasRpe === undefined)) return rest;
  if (typeof c.at !== 'string' || c.at.length > 40 || Number.isNaN(Date.parse(c.at))) return rest;
  return {
    ...rest,
    valueCorrection: {
      at: c.at,
      ...(c.wasDurationMinutes !== undefined ? { wasDurationMinutes: c.wasDurationMinutes } : {}),
      ...(c.wasDurationMinutes !== undefined && c.wasBlockMinutes !== undefined ? { wasBlockMinutes: c.wasBlockMinutes } : {}),
      ...(c.wasRpe !== undefined ? { wasRpe: c.wasRpe } : {}),
      ...(typeof c.wasRpe === 'number' && c.wasRpeAssumed === true ? { wasRpeAssumed: true as const } : {}),
    },
  };
}

// Reads `forgeLog`, the course of a strength training, event by event: a damaged event is dropped, and a log with
// nothing left loses only the field, never the training.
export function migrateLogForgeLog(log: SessionLog): SessionLog {
  if (!('forgeLog' in log)) return log;
  const clean = cleanForgeLog((log as { forgeLog?: unknown }).forgeLog);
  const { forgeLog: _raw, ...rest } = log;
  void _raw;
  return clean ? { ...rest, forgeLog: clean } : rest;
}

// Reads `leftOut`, the exercises you did not do. A damaged one is dropped, and with nothing left only the field goes.
export function migrateLogLeftOut(log: SessionLog): SessionLog {
  if (!('leftOut' in log)) return log;
  const raw = (log as { leftOut?: unknown }).leftOut;
  const text = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= 120;
  const kept = (Array.isArray(raw) ? raw : []).flatMap((x) => (isObj(x) && text(x.slot) && text(x.name) ? [{ slot: x.slot, name: x.name }] : [])).slice(0, 40);
  const { leftOut: _raw, ...rest } = log;
  void _raw;
  return kept.length > 0 ? { ...rest, leftOut: kept } : rest;
}

// Reads `bestEffort`, the fastest unbroken 5 km of a test run. A damaged one is dropped and the log keeps the rest:
// without it the whole log counts.
export function migrateLogBestEffort(log: SessionLog): SessionLog {
  let out = log;
  if ('bestEffortTried' in out) {
    const tried = (out as { bestEffortTried?: unknown }).bestEffortTried;
    if (typeof tried !== 'string' || tried.length === 0 || tried.length > 40) {
      const { bestEffortTried: _t, ...rest } = out;
      void _t;
      out = rest;
    }
  }
  const rereadRaw = (out as { bestEffortReread?: unknown }).bestEffortReread;
  if ('bestEffortReread' in out) {
    const cand = isUsableBestEffort(rereadRaw) ? sanitizeBestEffort(rereadRaw) : undefined;
    // A candidate always has version 2 or higher and is never accepted yet; anything else is dropped.
    if (cand && cand.v !== undefined) {
      delete cand.accepted;
      out = { ...out, bestEffortReread: cand };
    } else {
      const { bestEffortReread: _r, ...rest } = out;
      void _r;
      out = rest;
    }
  }
  if (!('bestEffort' in out)) return out;
  const raw = (out as { bestEffort?: unknown }).bestEffort;
  if (isUsableBestEffort(raw)) return { ...out, bestEffort: sanitizeBestEffort(raw) };
  const { bestEffort: _damaged, ...rest } = out;
  void _damaged;
  return rest;
}

function sanitizeBestEffort(r: BestEffort): BestEffort {
  const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const kept: BestEffort = { km: r.km, minutes: r.minutes };
  if (fin(r.wholeKm) && fin(r.wholeMinutes)) {
    kept.wholeKm = r.wholeKm;
    kept.wholeMinutes = r.wholeMinutes;
  }
  if (r.accepted === true) kept.accepted = true;
  if (typeof r.v === 'number' && Number.isInteger(r.v) && r.v >= 2 && r.v <= 99) kept.v = r.v;
  const small = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
  if (small(r.stops, 500) && small(r.stoppedSec, 36000)) {
    kept.stops = Math.round(r.stops);
    kept.stoppedSec = Math.round(r.stoppedSec);
  }
  if (fin(r.prevMinutes) && r.prevMinutes < 1000) kept.prevMinutes = r.prevMinutes;
  return kept;
}

export function migrateTestJudgments(raw: unknown): { list: TestJudgment[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const byLog = new Map<string, TestJudgment>();
  let skipped = 0;
  for (const item of raw) {
    if (!isObj(item) || typeof item.logId !== 'string' || item.logId.trim() === '' || item.logId.length > 80 || (item.verdict !== 'counts' && item.verdict !== 'ignore')) {
      skipped++;
      continue;
    }
    const date = typeof item.date === 'string' && ISO_DAY.test(item.date.slice(0, 10)) ? item.date.slice(0, 10) : undefined;
    if (!date) {
      skipped++;
      continue;
    }
    byLog.set(item.logId, { logId: item.logId, verdict: item.verdict, date });
  }
  return { list: capTestJudgments([...byLog.values()]), skipped };
}

// Reads `settings.zoneAnswers`, your answer per test to the proposal for the threshold heart rate. No key leaves the
// answers on the device alone. A damaged answer is dropped and counted; a wrong `lthrFrom` loses only itself.
export function migrateZoneAnswers(raw: unknown): { list: ZoneAnswer[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const hr = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 100 && n <= 220;
  const byLog = new Map<string, ZoneAnswer>();
  let skipped = 0;
  for (const item of raw) {
    const date = isObj(item) && typeof item.date === 'string' && ISO_DAY.test(item.date.slice(0, 10)) ? item.date.slice(0, 10) : undefined;
    if (!isObj(item) || typeof item.logId !== 'string' || item.logId.trim() === '' || item.logId.length > 80 || (item.answer !== 'accepted' && item.answer !== 'declined') || !hr(item.lthrTo) || !date) {
      skipped++;
      continue;
    }
    // One answer per test and number; the last one counts.
    const key = `${item.logId}|${Math.round(item.lthrTo)}`;
    byLog.delete(key);
    byLog.set(key, { logId: item.logId, answer: item.answer, date, ...(hr(item.lthrFrom) ? { lthrFrom: Math.round(item.lthrFrom) } : {}), lthrTo: Math.round(item.lthrTo) });
  }
  return { list: [...byLog.values()].slice(-MAX_ZONE_ANSWERS), skipped };
}

// Reads `settings.strapWorn`, the ids of the tests for which you said that you wore the strap. Doubles go, a wrong
// item is dropped and counted, and the last MAX_ZONE_ANSWERS stay.
export function migrateStrapWorn(raw: unknown): { list: string[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { list: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { list: undefined, skipped: 1 };
  const seen = new Set<string>();
  let skipped = 0;
  for (const item of raw) {
    if (typeof item !== 'string' || item.trim() === '' || item.length > 80) {
      skipped++;
      continue;
    }
    seen.delete(item);
    seen.add(item);
  }
  return { list: [...seen].slice(-MAX_ZONE_ANSWERS), skipped };
}

// Reads `rir`, `kind` and `rirAssumed` of a set. A damaged one loses only that field and the set keeps its reps and
// weight. `rirAssumed` says that the reps in reserve are the aim of the plan and not measured, so it is only kept
// next to a valid `rir`.
function migrateSetLog(raw: SetLog): SetLog {
  if (typeof raw !== 'object' || raw === null || (!('rir' in raw) && !('kind' in raw) && !('rirAssumed' in raw))) return raw;
  const { rir, kind, rirAssumed, ...rest } = raw as SetLog;
  const out: SetLog = rest;
  if (typeof rir === 'number' && Number.isFinite(rir) && rir >= 0 && rir <= 10) out.rir = rir;
  if (kind === 'warmup' || kind === 'work') out.kind = kind;
  if (rirAssumed === true && out.rir !== undefined) out.rirAssumed = true;
  return out;
}

function migrateExerciseSets(data: ExerciseSetLog[] | null | undefined): ExerciseSetLog[] | null | undefined {
  if (!Array.isArray(data)) return data;
  let changed = false;
  const next = data.map((e) => {
    if (!e || !Array.isArray(e.sets)) return e;
    const sets = e.sets.map(migrateSetLog);
    if (sets.every((s, i) => s === e.sets[i])) return e;
    changed = true;
    return { ...e, sets };
  });
  return changed ? next : data;
}

// `SetLog.at`, the time a set was ticked, stays only as a valid ISO time; the set keeps its reps and weight.
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?$/;
export function migrateLogSetTimes(log: SessionLog): SessionLog {
  let next = log;
  const data = cleanSetTimes(log.strengthData);
  if (data !== log.strengthData) next = { ...next, strengthData: data };
  // The sets kept for putting back are read the same way.
  const kept = log.manualMeasured?.strength?.strengthData;
  const keptNext = cleanSetTimes(kept);
  if (keptNext !== kept && log.manualMeasured?.strength) {
    next = { ...next, manualMeasured: { ...log.manualMeasured, strength: { ...log.manualMeasured.strength, strengthData: keptNext } } };
  }
  return next;
}

function cleanSetTimes<T extends ExerciseSetLog[] | null | undefined>(data: T): T {
  if (!Array.isArray(data)) return data;
  let changed = false;
  const next = data.map((e) => {
    if (!e || !Array.isArray(e.sets)) return e;
    const sets = e.sets.map((s) => {
      if (!s || typeof s !== 'object' || !('at' in s)) return s;
      const at = (s as { at?: unknown }).at;
      if (typeof at === 'string' && ISO_TIME.test(at) && Number.isFinite(Date.parse(at))) return s;
      const { at: _bad, ...rest } = s;
      void _bad;
      changed = true;
      return rest as SetLog;
    });
    return sets.every((s, i) => s === e.sets[i]) ? e : { ...e, sets };
  });
  return (changed ? next : data) as T;
}

// Reads what Forge asked for a set: `repsAsked`, `weightKgAsked`, `rirAsked`, `forgeKg` (the weight Forge put in the
// row after an adjustment) and `measure` (the mark of the measuring set). An older file has none of them, or only next
// to `rirAssumed`, and reads as before. Only a valid value stays; the set keeps its reps and weight.
const okAskedReps = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 100;
const okAskedKg = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1000;
const okAskedRir = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 10;

function cleanSetAsked<T extends ExerciseSetLog[] | null | undefined>(data: T): T {
  if (!Array.isArray(data)) return data;
  let changed = false;
  const next = data.map((e) => {
    if (!e || !Array.isArray(e.sets)) return e;
    const sets = e.sets.map((s) => {
      if (!s || typeof s !== 'object' || (!('repsAsked' in s) && !('weightKgAsked' in s) && !('forgeKg' in s) && !('rirAsked' in s) && !('measure' in s))) return s;
      const repsOk = !('repsAsked' in s) || okAskedReps(s.repsAsked);
      const kgOk = !('weightKgAsked' in s) || okAskedKg(s.weightKgAsked);
      const forgeOk = !('forgeKg' in s) || okAskedKg(s.forgeKg);
      const rirOk = !('rirAsked' in s) || okAskedRir(s.rirAsked);
      const measureOk = !('measure' in s) || s.measure === true;
      if (repsOk && kgOk && forgeOk && rirOk && measureOk) return s;
      const { repsAsked, weightKgAsked, forgeKg, rirAsked, measure, ...rest } = s;
      changed = true;
      return { ...rest, ...(okAskedReps(repsAsked) ? { repsAsked } : {}), ...(okAskedKg(weightKgAsked) ? { weightKgAsked } : {}), ...(okAskedKg(forgeKg) ? { forgeKg } : {}), ...(okAskedRir(rirAsked) ? { rirAsked } : {}), ...(measure === true ? { measure } : {}) } as SetLog;
    });
    return sets.every((s, i) => s === e.sets[i]) ? e : { ...e, sets };
  });
  return (changed ? next : data) as T;
}

export function migrateLogSetAsked(log: SessionLog): SessionLog {
  let next = log;
  const data = cleanSetAsked(log.strengthData);
  if (data !== log.strengthData) next = { ...next, strengthData: data };
  const kept = log.manualMeasured?.strength?.strengthData;
  const keptNext = cleanSetAsked(kept);
  if (keptNext !== kept && log.manualMeasured?.strength) {
    next = { ...next, manualMeasured: { ...log.manualMeasured, strength: { ...log.manualMeasured.strength, strengthData: keptNext } } };
  }
  return next;
}

// `SetLog.rowId`, the row in Forge a set came from, ties an event to the right set. An older file does not have it
// and matches by number. Only a short text stays.
const okRowId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 80;

function cleanSetRow<T extends ExerciseSetLog[] | null | undefined>(data: T): T {
  if (!Array.isArray(data)) return data;
  let changed = false;
  const next = data.map((e) => {
    if (!e || !Array.isArray(e.sets)) return e;
    const sets = e.sets.map((s) => {
      if (!s || typeof s !== 'object' || !('rowId' in s) || okRowId(s.rowId)) return s;
      const { rowId: _bad, ...rest } = s;
      void _bad;
      changed = true;
      return rest as SetLog;
    });
    return sets.every((s, i) => s === e.sets[i]) ? e : { ...e, sets };
  });
  return (changed ? next : data) as T;
}

export function migrateLogSetRow(log: SessionLog): SessionLog {
  let next = log;
  const data = cleanSetRow(log.strengthData);
  if (data !== log.strengthData) next = { ...next, strengthData: data };
  const kept = log.manualMeasured?.strength?.strengthData;
  const keptNext = cleanSetRow(kept);
  if (keptNext !== kept && log.manualMeasured?.strength) {
    next = { ...next, manualMeasured: { ...log.manualMeasured, strength: { ...log.manualMeasured.strength, strengthData: keptNext } } };
  }
  return next;
}

// `SetLog.superset`, the exercise a set was done in turns with. An older file does not have it and reads as an ordinary
// set. Only a short text stays.
function cleanSetSuperset<T extends ExerciseSetLog[] | null | undefined>(data: T): T {
  if (!Array.isArray(data)) return data;
  let changed = false;
  const next = data.map((e) => {
    if (!e || !Array.isArray(e.sets)) return e;
    const sets = e.sets.map((s) => {
      if (!s || typeof s !== 'object' || !('superset' in s) || okRowId(s.superset)) return s;
      const { superset: _bad, ...rest } = s;
      void _bad;
      changed = true;
      return rest as SetLog;
    });
    return sets.every((s, i) => s === e.sets[i]) ? e : { ...e, sets };
  });
  return (changed ? next : data) as T;
}

export function migrateLogSetSuperset(log: SessionLog): SessionLog {
  let next = log;
  const data = cleanSetSuperset(log.strengthData);
  if (data !== log.strengthData) next = { ...next, strengthData: data };
  const kept = log.manualMeasured?.strength?.strengthData;
  const keptNext = cleanSetSuperset(kept);
  if (keptNext !== kept && log.manualMeasured?.strength) {
    next = { ...next, manualMeasured: { ...log.manualMeasured, strength: { ...log.manualMeasured.strength, strengthData: keptNext } } };
  }
  return next;
}

// Reads `seconds`, `band` and `clean` of a set of calisthenics. Only a valid value stays; the set keeps its reps and
// weight.
const okSeconds = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 3600;
const okBand = (b: unknown): b is SetBand => typeof b === 'string' && (SET_BANDS as readonly string[]).includes(b);
const okClean = (c: unknown): c is boolean => typeof c === 'boolean';

function cleanSetSkill<T extends ExerciseSetLog[] | null | undefined>(data: T): T {
  if (!Array.isArray(data)) return data;
  let changed = false;
  const next = data.map((e) => {
    if (!e || !Array.isArray(e.sets)) return e;
    const sets = e.sets.map((s) => {
      if (!s || typeof s !== 'object' || (!('seconds' in s) && !('band' in s) && !('clean' in s))) return s;
      const secondsOk = !('seconds' in s) || okSeconds(s.seconds);
      const bandOk = !('band' in s) || okBand(s.band);
      const cleanOk = !('clean' in s) || okClean(s.clean);
      if (secondsOk && bandOk && cleanOk) return s;
      const { seconds, band, clean, ...rest } = s;
      changed = true;
      return { ...rest, ...(okSeconds(seconds) ? { seconds } : {}), ...(okBand(band) ? { band } : {}), ...(okClean(clean) ? { clean } : {}) } as SetLog;
    });
    return sets.every((s, i) => s === e.sets[i]) ? e : { ...e, sets };
  });
  return (changed ? next : data) as T;
}

export function migrateLogSetSkill(log: SessionLog): SessionLog {
  let next = log;
  const data = cleanSetSkill(log.strengthData);
  if (data !== log.strengthData) next = { ...next, strengthData: data };
  const kept = log.manualMeasured?.strength?.strengthData;
  const keptNext = cleanSetSkill(kept);
  if (keptNext !== kept && log.manualMeasured?.strength) {
    next = { ...next, manualMeasured: { ...log.manualMeasured, strength: { ...log.manualMeasured.strength, strengthData: keptNext } } };
  }
  return next;
}

// Reads every set of a log, also the ones kept for putting back in `manualMeasured.strength`.
export function migrateLogSets(log: SessionLog): SessionLog {
  let next = log;
  const data = migrateExerciseSets(log.strengthData);
  if (data !== log.strengthData) next = { ...next, strengthData: data as ExerciseSetLog[] };
  const kept = log.manualMeasured?.strength?.strengthData;
  const keptNext = migrateExerciseSets(kept);
  if (keptNext !== kept && log.manualMeasured?.strength) {
    next = { ...next, manualMeasured: { ...log.manualMeasured, strength: { ...log.manualMeasured.strength, strengthData: keptNext } } };
  }
  return next;
}
