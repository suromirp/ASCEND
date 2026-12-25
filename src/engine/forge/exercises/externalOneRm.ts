// A 1RM that another source reports is shown beside our own estimate, never mixed with it or averaged.

import type { ExternalOneRm, OneRmReading } from '../../../models/metrics';
import type { MetricSource } from '../../../models/sessionMeasures';
import { exerciseKey } from '../program/strengthHistory';

/**
 * The key Forge uses for an exercise. Worked out at every read, so a stored series follows changes in the exercise
 * list.
 */
export const externalKey = (exerciseName: string): string => exerciseKey('', exerciseName).key;

const byDate = (a: OneRmReading, b: OneRmReading) => a.date.localeCompare(b.date);

function mergePoints(base: OneRmReading[], over: OneRmReading[]): OneRmReading[] {
  const days = new Map<string, number>(base.map((p) => [p.date, p.kg]));
  for (const p of over) days.set(p.date, p.kg);
  return [...days].map(([date, kg]) => ({ date, kg })).sort(byDate);
}

/**
 * On a day both have, `incoming` wins. A day only the stored series has is kept, so an export over a shorter period
 * never takes history away.
 */
export function mergeExternalOneRm(stored: ExternalOneRm[] | undefined, incoming: ExternalOneRm[]): ExternalOneRm[] {
  const out = new Map<string, ExternalOneRm>();
  const slot = (s: ExternalOneRm) => `${s.source}|${externalKey(s.exerciseName)}`;
  for (const s of stored ?? []) {
    const id = slot(s);
    const known = out.get(id);
    out.set(id, known ? { ...known, points: mergePoints(known.points, s.points) } : { ...s, points: [...s.points].sort(byDate) });
  }
  for (const s of incoming) {
    const id = slot(s);
    const known = out.get(id);
    // The name of the newest file is the one kept.
    out.set(id, known ? { ...s, points: mergePoints(known.points, s.points) } : { ...s, points: [...s.points].sort(byDate) });
  }
  return [...out.values()];
}

export function countNewReadings(stored: ExternalOneRm[] | undefined, incoming: ExternalOneRm[]): { exercises: number; added: number } {
  const known = new Map<string, Set<string>>();
  for (const s of stored ?? []) {
    const id = `${s.source}|${externalKey(s.exerciseName)}`;
    known.set(id, new Set([...(known.get(id) ?? []), ...s.points.map((p) => p.date)]));
  }
  let added = 0;
  const exercises = new Set<string>();
  for (const s of incoming) {
    const id = `${s.source}|${externalKey(s.exerciseName)}`;
    const have = known.get(id);
    const fresh = s.points.filter((p) => !have?.has(p.date)).length;
    if (fresh > 0) {
      added += fresh;
      exercises.add(id);
    }
  }
  return { exercises: exercises.size, added };
}

/** The readings of one source per exercise key, oldest first. */
export function externalOneRmByKey(stored: ExternalOneRm[] | undefined, source: MetricSource = 'macrofactor'): Map<string, OneRmReading[]> {
  const out = new Map<string, OneRmReading[]>();
  for (const s of stored ?? []) {
    if (s.source !== source) continue;
    const key = externalKey(s.exerciseName);
    out.set(key, mergePoints(out.get(key) ?? [], s.points));
  }
  return out;
}

export const latestReading = (points: OneRmReading[] | undefined): OneRmReading | undefined => points?.[points.length - 1];
