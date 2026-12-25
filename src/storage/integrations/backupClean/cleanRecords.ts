// Checks every record of a backup before it can reach storage. A record that ASCEND cannot use is dropped and counted
// in `skipped`, never written.

import type { PlannedSession } from '../../../models/training';
import { validCatchUp } from '../../../engine/week/catchUp';
import { validForgeAdd, validMergedInto } from '../../../engine/history/sessionMerge';
import { stableJson } from '../../../engine/planning/weeklyPrescriptionDiff';
import { isRecord } from '../../../utils/guards';

// A file can be edited by hand, cut off or come from somewhere else. One broken log can crash a screen for good, so
// every record is checked for the fields the app relies on.
const DATE_RE = /^\d{4}-\d{2}-\d{2}/;
export const hasId = (v: unknown): v is Record<string, unknown> & { id: string } => isRecord(v) && typeof v.id === 'string' && v.id.length > 0;
export const isDate = (v: unknown): boolean => typeof v === 'string' && DATE_RE.test(v);

type Kind = 'text' | 'number' | 'list' | 'rows' | 'record';
const isKind = (v: unknown, kind: Kind): boolean =>
  v === undefined || v === null || (kind === 'text' ? typeof v === 'string' : kind === 'number' ? typeof v === 'number' : kind === 'list' ? Array.isArray(v) : kind === 'rows' ? Array.isArray(v) && v.every(isRecord) : isRecord(v));
// A row that replaces one of the device has to be right in the fields the app reads: a goal whose name is a number
// would take the place of a good one. A field that is not there is no fault, because older files have fewer.
const withFields = (fields: Record<string, Kind>) => (v: unknown): boolean => hasId(v) && Object.entries(fields).every(([key, kind]) => isKind(v[key], kind));

const templateFields = withFields({ exercises: 'rows', weeklyProgression: 'rows', roles: 'list', cardioTarget: 'record', outdoorTarget: 'record', notes: 'text' });
export const isOwnTemplate = (v: unknown) => hasId(v) && typeof v.name === 'string' && typeof v.type === 'string';
export const isTemplate = (v: unknown) => templateFields(v) && isOwnTemplate(v);
export const isProgram = withFields({ name: 'text', startDate: 'text', phases: 'rows', skippedRestWeeks: 'list' });
export const isStrategy = withFields({ status: 'text', startDate: 'text', splitType: 'text', sessionsPerWeek: 'number', sessionTemplateIds: 'list' });
export const isGoal = withFields({ name: 'text', status: 'text', targetDate: 'text', requirements: 'rows', kind: 'text', priority: 'text', details: 'record', closing: 'record', conflictAccepted: 'list' });
export const isMilestone = withFields({ goalId: 'text', title: 'text', order: 'number', requirement: 'record' });
/** Of a file from before the goals of today; its milestones are read one by one. */
export const isObjective = (v: unknown) => hasId(v) && Array.isArray(v.milestones);
export const isEvidence = withFields({ key: 'record', measured: 'record' });
export const isInjury = withFields({ date: 'text', bodyPart: 'text', severity: 'text', note: 'text', resolvedDate: 'text' });
export const isPlanned = (v: unknown) => hasId(v) && typeof v.templateId === 'string' && isDate(v.scheduledDate) && isDate(v.weekStartDate) && typeof v.status === 'string';
export const isLog = (v: unknown) => hasId(v) && typeof v.templateId === 'string' && isDate(v.completedDate) && typeof v.completedAt === 'string';

/** A `catchUp` that is not valid goes; the row stays. */
export function cleanPlannedCatchUp(s: PlannedSession): PlannedSession {
  if (s.catchUp === undefined || validCatchUp(s.catchUp)) return s;
  const { catchUp: _drop, ...rest } = s;
  return rest;
}

/**
 * A damaged `forgeAdd` or `mergedInto` goes; the row stays. Whether the reference is right on both sides is for
 * engine/history/sessionMerge.ts#mergeHostOf, not for the import: a backup can hold only a part of the rows, and no
 * trace may vanish then.
 */
export function cleanPlannedMerge(s: PlannedSession): PlannedSession {
  const badAdd = 'forgeAdd' in s && !validForgeAdd(s.forgeAdd);
  const badInto = 'mergedInto' in s && !validMergedInto(s.mergedInto);
  if (!badAdd && !badInto) return s;
  const out: Record<string, unknown> = { ...s };
  if (badAdd) delete out.forgeAdd;
  if (badInto) delete out.mergedInto;
  return out as unknown as PlannedSession;
}

export interface Counter { n: number }

/** Runs the checks of one row and counts the row when a field of it had to go. */
export function counted<T>(row: T, skipped: Counter, clean: (row: T) => T): T {
  const out = clean(row);
  if (out !== row && stableJson(out) !== stableJson(row)) skipped.n++;
  return out;
}

/** Undefined for what is no list: not in the file, or damaged as a whole and then counted as one. */
export function cleanList<T>(raw: unknown, valid: (v: unknown) => boolean, skipped: Counter): T[] | undefined {
  if (!Array.isArray(raw)) {
    if (raw !== undefined && raw !== null) skipped.n++;
    return undefined;
  }
  return raw.filter((v) => {
    if (valid(v)) return true;
    skipped.n++;
    return false;
  }) as T[];
}
