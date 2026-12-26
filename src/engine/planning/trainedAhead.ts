// A length far ahead as the day itself will ask it. The limit measures a training against what you did in the 30 days
// before it, and for a day further on those days are still to come. So every training before it counts as done at the
// length it shows, one after another. Pure.
// Decision: ascend-admin/docs/decisions/2026-12-26-later-weeks-as-if-trained.md.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import { isRunLog, type RunLog } from '../running/backToRunning';
import { templateSport } from '../history/sports';

type AheadRow = Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'plannedMinutes'> & { id?: string; status?: string };

let templates = new Map<string, SessionTemplate>();
/** Whether the length of this training counts for the ones after it. */
export const growsAhead = (template: SessionTemplate): boolean => templates.has(template.id);
/** Set on every refresh. Without it a length far ahead stays the bare one of the plan. */
export function setAheadTemplates(list: readonly SessionTemplate[]): void {
  // Runs only, a race too: it is no measure for the run after it, but it does hold that one back.
  templates = new Map(list.filter((t) => templateSport(t) === 'running').map((t) => [t.id, t]));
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
  // What was read before, per training and day.
  known: Map<string, number>;
}
const walks: Walk[] = [];
const WALKS_KEPT = 6;

function walkFor(key: readonly unknown[], logs: readonly RunLog[], asOf: string): Walk {
  const known = walks.find((w) => w.key.length === key.length && w.key.every((k, i) => k === key[i]));
  if (known) return known;
  const today = new Set(logs.filter((l) => l.completedDate === asOf).map((l) => l.templateId));
  // Done early: its log counts and not the row.
  const early = new Set(logs.flatMap((l) => l.plannedSessionId ?? []));
  // Whoever never logged a run is measured by the plan itself, also on the day.
  const open = !logs.some(isRunLog) ? [] : rows.flatMap((row) => {
    const template = row.status === 'skipped' || row.scheduledDate < asOf || (row.id !== undefined && early.has(row.id)) || (row.scheduledDate === asOf && today.has(row.templateId)) ? undefined : templates.get(row.templateId);
    return template ? [{ row, template }] : [];
  }).sort((a, b) => a.row.scheduledDate.localeCompare(b.row.scheduledDate));
  const walk = { key, open, next: 0, done: [...logs], known: new Map() };
  walks.unshift(walk);
  walks.length = Math.min(walks.length, WALKS_KEPT);
  return walk;
}

/**
 * The length of a run on its own day, when every run before it is done. `minutesOn` works out a length with the logs that
 * stand at the start of that day. Undefined when the plan is the measure.
 */
export function lengthAhead(template: SessionTemplate, date: string, key: readonly unknown[], logs: readonly RunLog[], asOf: string, minutesOn: (template: SessionTemplate, date: string, done: readonly RunLog[]) => number): number | undefined {
  if (templates.size === 0 || rows.length === 0) return undefined;
  const walk = walkFor([...key, templates, rows], logs, asOf);
  // Past the last run of the plan nobody knows yet what comes before it, so there the plan itself speaks.
  if (date > (walk.open.at(-1)?.row.scheduledDate ?? '')) return undefined;
  const lengthOf = (t: SessionTemplate, day: string): number => {
    const name = `${t.id}|${day}`;
    const found = walk.known.get(name) ?? minutesOn(t, day, walk.done.filter((l) => l.completedDate < day));
    walk.known.set(name, found);
    return found;
  };
  while (walk.next < walk.open.length && walk.open[walk.next].row.scheduledDate < date) {
    const { row, template: t } = walk.open[walk.next];
    const durationMinutes = row.plannedMinutes ?? lengthOf(t, row.scheduledDate);
    walk.next++;
    walk.done.push({ templateId: t.id, completedDate: row.scheduledDate, durationMinutes, type: t.type, sport: templateSport(t) });
  }
  return lengthOf(template, date);
}
