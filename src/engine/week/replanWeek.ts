// The first step of Week opnieuw plannen: the rest of the week, from today on, goes back to the week pattern as the
// planner makes it. The caller runs the normal planning run over the result. What is logged, past, a race, a fixed
// appointment, part of a period, skipped by you or held by an illness stays. A test stays in the week. What you moved
// yourself does go back, because you ask for it here.

import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { IllnessEpisode } from '../../models/illness';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { idHasRole } from '../planning/templateRoles';
import { dayRules } from './dayRules';
import { patternSlotOf } from '../planning/programLayout';
import { EASY_TEMPLATE_ID, HILLS_TEMPLATE_ID } from '../running/runKinds';
import { validCatchUp } from './catchUp';
import { MOVE_ORDER, previewBetween, type PreviewMove, type ProposalPreviewData } from '../planning/proposalPreview';

export interface ReplanWeekInput {
  // The whole stored plan.
  sessions: PlannedSession[];
  // The pattern of this week as the planner makes it, all seven days.
  fresh: PlannedSession[];
  weekStart: string;
  today: string;
  // The first day anything may be placed on: tomorrow once the evening has started. What stands before it stays. Absent: today.
  placeFrom?: string;
  logs: SessionLog[];
  templates: SessionTemplate[];
  // A day that stays as it is for this training, during an illness or while building back up.
  held?: (date: string, templateId: string) => boolean;
  // Rows that stay as they are, such as a training that is open in Forge now.
  keepIds?: ReadonlySet<string>;
  // The trainings of the active strength block, which places them itself. When the pattern has no place for such a
  // training, it stays where it is.
  blockTemplateIds?: ReadonlySet<string>;
  // What lapsed in a week with only what matters most. A block training among them returns to its own day.
  lapsedIds?: ReadonlySet<string>;
  // The race block tests in this week: that test is the easy run of the pattern, not an extra hard run.
  blockTest?: boolean;
  // What the planner placed itself stays where it stands, and only the rest goes back to the pattern.
  asItStands?: boolean;
}

export interface ReplanWeekResult {
  // The whole plan with this week laid out again, before the planning run.
  sessions: PlannedSession[];
  // Tests that stay in the week. The caller looks for a better day when that is needed.
  testIds: string[];
}

const inWeek = (date: string, weekStart: string) => date >= weekStart && date <= addDays(weekStart, 6);

// A row back to the plan: the day of the pattern, without a lock, a fixed length or the marks of earlier proposals. The
// poles and the order on the day stay.
function backToPlan(row: PlannedSession, slot: Pick<PlannedSession, 'templateId' | 'scheduledDate' | 'weekStartDate'>): PlannedSession {
  const { lock: _l, movedFromDate: _m, plannedMinutes: _p, catchUp: _c, amount: _a, afterGoal: _g, raceBlock: _r, blockQuiet: _q, raceEase: _e, madeShort: _s, ...rest } = row;
  void _e; void _s; void _l; void _m; void _p; void _c; void _a; void _g; void _r; void _q;
  return { ...rest, templateId: slot.templateId, scheduledDate: slot.scheduledDate, weekStartDate: slot.weekStartDate, status: 'planned' };
}

/**
 * What an illness still holds: today and tomorrow while you are ill (with a cold only what is heavy), and
 * everything heavy while you build back up, until the day heavy is allowed again.
 */
export function illnessHeld(episodes: IllnessEpisode[] | undefined, today: string, templates: SessionTemplate[]): (date: string, templateId: string) => boolean {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const rules = dayRules({ today, illness: episodes });
  return (date, templateId) => {
    const v = rules.may({ date, step: 'move', template: byId.get(templateId) });
    return !v.ok && [v.cause, ...v.more.map((m) => m.cause)].some((c) => c === 'ill' || c === 'ill_light' || c === 'ramp');
  };
}

// A run that the race block or the preparation gave another kind for its week, such as strides in a test week, still is
// the training of its place. A kind you chose yourself is not: that goes back to the plan.
const madeFrom = (row: PlannedSession): string => row.raceEase?.templateId ?? (row.blockQuiet ? HILLS_TEMPLATE_ID : row.templateId);
const placeOf = (row: PlannedSession): string | undefined => (row.kindFrom || row.status === 'skipped' ? undefined : patternSlotOf(madeFrom(row)));

/** On the plan as the planner made it: nothing of yours, and no proposal, touched it. */
export const byPlanner = (row: PlannedSession): boolean => !row.lock && row.status === 'planned' && !row.catchUp && !row.amount && !row.kindFrom && !row.leave && !row.fixed;

export function replanWeek(input: ReplanWeekInput): ReplanWeekResult {
  const { weekStart, templates } = input;
  const from = input.placeFrom ?? input.today;
  const held = input.held ?? (() => false);
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  const weekRows = input.sessions.filter((s) => inWeek(s.scheduledDate, weekStart));
  const isTest = (id: string) => idHasRole(id, 'test', templates);
  const isRace = (id: string) => idHasRole(id, 'race', templates);

  // The pattern has no place for a generated block training, so what lapsed of the block comes back here itself.
  const blockBack = (s: PlannedSession) => s.status === 'skipped' && !!input.lapsedIds?.has(s.id) && !!input.blockTemplateIds?.has(s.templateId);
  const stays = (s: PlannedSession) =>
    logged.has(s.id) || s.scheduledDate < from || !!s.fixed || !!s.leave || isRace(s.templateId) || isTest(s.templateId)
    || held(s.scheduledDate, s.templateId) || !!input.keepIds?.has(s.id) || (!!input.blockTemplateIds?.has(s.templateId) && !blockBack(s) && !input.fresh.some((f) => f.templateId === s.templateId))
    || (s.status === 'skipped' && s.lock?.by === 'user');
  const kept = weekRows.filter(stays);
  const free = weekRows.filter((s) => !stays(s));
  const testIds = kept.filter((s) => isTest(s.templateId) && s.status !== 'skipped' && !logged.has(s.id) && s.scheduledDate >= from).map((s) => s.id);

  // What stays takes its place in the pattern: the same training first, on the nearest day. A variant that is not in
  // the pattern itself takes the place of its training (`patternSlotOf`). A training that is in the pattern never takes
  // the place of another one, although easy, tempo and walk-run share one slot. A test takes the place of the easy run it was
  // made from in the test week of a race, and otherwise of a hard run, when the pattern has no test. A catch-up of an earlier week belongs to that week and takes no place here.
  const slots = [...input.fresh].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order);
  const taken = new Set<PlannedSession>();
  const nearest = (date: string, match: (slot: PlannedSession) => boolean) => slots
    .filter((slot) => !taken.has(slot) && match(slot))
    .sort((a, b) => Math.abs(daysBetween(date, a.scheduledDate)) - Math.abs(daysBetween(date, b.scheduledDate)) || a.scheduledDate.localeCompare(b.scheduledDate))[0];
  const keptOrdered = [...kept].sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.id.localeCompare(b.id));
  for (const row of keptOrdered) {
    if (validCatchUp(row.catchUp) && row.catchUp.fromDate < weekStart) continue;
    const kind = madeFrom(row);
    const slot = nearest(row.scheduledDate, (x) => x.templateId === kind)
      ?? (isTest(row.templateId)
        ? (input.blockTest ? nearest(row.scheduledDate, (x) => patternSlotOf(x.templateId) === EASY_TEMPLATE_ID) : undefined) ?? nearest(row.scheduledDate, (x) => idHasRole(x.templateId, 'hard_run', templates))
        : slots.some((x) => x.templateId === kind) ? undefined
          : nearest(row.scheduledDate, (x) => patternSlotOf(x.templateId) === patternSlotOf(kind)));
    if (slot) taken.add(slot);
  }

  // The open places from the first day on. A free row of the same training moves there, one on the plan before one that a
  // proposal let go. Otherwise a new row is made.
  const used = new Set<string>();
  const out: PlannedSession[] = [];
  const pick = (slot: PlannedSession) => free
    .filter((r) => !used.has(r.id) && r.templateId === slot.templateId)
    .sort((a, b) => Number(a.status === 'skipped') - Number(b.status === 'skipped')
      || Math.abs(daysBetween(slot.scheduledDate, a.scheduledDate)) - Math.abs(daysBetween(slot.scheduledDate, b.scheduledDate))
      || a.id.localeCompare(b.id))[0];
  const sameKind = new Set(slots.map((x) => x.templateId));
  const nearestFree = (slot: PlannedSession, match: (r: PlannedSession) => boolean) => free
    .filter((r) => !used.has(r.id) && match(r) && placeOf(r) === patternSlotOf(slot.templateId))
    .sort((a, b) => Math.abs(daysBetween(slot.scheduledDate, a.scheduledDate)) - Math.abs(daysBetween(slot.scheduledDate, b.scheduledDate)) || a.id.localeCompare(b.id))[0];
  const backWithKind = (row: PlannedSession, slot: PlannedSession): PlannedSession => (row.scheduledDate === slot.scheduledDate && !row.lock ? row : {
    ...backToPlan(row, { ...slot, templateId: row.templateId }), ...(row.raceEase ? { raceEase: row.raceEase } : {}), ...(row.blockQuiet ? { blockQuiet: true as const } : {}),
  });
  const missedTemplates = new Set<string>();
  for (const slot of slots) {
    if (taken.has(slot)) continue;
    if (slot.scheduledDate < from) { missedTemplates.add(slot.templateId); continue; }
    if (held(slot.scheduledDate, slot.templateId)) continue;
    const standing = input.asItStands ? nearestFree(slot, byPlanner) : undefined;
    if (standing) {
      used.add(standing.id);
      out.push(standing);
      continue;
    }
    const kind = pick(slot) ? undefined : nearestFree(slot, (r) => !sameKind.has(r.templateId));
    if (kind) {
      used.add(kind.id);
      out.push(backWithKind(kind, slot));
      continue;
    }
    const row = pick(slot);
    if (row) used.add(row.id);
    out.push(row ? backToPlan(row, slot) : { ...slot });
  }

  // What is left over. A training whose day in the plan is past and that you moved to later cannot go back in time: it
  // stays on its day but belongs to the plan again, so the week check may move it. What a proposal let go stays
  // skipped. Anything else does not belong to the plan of this week and goes.
  for (const row of free) {
    if (used.has(row.id)) continue;
    if (input.asItStands && byPlanner(row)) { out.push(row); continue; }
    if (blockBack(row)) { out.push(backToPlan(row, row)); continue; }
    if (row.status === 'skipped') { out.push(row); continue; }
    if (missedTemplates.has(row.templateId)) {
      missedTemplates.delete(row.templateId);
      out.push(backToPlan(row, row));
    }
  }

  const weekIds = new Set(weekRows.map((s) => s.id));
  return {
    sessions: [...input.sessions.filter((s) => !weekIds.has(s.id)), ...kept, ...out],
    testIds,
  };
}

export interface WeekDiff {
  // Rows that change or go, exactly as they are now.
  before: PlannedSession[];
  // Rows as they will be: existing ones with a change, and new ones.
  writes: PlannedSession[];
  removedIds: string[];
  addedIds: string[];
}

/**
 * The difference between the week as it stands and as it will be, over `days` days from Monday. A row that the run
 * moved out of the week counts, a row that stayed outside does not. A new row of the same training as a row that
 * goes takes over its id: that is a move, not one added and one removed.
 */
export function weekDiff(stored: PlannedSession[], after: PlannedSession[], weekStart: string, days = 7): WeekDiff {
  const inside = (date: string) => date >= weekStart && date <= addDays(weekStart, days - 1);
  const storedWeek = stored.filter((s) => inside(s.scheduledDate));
  const storedById = new Map(stored.map((s) => [s.id, s]));
  const afterWeek = after.filter((s) => (storedById.has(s.id) ? inside(storedById.get(s.id)!.scheduledDate) : inside(s.scheduledDate)));
  const afterIds = new Set(after.map((s) => s.id));
  const gone = storedWeek.filter((s) => !afterIds.has(s.id));
  const goneTaken = new Set<string>();
  const rows = afterWeek.map((s) => {
    if (storedById.has(s.id)) return s;
    const same = gone
      .filter((g) => !goneTaken.has(g.id) && g.templateId === s.templateId)
      .sort((a, b) => Math.abs(daysBetween(s.scheduledDate, a.scheduledDate)) - Math.abs(daysBetween(s.scheduledDate, b.scheduledDate)))[0];
    if (!same) return s;
    goneTaken.add(same.id);
    return { ...s, id: same.id };
  });
  const changed = rows.filter((s) => { const was = storedById.get(s.id); return !was || JSON.stringify(was) !== JSON.stringify(s); });
  const removed = gone.filter((g) => !goneTaken.has(g.id));
  return {
    before: [...changed.map((s) => storedById.get(s.id)).filter((s): s is PlannedSession => !!s), ...removed],
    writes: changed,
    removedIds: removed.map((s) => s.id),
    addedIds: changed.filter((s) => !storedById.has(s.id)).map((s) => s.id),
  };
}

/**
 * The one better day for a test: only a day with fewer problems in the week than where it stands now. `score`
 * counts the problems with the test on that day, after the planning run.
 */
export function betterTestDay(current: string, candidates: string[], score: (date: string) => number): string {
  let best = current;
  let bestScore = score(current);
  for (const date of candidates) {
    if (date === current || bestScore === 0) continue;
    const s = score(date);
    if (s < bestScore) { best = date; bestScore = s; }
  }
  return best;
}

export const REPLAN_TITLE = 'Week opnieuw plannen';
export const REPLAN_NO_CHANGE = 'Je week staat al zoals het plan hem maakt.';
const REPLAN_YOURS = 'Ook wat je zelf verplaatste gaat terug naar het plan.';

/**
 * The sentence about what you moved yourself appears only when something of yours really goes back (`yours`).
 * Otherwise the summary does not match the list below it.
 */
export function replanSummary(opts: { changes: number; yours?: boolean; testMove?: { name: string; toLabel: string }; caughtUp?: string[]; nextWeek?: boolean; fromTomorrow?: boolean }): string | undefined {
  if (opts.changes === 0) return undefined;
  const parts = [`De rest van deze week gaat terug naar hoe het plan hem maakt, vanaf ${opts.fromTomorrow ? 'morgen' : 'vandaag'}.${opts.yours ? ` ${REPLAN_YOURS}` : ''}`];
  const caught = opts.caughtUp ?? [];
  if (caught.length > 0) parts.push(`Dat geldt ook voor wat je inhaalde: ${caught.length === 1 ? caught[0] : `${caught.slice(0, -1).join(', ')} en ${caught.at(-1)}`}.`);
  if (opts.testMove) parts.push(`${opts.testMove.name} blijft in de week en gaat naar ${opts.testMove.toLabel}: daar past hij beter.`);
  if (opts.nextWeek) parts.push('Zodat de week erna er goed op aansluit, verandert daar ook iets; dat staat hieronder.');
  return parts.join(' ');
}

/**
 * The preview comes from the same source as the changes (`diff`). Every row that is written or removed is exactly
 * one line, also one that only belongs to the plan again on the same day.
 */
export function replanPreview(stored: PlannedSession[], after: PlannedSession[], diff: WeekDiff, templates: SessionTemplate[]): ProposalPreviewData {
  const name = (id: string) => templates.find((t) => t.id === id)?.name ?? 'Training';
  const was = new Map(diff.before.map((s) => [s.id, s]));
  const moves: PreviewMove[] = [];
  for (const s of diff.writes) {
    const old = was.get(s.id);
    if (!old || (old.status === 'skipped' && s.status !== 'skipped')) moves.push({ name: name(s.templateId), action: 'add', to: s.scheduledDate, sessionId: s.id, ...(old ? {} : { isNew: true as const }) });
    else if (old.status !== 'skipped' && s.status === 'skipped') moves.push({ name: name(old.templateId), action: 'remove', from: old.scheduledDate, sessionId: s.id });
    else if (old.scheduledDate !== s.scheduledDate) moves.push({ name: name(old.templateId), action: 'move', from: old.scheduledDate, to: s.scheduledDate, ...(old.templateId !== s.templateId ? { newName: name(s.templateId) } : {}), ...(old.plannedMinutes === s.plannedMinutes ? {} : s.plannedMinutes === undefined ? { usualLength: true as const } : { minutes: s.plannedMinutes }), sessionId: s.id });
    else if (old.templateId !== s.templateId) moves.push({ name: name(old.templateId), action: 'change', to: s.scheduledDate, newName: name(s.templateId), sessionId: s.id });
    else moves.push({ name: name(s.templateId), action: 'reset', to: s.scheduledDate, sessionId: s.id });
  }
  for (const id of diff.removedIds) {
    const old = was.get(id);
    if (old) moves.push({ name: name(old.templateId), action: 'remove', from: old.scheduledDate, sessionId: id });
  }
  moves.sort((a, b) => MOVE_ORDER[a.action] - MOVE_ORDER[b.action] || (a.from ?? a.to ?? '').localeCompare(b.from ?? b.to ?? ''));
  const weeks = [...diff.before, ...diff.writes].map((s) => mondayOfWeek(s.scheduledDate));
  // `sheetAnswer` checks that every row of the diff has a line.
  const changedIds = [...diff.writes.map((s) => s.id), ...diff.removedIds];
  return { moves, changedIds, weeks: previewBetween(stored, after, templates, undefined, weeks).weeks };
}
