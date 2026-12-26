// The storage side of Week opnieuw plannen. `planWeekReplan` works out the proposal without writing: the pattern of the
// week and then the same planning run as the sync, so what the proposal shows is what you get. `writeWeekReplan` writes
// everything in one transaction, or nothing when the week changed meanwhile. `undoWeekReplan` puts the week back
// exactly, only when it still is what was written.

import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { makeId } from '../../utils/id';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';
import { betterTestDay, byPlanner, illnessHeld, replanWeek, weekDiff, type WeekDiff } from '../../engine/week/replanWeek';
import { placementStartDate, resolveEveningBefore } from '../../engine/today/eveningBefore';
import { lapsedByFloor } from '../../engine/week/floorWeeks';
import { dayIsOpen } from '../../engine/week/openDays';
import { idHasRole } from '../../engine/planning/templateRoles';
import { mainGoal } from '../../engine/goals/mainGoal';
import { afterGoalWindows } from '../../engine/running/afterGoalWindows';
import { raceBlocks, testWeeksOf } from '../../engine/running/raceBlock';
import { tiredLegsOn } from '../../engine/running/testSlot';
import { isRunTemplate } from '../../engine/running/raceLeadIn';
import { getDB } from '../core/databaseSchema';
import { GoalMilestonesRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, StrengthProgramStrategiesRepo, TrainingGoalsRepo } from '../core/databaseRepos';
import { activeStrengthStrategy } from '../../engine/forge/program/strengthProgram';
import { SettingsRepo } from '../settings/databaseSettings';
import { patternContext, patternSessions, previewProgramHorizon } from '../core/databaseHorizon';

export const REPLAN_STALE = 'Je week is intussen veranderd. Kijk wat er nu staat en probeer het zo nodig opnieuw.';
export const REPLAN_UNDO_STALE = 'Je week is na het opnieuw plannen nog veranderd. Ongedaan maken kan niet meer. Zet trainingen zelf terug als je wilt.';

export interface WeekReplanPlan {
  weekStart: string;
  // The rows of this week and the next as they stood when the proposal was worked out. Everything that may be written
  // is in here, so nothing outside it is written unchecked.
  expected: PlannedSession[];
  // The whole plan as it stood then, for the sheet.
  stored: PlannedSession[];
  // The proposal as it enters the change log after Akkoord.
  proposal: PlanChangeProposal;
  // The names of trainings you caught up that go back to the plan.
  caughtUp: string[];
  // The planning run also changes something in the next week.
  nextWeek: boolean;
  diff: WeekDiff;
  // The whole plan as it is after Akkoord, for the sheet "Zo ziet je week eruit".
  after: PlannedSession[];
  // The changes as items, for the sheet.
  items: PlanChangeItem[];
  // Something of yours, moved or locked, went back to the plan.
  hadYours: boolean;
  // A test that goes to a better day.
  testMove?: { name: string; from: string; to: string };
  // It is evening: nothing is placed on today any more.
  fromTomorrow: boolean;
  // Something returns that lapsed in a week with only what matters most.
  lapsedBack: boolean;
  // What stays, in words.
  notes: string[];
}

const inWeek = (date: string, weekStart: string) => date >= weekStart && date <= addDays(weekStart, 6);
// This week and the next: what the planning run does across the week boundary, for the 48 hours between heavy days,
// belongs to the proposal, so the sync has nothing left to repair.
const SPAN_DAYS = 14;
const inSpan = (date: string, weekStart: string) => date >= weekStart && date <= addDays(weekStart, SPAN_DAYS - 1);

function itemsOf(diff: WeekDiff, stored: Map<string, PlannedSession>): PlanChangeItem[] {
  const by = ['engine/replanWeek.ts'];
  const items: PlanChangeItem[] = [];
  for (const s of diff.writes) {
    const was = stored.get(s.id);
    if (!was) items.push({ action: 'add', newSessionDraft: { templateId: s.templateId, scheduledDate: s.scheduledDate, weekStartDate: s.weekStartDate }, restore: true, generatedBy: by });
    else if (was.status === 'skipped' && s.status !== 'skipped') items.push({ plannedSessionId: s.id, action: 'add', toDate: s.scheduledDate, newSessionDraft: { templateId: s.templateId, scheduledDate: s.scheduledDate, weekStartDate: s.weekStartDate }, restore: true, generatedBy: by });
    else items.push({ plannedSessionId: s.id, action: 'move', fromDate: was.scheduledDate, toDate: s.scheduledDate, restore: true, ...(was.templateId !== s.templateId ? { templateId: s.templateId } : {}), generatedBy: by });
  }
  for (const id of diff.removedIds) items.push({ plannedSessionId: id, action: 'remove', discard: true, generatedBy: by });
  return items;
}

function notesOf(expected: PlannedSession[], logged: Set<string | undefined>, today: string, templates: SessionTemplate[]): string[] {
  const notes: string[] = [];
  if (expected.some((s) => s.scheduledDate < today || logged.has(s.id))) notes.push('Wat je deze week al deed of wat al voorbij is.');
  if (expected.some((s) => s.fixed && s.scheduledDate >= today)) notes.push('Je vaste afspraken van andere sporten.');
  if (expected.some((s) => idHasRole(s.templateId, 'race', templates) && s.scheduledDate >= today)) notes.push('Je wedstrijd.');
  if (expected.some((s) => s.leave && s.scheduledDate >= today)) notes.push('Wat je vakantie, vrije dagen of tocht in de week regelen.');
  if (expected.some((s) => s.status === 'skipped' && s.lock?.by === 'user' && s.scheduledDate >= today && !logged.has(s.id))) notes.push('Wat je zelf oversloeg.');
  return notes;
}

/** The proposal for the shown week, or null without a program or for a week that is past. */
export async function planWeekReplan(weekStartIn: string, opts: { keepIds?: ReadonlySet<string> } = {}): Promise<WeekReplanPlan | null> {
  const weekStart = mondayOfWeek(weekStartIn);
  const today = todayISO();
  if (addDays(weekStart, 6) < today) return null;
  const [programs, stored, logs, templates, settings, strategies, planChangeLog, goals, milestones] = await Promise.all([
    ProgramsRepo.getAll(), PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll(), SettingsRepo.get(), StrengthProgramStrategiesRepo.getAll(), PlanChangeProposalsRepo.getAll(), TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll(),
  ]);
  const placeFrom = placementStartDate(today, new Date(), resolveEveningBefore(settings).time);
  const program = programs[0];
  if (!program) return null;
  const ctx = await patternContext(templates, undefined, undefined, program);
  const end = addDays(weekStart, 7);
  // With an active strength block, the block decides the strength trainings of the week and not the base program: its
  // rows stay, and the pattern brings back no strength training that is not in the block.
  const block = activeStrengthStrategy(strategies);
  const blockTemplateIds = block ? new Set(block.sessionTemplateIds) : undefined;
  const fresh = patternSessions(program, templates, block ? ctx.pattern.filter((t) => t.type !== 'strength' || blockTemplateIds!.has(t.id)) : ctx.pattern, ctx.swaps, {
    from: weekStart,
    until: ctx.anchor && ctx.anchor < end ? ctx.anchor : end,
    skipWeek: (w) => w !== weekStart,
  });
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const held = illnessHeld(settings.illnessEpisodes, today, templates);
  const lapsedIds = new Set(lapsedByFloor(planChangeLog, stored).map((s) => s.id));
  const mainGoalId = mainGoal(goals, new Set(milestones.map((m) => m.goalId)))?.id;
  const blockTest = testWeeksOf(raceBlocks(goals, mainGoalId, ctx.anchor, today, settings), afterGoalWindows(goals, mainGoalId, ctx.anchor, today, settings)).has(weekStart);
  const layOut = (asItStands: boolean) => replanWeek({ sessions: stored, fresh, weekStart, today, placeFrom, logs, templates, held, keepIds: opts.keepIds, blockTemplateIds, lapsedIds, blockTest, asItStands });
  const laid = layOut(false);

  const byId = new Map(templates.map((t) => [t.id, t]));
  // The same planning run as the sync, without writing.
  const settle = async (sessions: PlannedSession[]) => {
    const run = await previewProgramHorizon({ sessions, releaseAnchors: false });
    const found = (run.toDecide ?? []).filter((f) => inSpan(f.date, weekStart));
    // A test beside another run is run on tired legs, which the week check does not count.
    const shared = new Set(laid.testIds.filter((id) => {
      const test = run.after.find((s) => s.id === id);
      return !!test && run.after.some((s) => s.id !== id && s.scheduledDate === test.scheduledDate && s.status !== 'skipped' && isRunTemplate(byId.get(s.templateId)));
    }));
    return { after: run.after, problems: found.length + shared.size, about: (id: string) => shared.has(id) || found.some((f) => f.sessionIds.includes(id)) };
  };
  let plan = laid.sessions;
  let settled = await settle(plan);
  // The planner sometimes put a training beside its place, for a test for instance, and that can leave fewer problems than
  // the bare pattern. A week nobody touched is as the planner made it already, unless a training left it.
  const untouched = stored.filter((s) => inWeek(s.scheduledDate, weekStart)).every((s) => byPlanner(s) || logged.has(s.id));
  if (settled.problems > 0 || untouched) {
    const storedIds = new Set(stored.map((s) => s.id));
    const standing = layOut(true).sessions;
    const other = await settle(standing);
    if (other.problems < settled.problems || (untouched && other.problems === settled.problems && standing.every((s) => storedIds.has(s.id)))) { plan = standing; settled = other; }
  }
  let testMove: WeekReplanPlan['testMove'];
  // A test that still has to come stays in the week. It only goes to another day for a problem of its own, and only where
  // the week has fewer problems.
  for (const testId of laid.testIds) {
    const test = plan.find((s) => s.id === testId);
    // In a week nobody touched the hard run took the test because its day was the better one.
    if (!test || (untouched && test.blockQuiet) || !settled.about(testId)) continue;
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).filter((d) => d >= placeFrom && dayIsOpen(d) && !held(d, test.templateId) && (!ctx.anchor || d < ctx.anchor));
    const others = plan.filter((s) => s.id !== testId);
    const rested = !tiredLegsOn(test.scheduledDate, others, byId);
    const scores = new Map<string, Awaited<ReturnType<typeof settle>> & { plan: PlannedSession[] }>();
    scores.set(test.scheduledDate, { ...settled, plan });
    for (const d of days) {
      // Never from a day with fresh legs to one right after the long or a hard run.
      if (d === test.scheduledDate || (rested && tiredLegsOn(d, others, byId))) continue;
      const moved = plan.map((s) => (s.id === testId ? { ...s, scheduledDate: d } : s));
      scores.set(d, { ...(await settle(moved)), plan: moved });
    }
    const best = betterTestDay(test.scheduledDate, days, (d) => scores.get(d)?.problems ?? Number.POSITIVE_INFINITY);
    if (best !== test.scheduledDate) {
      testMove = { name: byId.get(test.templateId)?.name ?? 'Testloop', from: test.scheduledDate, to: best };
      const chosen = scores.get(best)!;
      plan = chosen.plan;
      settled = chosen;
    }
  }

  const diff = weekDiff(stored, settled.after, weekStart, SPAN_DAYS);
  const storedById = new Map(stored.map((s) => [s.id, s]));
  const expected = stored.filter((s) => inSpan(s.scheduledDate, weekStart));
  // Only this week and the next change.
  const written = new Map(diff.writes.map((s) => [s.id, s]));
  const removed = new Set(diff.removedIds);
  const after = [...stored.filter((s) => !removed.has(s.id)).map((s) => written.get(s.id) ?? s), ...diff.writes.filter((s) => !storedById.has(s.id))];
  // What a proposal let lapse is not something you moved.
  const hadYours = diff.before.some((s) => (!!s.lock && s.status !== 'skipped') || s.status === 'moved');
  const lapsedBack = diff.removedIds.some((id) => lapsedIds.has(id)) || diff.writes.some((s) => lapsedIds.has(s.id) && s.status !== 'skipped');
  const nextStart = addDays(weekStart, 7);
  const nextWeek = [...diff.before, ...diff.writes].some((s) => s.scheduledDate >= nextStart);
  const caughtUp = diff.before.filter((s) => s.catchUp).map((s) => byId.get(s.templateId)?.name ?? 'Training');
  const items = itemsOf(diff, storedById);
  const now = new Date().toISOString();
  const proposal: PlanChangeProposal = {
    id: makeId('replan'), trigger: 'session_moved', issue: 'Week opnieuw gepland', changes: items, alternatives: [],
    consequences: '', explanation: 'Op jouw verzoek gaat de rest van de week terug naar hoe het plan hem maakt.', createdAt: now,
  };
  return { weekStart, expected, stored, proposal, caughtUp, nextWeek, diff, after, items, hadYours, lapsedBack, testMove, fromTomorrow: placeFrom > today && placeFrom > weekStart, notes: notesOf(expected.filter((s) => inWeek(s.scheduledDate, weekStart)), logged, today, templates) };
}

// When something goes wrong halfway, the whole transaction is aborted, so nothing is half written.
async function allOrNothing(tx: { abort: () => void; done: Promise<void> }, work: () => Promise<void>): Promise<void> {
  try {
    await work();
    await tx.done;
  } catch (err) {
    try { tx.abort(); } catch {/* Already aborted. */}
    await tx.done.catch(() => undefined);
    throw err;
  }
}

const same = (a: PlannedSession | undefined, b: PlannedSession) => !!a && JSON.stringify(a) === JSON.stringify(b);

/**
 * After Akkoord: all or nothing, in one transaction. When the week is not as it was when the proposal was worked
 * out (a row changed, went, came or was logged), it writes nothing.
 */
export async function writeWeekReplan(plan: WeekReplanPlan): Promise<{ before: PlannedSession[]; written: PlannedSession[]; addedIds: string[]; removedIds: string[] }> {
  const db = await getDB();
  const tx = db.transaction(['plannedSessions', 'sessionLogs', 'planChangeProposals'], 'readwrite');
  const store = tx.objectStore('plannedSessions');
  const [all, logs] = await Promise.all([store.getAll(), tx.objectStore('sessionLogs').getAll()]);
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const nowWeek = all.filter((s) => inSpan(s.scheduledDate, plan.weekStart));
  const expectedById = new Map(plan.expected.map((s) => [s.id, s]));
  const touched = [...plan.diff.writes.map((s) => s.id), ...plan.diff.removedIds];
  // Everything written or removed was in the checked days when the proposal was worked out, or is new.
  const outside = touched.filter((id) => !expectedById.has(id) && !plan.diff.addedIds.includes(id));
  const stale = outside.length > 0
    || nowWeek.length !== plan.expected.length
    || nowWeek.some((s) => !same(expectedById.get(s.id), s))
    || touched.some((id) => logged.has(id));
  if (stale) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new Error(REPLAN_STALE);
  }
  await allOrNothing(tx, async () => {
    for (const s of plan.diff.writes) await store.put(s);
    for (const id of plan.diff.removedIds) await store.delete(id);
    // The Akkoord goes in the change log, in the same transaction.
    const at = new Date().toISOString();
    await tx.objectStore('planChangeProposals').put({ ...plan.proposal, resolution: 'accepted', resolvedAt: at });
  });
  return { before: plan.diff.before, written: plan.diff.writes, addedIds: plan.diff.addedIds, removedIds: plan.diff.removedIds };
}

/**
 * Undo: only when every row still is exactly what was written, what was removed is still gone and nothing of it was
 * logged. Then everything goes back in one transaction, and otherwise nothing.
 */
export async function undoWeekReplan(change: { before: PlannedSession[]; written: PlannedSession[]; addedIds: string[]; removedIds: string[] }): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['plannedSessions', 'sessionLogs'], 'readwrite');
  const store = tx.objectStore('plannedSessions');
  const [rows, gone, logs] = await Promise.all([
    Promise.all(change.written.map((s) => store.get(s.id))),
    Promise.all(change.removedIds.map((id) => store.get(id))),
    tx.objectStore('sessionLogs').getAll(),
  ]);
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const stale = change.written.some((s, i) => !same(rows[i], s) || logged.has(s.id)) || gone.some((g) => !!g);
  if (stale) {
    tx.abort();
    await tx.done.catch(() => undefined);
    throw new Error(REPLAN_UNDO_STALE);
  }
  await allOrNothing(tx, async () => {
    for (const s of change.before) await store.put(s);
    for (const id of change.addedIds) await store.delete(id);
  });
}
