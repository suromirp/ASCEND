// "Dit was eigenlijk" is a layer over a log: `strengthData` never changes (decision 2026-12-01-this-was-actually.md).
// A correction counts only while `entryIndex` still holds `wasExerciseId`. After the sets were replaced it is
// ignored, not removed, so that it can still be undone.
// Never store anything derived through this layer: "Terugzetten" could not remove it. So the course of the training,
// the MacroFactor match and `newSkillStepProgress` read the raw data.

import { exerciseById } from '../../../data/exercises';
import { FAMILY, FAMILY_ONLY } from '../../../data/exerciseFamilies';
import type { Exercise } from '../../../models/exercise';
import type { SessionLog } from '../../../models/training';
import type { ExerciseCorrection, ExerciseSetLog } from '../../../models/sessionMeasures';

type Corrected = Pick<SessionLog, 'strengthData' | 'exerciseCorrections'>;

function validAt(data: readonly ExerciseSetLog[], c: ExerciseCorrection | undefined): Exercise | undefined {
  if (!c || !Number.isInteger(c.entryIndex) || c.entryIndex < 0 || c.entryIndex >= data.length) return undefined;
  const entry = data[c.entryIndex];
  if (!entry || entry.exerciseId !== c.wasExerciseId || c.nowExerciseId === c.wasExerciseId) return undefined;
  return exerciseById(c.nowExerciseId);
}

/**
 * The exercises of a log with the valid corrections applied. Without one it returns the same array, so that memos and
 * keys stay equal.
 */
export function effectiveStrengthData<T extends Corrected>(log: T): T['strengthData'] {
  const data = log.strengthData;
  const list = log.exerciseCorrections;
  if (!Array.isArray(data) || !Array.isArray(list) || list.length === 0) return data;
  let out: ExerciseSetLog[] | undefined;
  for (const c of list) {
    const now = validAt(data, c);
    if (!now) continue;
    out ??= [...data];
    out[c.entryIndex] = { ...data[c.entryIndex], exerciseId: now.id, exerciseName: now.name };
  }
  return out ?? data;
}

/** Returns the same object when no correction counts. */
export function withEffectiveStrength<T extends Corrected>(log: T): T {
  const data = effectiveStrengthData(log);
  return data === log.strengthData ? log : { ...log, strengthData: data };
}

/** Returns the same array when nothing changes. */
export function withEffectiveStrengthAll<T extends Corrected>(logs: readonly T[]): readonly T[] {
  let out: T[] | undefined;
  logs.forEach((log, i) => {
    const next = withEffectiveStrength(log);
    if (next === log) return;
    out ??= [...logs];
    out[i] = next;
  });
  return out ?? logs;
}

/** Goes into keys that decide whether something must be calculated again. */
export function correctionKey(log: Corrected): string {
  const data = log.strengthData;
  if (!Array.isArray(data) || !Array.isArray(log.exerciseCorrections)) return '';
  return log.exerciseCorrections.filter((c) => !!validAt(data, c)).map((c) => `${c.entryIndex}>${c.nowExerciseId}`).join(',');
}

export interface ShownCorrection {
  correction: ExerciseCorrection;
  wasName: string;
  nowName: string;
}

export function shownCorrections(log: Corrected): ShownCorrection[] {
  const data = log.strengthData;
  if (!Array.isArray(data) || !Array.isArray(log.exerciseCorrections)) return [];
  const out: ShownCorrection[] = [];
  for (const c of log.exerciseCorrections) {
    const now = validAt(data, c);
    if (!now) continue;
    const raw = data[c.entryIndex];
    out.push({ correction: c, wasName: exerciseById(raw.exerciseId)?.name ?? raw.exerciseName, nowName: now.name });
  }
  return out.sort((a, b) => a.correction.entryIndex - b.correction.entryIndex);
}

/** Corrections that no longer fit the log. The sheet shows them with "Geldt niet meer" and "Terugzetten". */
export function staleCorrections(log: Corrected): ShownCorrection[] {
  const data = log.strengthData;
  if (!Array.isArray(data) || !Array.isArray(log.exerciseCorrections)) return [];
  const out: ShownCorrection[] = [];
  for (const c of log.exerciseCorrections) {
    if (validAt(data, c)) continue;
    out.push({ correction: c, wasName: exerciseById(c.wasExerciseId)?.name ?? c.wasExerciseId, nowName: exerciseById(c.nowExerciseId)?.name ?? c.nowExerciseId });
  }
  return out.sort((a, b) => a.correction.entryIndex - b.correction.entryIndex);
}

/**
 * Replaces an earlier correction of the same entry. Undefined when it is not possible, also when the choice is what
 * the log itself says: that is an undo.
 */
export function correctExercise(log: SessionLog, entryIndex: number, nowExerciseId: string, at: string): SessionLog | undefined {
  const data = log.strengthData;
  if (!Array.isArray(data) || !Number.isInteger(entryIndex) || entryIndex < 0 || entryIndex >= data.length) return undefined;
  const entry = data[entryIndex];
  if (!entry || typeof entry.exerciseId !== 'string' || entry.exerciseId === '' || entry.exerciseId === nowExerciseId) return undefined;
  if (!exerciseById(nowExerciseId)) return undefined;
  const others = (log.exerciseCorrections ?? []).filter((c) => c.entryIndex !== entryIndex);
  const correction: ExerciseCorrection = { entryIndex, wasExerciseId: entry.exerciseId, nowExerciseId, at };
  return { ...log, exerciseCorrections: [...others, correction].sort((a, b) => a.entryIndex - b.entryIndex) };
}

/**
 * Removes exactly this correction. Without any left the field goes too, as in a log that never had one. Undefined
 * when it is not there.
 */
export function undoExerciseCorrection(log: SessionLog, entryIndex: number, at: string): SessionLog | undefined {
  const list = log.exerciseCorrections ?? [];
  const rest = list.filter((c) => !(c.entryIndex === entryIndex && c.at === at));
  if (rest.length === list.length) return undefined;
  const next: SessionLog = { ...log };
  if (rest.length > 0) next.exerciseCorrections = rest;
  else delete next.exerciseCorrections;
  return next;
}

/**
 * The same movement first, then the rest. A ladder step (FAMILY_ONLY) stays inside its own family, as when swapping
 * in Forge.
 */
export function correctionChoices(exerciseId: string, all: readonly Exercise[]): { family: Exercise[]; rest: Exercise[] } {
  const family = FAMILY.get(exerciseId);
  const same = all.filter((e) => e.id !== exerciseId && family !== undefined && FAMILY.get(e.id) === family);
  const sameIds = new Set(same.map((e) => e.id));
  const rest = all.filter((e) => e.id !== exerciseId && !sameIds.has(e.id) && !FAMILY_ONLY.has(e.id) && !FAMILY_ONLY.has(exerciseId));
  return { family: same, rest };
}

/** For code that reads raw on purpose but gets its logs from others. */
export function withoutCorrections<T extends Corrected>(log: T): T {
  if (!log || !('exerciseCorrections' in log)) return log;
  const next = { ...log };
  delete next.exerciseCorrections;
  return next;
}
