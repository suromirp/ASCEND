// A length far ahead as the day itself will ask it. The limit measures a training against what you did in the 30 days
// before it, and for a day further on those days are still to come. So every training before it counts as done at the
// length it shows, one after another. Pure.
// Decision: ascend-admin/docs/decisions/2026-12-26-later-weeks-as-if-trained.md.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { isRunLog, type RunLog } from '../running/backToRunning';
import { templateSport } from '../history/sports';
import { hasRole } from './templateRoles';

type AheadRow = Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'plannedMinutes'> & { status?: string };

let templates = new Map<string, SessionTemplate>();
/** Whether the length of this training counts for the ones after it. */
export const growsAhead = (template: SessionTemplate): boolean => templates.has(template.id);
/** Set on every refresh. Without it a length far ahead stays the bare one of the plan. */
export function setAheadTemplates(list: readonly SessionTemplate[]): void {
  // Runs only. A race is no measure for the training after it.
  templates = new Map(list.filter((t) => templateSport(t) === 'running' && !hasRole(t, 'race')).map((t) => [t.id, t]));
}

let rows: readonly AheadRow[] = [];
export const currentAheadRows = (): readonly AheadRow[] => rows;
/** Goes with the fixed lengths of the plan that is read (substitutions.ts#setFixedSessionMinutes). */
export function setAheadRows(list: readonly AheadRow[]): void {
  rows = list;
}

interface Walk {
  // Everything a length reads. Another plan, another proposal or another log starts a new walk.
  key: readonly unknown[];
  open: { row: AheadRow; template: SessionTemplate }[];
  next: number;
  done: RunLog[];
}
const walks: Walk[] = [];
const WALKS_KEPT = 6;

function walkFor(key: readonly unknown[], logs: readonly RunLog[], asOf: string): Walk {
  const known = walks.find((w) => w.key.length === key.length && w.key.every((k, i) => k === key[i]));
  if (known) return known;
  const today = new Set(logs.filter((l) => l.completedDate === asOf).map((l) => l.templateId));
  // Whoever never logged a run is measured by the plan itself, also on the day.
  const open = !logs.some(isRunLog) ? [] : rows.flatMap((row) => {
    const template = row.status === 'skipped' || row.scheduledDate < asOf || (row.scheduledDate === asOf && today.has(row.templateId)) ? undefined : templates.get(row.templateId);
    return template ? [{ row, template }] : [];
  }).sort((a, b) => a.row.scheduledDate.localeCompare(b.row.scheduledDate));
  const walk = { key, open, next: 0, done: [...logs] };
  walks.unshift(walk);
  walks.length = Math.min(walks.length, WALKS_KEPT);
  return walk;
}

/**
 * The logs as they stand at the start of `date` when every training before it is done. `minutesOn` gives the length of
 * one training on its own day, with the logs up to then. Undefined when the plan is the measure.
 */
export function logsBefore(date: string, key: readonly unknown[], logs: readonly RunLog[], asOf: string, minutesOn: (template: SessionTemplate, row: AheadRow, done: readonly RunLog[]) => number): readonly RunLog[] | undefined {
  if (templates.size === 0 || rows.length === 0) return undefined;
  const walk = walkFor([...key, templates, rows], logs, asOf);
  // Past the last run of the plan nobody knows yet what comes before it, so there the plan itself speaks.
  if (date > (walk.open.at(-1)?.row.scheduledDate ?? '')) return undefined;
  while (walk.next < walk.open.length && walk.open[walk.next].row.scheduledDate < date) {
    const { row, template } = walk.open[walk.next];
    const durationMinutes = row.plannedMinutes ?? minutesOn(template, row, walk.done);
    walk.next++;
    walk.done.push({ templateId: template.id, completedDate: row.scheduledDate, durationMinutes, type: template.type, sport: templateSport(template) });
  }
  return walk.done.filter((l) => l.completedDate < date);
}
