// Shows what a proposal does by applying it to a copy of the plan. Nothing is saved.

import { isPlainWalk, isRestTemplate } from '../history/sports';
import type { PlanChangeItem } from '../../models/planChange';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionTemplate, SessionType } from '../../models/training';
import { applyPlanChangeItems } from './proposalEngine';
import { lengthKnown } from './passedLengths';
import { plannedMinutesOf, withDurationScope, withFixedMinutesOf, type DurationScope } from './substitutions';
import type { Program } from '../../models/program';
import { mondayOfWeek, weekDates } from '../../utils/dates';
import { leaveLabelOn, type LeaveLabel } from '../week/leave';
import { raceDatesOf } from '../goals/raceWindow';

// 'anders' is the same day with another training.
type PreviewChange = 'nieuw' | 'hierheen' | 'weg' | 'vervalt' | 'anders';

export interface PreviewEntry {
  name: string;
  type: SessionType;
  templateId: string;
  plannedMinutes?: number;
  change?: PreviewChange;
  // For a move: where it came from, or where it goes.
  otherDate?: string;
  otherName?: string;
}

interface PreviewDay {
  date: string;
  entries: PreviewEntry[];
  changed: boolean;
  leave?: LeaveLabel;
}

interface PreviewWeek {
  weekStart: string;
  days: PreviewDay[];
}

export interface PreviewMove {
  name: string;
  // 'reset' keeps day and training but drops the lock or fixed length, 'length' changes only `minutes` (absent is
  // the usual length), and 'mark' puts it in a holiday or trip or takes it out, by `leaveOn`.
  action: 'move' | 'add' | 'remove' | 'change' | 'reset' | 'length' | 'mark';
  from?: string;
  to?: string;
  // The training it becomes: with 'change', and with 'move' when the day changes too.
  newName?: string;
  // For a new row this is the id the preview gave it.
  sessionId?: string;
  isNew?: true;
  minutes?: number;
  // Only with 'change' and 'length': how long the training was (withOldLengths).
  wasMinutes?: number;
  // A fixed length that goes, where the usual one is not known here.
  usualLength?: true;
  leaveOn?: boolean;
}

export interface ProposalPreviewData {
  moves: PreviewMove[];
  weeks: PreviewWeek[];
  // The plan as it becomes, for the lengths of its trainings (`entryMinutes`).
  after?: PlannedSession[];
  // The rows that visibly change, worked out apart from the lines, so `sheetAnswer` can check that each has one.
  changedIds?: string[];
  // Stored rest rows that the proposal changes: nothing to read, so they ask no line, and "Akkoord" still stores them.
  emptyIds?: string[];
  // How many of those are new: a new row has no id in the proposal yet.
  emptyNew?: number;
  // The proposal could not be applied, so there is nothing to show.
  failed?: true;
}

// A lock is not visible, and neither is a skipped row that stays skipped.
export function visiblyChanged(was: PlannedSession | undefined, now: PlannedSession | undefined): boolean {
  if (!was || !now) return (!!was && was.status !== 'skipped') || (!!now && now.status !== 'skipped');
  if ((was.status === 'skipped') !== (now.status === 'skipped')) return true;
  if (now.status === 'skipped') return false;
  return was.scheduledDate !== now.scheduledDate || was.templateId !== now.templateId || was.plannedMinutes !== now.plannedMinutes
    || JSON.stringify(was.leave ?? null) !== JSON.stringify(now.leave ?? null);
}

const MAX_WEEKS = 2;

// The order of the lines: moves, then what changes, then what goes, then what comes.
export const MOVE_ORDER: Record<PreviewMove['action'], number> = { move: 0, change: 1, reset: 1, length: 1, mark: 1, remove: 2, add: 3 };

/**
 * `pass` is the rest of the planning run over the result, so what follows from the proposal shows too, applied the
 * way "Akkoord" applies it. `leave` holds the periods after the proposal, and `program` is what Week computes
 * minutes with.
 */
export function previewProposal(items: PlanChangeItem[], sessions: PlannedSession[], templates: SessionTemplate[], pass?: (sessions: PlannedSession[]) => PlannedSession[], leave?: LeavePeriod[], program?: Program | null): ProposalPreviewData {
  const empty = { moves: [], weeks: [] };
  // A keep that only takes off the mark of a period does change the row.
  const real = items.filter((i) => (i.action !== 'keep' || i.leave === null) && i.action !== 'replace');
  if (real.length === 0) return empty;
  let n = 0;
  const applied = applyPlanChangeItems(items.filter((i) => i.action !== 'replace'), sessions, () => `preview-${n++}`, { by: 'proposal', at: 'preview' });
  if (applied.unsupported.length > 0) return { ...empty, failed: true };
  return previewBetween(sessions, pass ? pass(applied.sessions) : applied.sessions, templates, leave, [], program);
}

interface MinutesOf {
  templates: SessionTemplate[];
  // The program and the duration registers of the proposal, and the program of now.
  program: Program | null | undefined;
  programNow: Program | null | undefined;
  scope?: DurationScope;
}

/** The minutes on a day of the sheet: as Week shows them after "Akkoord", and what leaves its day as it stands now. */
export function entryMinutes(data: Pick<ProposalPreviewData, 'after'>, e: PreviewEntry, date: string, { templates, program, programNow, scope }: MinutesOf): number | undefined {
  if (e.type === 'recovery') return undefined;
  const t = templates.find((x) => x.id === e.templateId);
  const row = { templateId: e.templateId, scheduledDate: date, plannedMinutes: e.plannedMinutes };
  if (!t) return e.plannedMinutes;
  // As Week: nothing about a day of which nobody noted the length.
  if (!lengthKnown(row)) return undefined;
  if (e.change === 'weg' || e.change === 'vervalt') return plannedMinutesOf(row, t, programNow);
  const read = () => withDurationScope(scope, () => plannedMinutesOf(row, t, program));
  return data.after ? withFixedMinutesOf(data.after, read) : read();
}

/** The moves with how long the training was, where that length or kind changes. A fixed length that equals the length of
 * now changes nothing you can see, so its line goes. `sessions` and `program` are those of now. */
export function withOldLengths(moves: readonly PreviewMove[], sessions: readonly PlannedSession[], templates: readonly SessionTemplate[], program: Program | null | undefined): PreviewMove[] {
  return moves.flatMap((m) => {
    if (m.wasMinutes !== undefined || m.minutes === undefined || (m.action !== 'length' && m.action !== 'change')) return m;
    const row = sessions.find((s) => s.id === m.sessionId);
    const t = row && templates.find((x) => x.id === row.templateId);
    if (!row || !t || t.type === 'recovery' || !lengthKnown(row)) return m;
    const wasMinutes = plannedMinutesOf(row, t, program);
    return m.action === 'length' && wasMinutes === m.minutes ? [] : { ...m, wasMinutes };
  });
}

/** The difference between two plans, day by day. `alsoWeeks` are weeks to show even when nothing in them changes. */
export function previewBetween(...args: Parameters<typeof betweenRows>): ProposalPreviewData {
  // The fixed lengths of the plan it becomes: one that goes may not count any more.
  return withFixedMinutesOf(args[1], () => betweenRows(...args));
}

function betweenRows(rowsNow: PlannedSession[], rowsAfter: PlannedSession[], templates: SessionTemplate[], leave?: LeavePeriod[], alsoWeeks: string[] = [], program?: Program | null): ProposalPreviewData {
  const byId = new Map(templates.map((t) => [t.id, t]));
  // A rest row is an empty day, and an empty day that comes, goes or moves is no change to read. A training that gives
  // way to it goes, and one that takes its place comes.
  const seen = (rows: PlannedSession[]) => rows.map((s) => (isRestTemplate(byId.get(s.templateId)) ? { ...s, status: 'skipped' as const } : s));
  const [sessions, after] = [seen(rowsNow), seen(rowsAfter)];
  const races = raceDatesOf(after, byId);
  // Named as Week names it.
  const info = (s: PlannedSession) => {
    const t = byId.get(s.templateId);
    // A plain walk is shown as a walk, never as a rest day.
    const type = t && isPlainWalk(t) ? ('hiking' as SessionType) : t?.type ?? ('cardio' as SessionType);
    return { name: t?.name ?? 'Training', type, templateId: s.templateId, plannedMinutes: s.plannedMinutes };
  };
  // Only when the length is certain. With a weekly progression it depends on the program, so without one nothing is said.
  const newMinutes = (s: PlannedSession): number | undefined => {
    const t = byId.get(s.templateId);
    // The same source as Week, never a sum of its own.
    return s.plannedMinutes ?? (t && (program || !t.weeklyProgression?.length) ? plannedMinutesOf(s, t, program) : undefined);
  };
  // The length on the line of a row that gets or loses a fixed one: as Week shows it, or that it is the usual one.
  const fixedLength = (was: PlannedSession, s: PlannedSession): Pick<PreviewMove, 'minutes' | 'usualLength'> => {
    if (was.plannedMinutes === s.plannedMinutes) return {};
    const t = byId.get(s.templateId);
    const minutes = s.plannedMinutes ?? (t && program ? plannedMinutesOf(s, t, program) : undefined);
    return minutes === undefined ? { usualLength: true } : { minutes };
  };
  const before = new Map(sessions.map((s) => [s.id, s]));
  const afterIds = new Set(after.map((s) => s.id));

  const moves: PreviewMove[] = [];
  const added = new Set<string>();
  const moved = new Map<string, { from: string; to: string }>();
  const changed = new Map<string, string>();
  const gone: PlannedSession[] = [];
  for (const s of sessions) {
    if (afterIds.has(s.id) || s.status === 'skipped') continue;
    gone.push(s);
    moves.push({ name: info(s).name, action: 'remove', from: s.scheduledDate, sessionId: s.id });
  }
  const other = new Map<string, PlannedSession>();
  for (const s of after) {
    const was = before.get(s.id);
    if (!was) {
      if (s.status === 'skipped') continue;
      added.add(s.id);
      moves.push({ name: info(s).name, action: 'add', to: s.scheduledDate, sessionId: s.id, isNew: true, minutes: newMinutes(s) });
    } else if (was.status === 'skipped' && s.status !== 'skipped') {
      added.add(s.id);
      moves.push({ name: info(s).name, action: 'add', to: s.scheduledDate, sessionId: s.id });
    } else if (was.status !== 'skipped' && s.status === 'skipped') {
      gone.push(was);
      moves.push({ name: info(was).name, action: 'remove', from: was.scheduledDate, sessionId: s.id });
    } else if (s.status === 'skipped') {
      continue;
    } else if (was.scheduledDate !== s.scheduledDate) {
      moved.set(s.id, { from: was.scheduledDate, to: s.scheduledDate });
      const another = was.templateId !== s.templateId;
      if (another) changed.set(s.id, info(was).name);
      moves.push({ name: info(was).name, action: 'move', from: was.scheduledDate, to: s.scheduledDate, ...(another ? { newName: info(s).name } : {}), ...fixedLength(was, s), sessionId: s.id });
    } else if (was.templateId !== s.templateId) {
      changed.set(s.id, info(was).name);
      moves.push({ name: info(was).name, action: 'change', to: s.scheduledDate, newName: info(s).name, ...fixedLength(was, s), sessionId: s.id });
    } else if (was.plannedMinutes !== s.plannedMinutes) {
      other.set(s.id, s);
      moves.push({ name: info(s).name, action: 'length', to: s.scheduledDate, sessionId: s.id, ...fixedLength(was, s) });
    } else if (JSON.stringify(was.leave ?? null) !== JSON.stringify(s.leave ?? null)) {
      other.set(s.id, s);
      moves.push({ name: info(s).name, action: 'mark', to: s.scheduledDate, sessionId: s.id, leaveOn: !!s.leave });
    }
  }
  moves.sort((a, b) => MOVE_ORDER[a.action] - MOVE_ORDER[b.action] || (a.from ?? a.to ?? '').localeCompare(b.from ?? b.to ?? ''));

  const weeks = new Set<string>(alsoWeeks);
  for (const s of other.values()) weeks.add(mondayOfWeek(s.scheduledDate));
  for (const id of added) weeks.add(mondayOfWeek(after.find((s) => s.id === id)!.scheduledDate));
  for (const m of moved.values()) { weeks.add(mondayOfWeek(m.to)); weeks.add(mondayOfWeek(m.from)); }
  for (const s of gone) weeks.add(mondayOfWeek(s.scheduledDate));
  for (const id of changed.keys()) weeks.add(mondayOfWeek(after.find((s) => s.id === id)!.scheduledDate));

  const afterById = new Map(after.map((s) => [s.id, s]));
  const changedIds = [...new Set([...sessions.map((s) => s.id), ...after.map((s) => s.id)])].filter((id) => visiblyChanged(before.get(id), afterById.get(id)));
  const [emptyBefore, emptyAfter] = [rowsNow, rowsAfter].map((rows) => new Map(rows.map((s) => [s.id, s])));
  const emptyIds = [...new Set([...emptyBefore.keys(), ...emptyAfter.keys()])].filter((id) => !changedIds.includes(id) && visiblyChanged(emptyBefore.get(id), emptyAfter.get(id)));
  return {
    moves,
    after: rowsAfter,
    changedIds,
    emptyIds,
    emptyNew: emptyIds.filter((id) => !emptyBefore.has(id)).length,
    weeks: [...weeks].sort().slice(0, MAX_WEEKS).map((weekStart) => ({
      weekStart,
      days: weekDates(weekStart).map((date) => {
        const entries: PreviewEntry[] = [];
        for (const s of after) {
          if (s.scheduledDate !== date || s.status === 'skipped') continue;
          const m = moved.get(s.id);
          const was = changed.get(s.id);
          entries.push({ ...info(s), change: added.has(s.id) ? 'nieuw' : m ? 'hierheen' : was ? 'anders' : undefined, otherDate: m?.from, ...(was ? { otherName: was } : {}) });
        }
        for (const s of after) {
          const m = moved.get(s.id);
          if (m && m.from === date) entries.push({ ...info(before.get(s.id) ?? s), change: 'weg', otherDate: m.to });
        }
        for (const s of gone) if (s.scheduledDate === date) entries.push({ ...info(s), change: 'vervalt' });
        return { date, entries, changed: entries.some((e) => e.change), ...(leave?.length ? { leave: leaveLabelOn(date, leave, { races }) } : {}) };
      }),
    })),
  };
}

// What the sheet offers at the bottom. "Akkoord" never stands next to an empty list while the proposal does change
// something: then only "Annuleren" stays, with a sentence that it cannot be shown. The empty text stands next to
// "Akkoord" only when the proposal itself leaves the plan alone, such as a period or setting that is stored on
// approval.
export interface SheetAnswer {
  showEmpty: boolean;
  canAccept: boolean;
  unshown: boolean;
}

export function sheetAnswer(o: { answerless?: boolean; items: readonly PlanChangeItem[]; data: Pick<ProposalPreviewData, 'moves' | 'changedIds' | 'emptyIds' | 'emptyNew' | 'failed'>; extraLines: number }): SheetAnswer {
  if (o.answerless) return { showEmpty: true, canAccept: false, unshown: false };
  // A prescription and a keep change no row of the plan.
  const empty = new Set(o.data.emptyIds ?? []);
  const all = o.items.filter((i) => i.action !== 'keep' && i.action !== 'replace' && i.action !== 'reduce');
  let newEmpty = o.data.emptyNew ?? 0;
  const real = all.filter((i) => (i.plannedSessionId ? !empty.has(i.plannedSessionId) : i.action !== 'add' || newEmpty-- <= 0));
  const listed = o.data.moves.length + o.extraLines;
  const unshown = { showEmpty: false, canAccept: false, unshown: true };
  if (real.length > 0 && (o.data.failed || listed === 0)) return unshown;
  // Every row that visibly changes needs a line, and a new row counts as one line that adds.
  const lineIds = new Set(o.data.moves.map((m) => m.sessionId).filter(Boolean));
  const changed = new Set(o.data.changedIds ?? []);
  if ([...changed].some((id) => !lineIds.has(id))) return unshown;
  if (real.some((i) => i.plannedSessionId && changed.has(i.plannedSessionId) && !lineIds.has(i.plannedSessionId))) return unshown;
  const newAdds = real.filter((i) => i.action === 'add' && !i.plannedSessionId).length;
  if (newAdds > o.data.moves.filter((m) => m.isNew).length) return unshown;
  return { showEmpty: real.length === 0 && listed === 0, canAccept: true, unshown: false };
}
