// One Akkoord for the goal "Sterker worden" stores the goal first and the strength block after it. The two notices become
// one, so that one "Ongedaan maken" takes back both (storage/history/undoPlanChange.ts does it in one transaction).

import type { RecentPlanChange } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import { inDutch } from '../../text/language';
import { strongerGoalText } from '../../text/strongerGoal';
import { weekText } from '../../text/week';

/**
 * `goal` is the notice of the goal as it stands, `block` the one the strength block would show alone. Undefined when
 * they cannot be one: the goal's notice is another one or failed, or it holds the strength settings itself. Then the
 * block keeps its own notice.
 */
export function joinGoalAndBlock(goal: RecentPlanChange | null, block: RecentPlanChange, goalChangeId: string): RecentPlanChange | undefined {
  if (!goal || goal.id !== goalChangeId || goal.failed || goal.blockUndo || !block.blockUndo) return undefined;
  if (goal.settingsBefore && 'strengthModel' in goal.settingsBefore) return undefined;
  const known = new Set([...goal.before.map((s) => s.id), ...goal.addedIds]);
  // A row the goal already touched keeps its oldest form; the block only adds the rows it touched first.
  const before = [...goal.before, ...block.before.filter((s) => !known.has(s.id))];
  const addedIds = [...new Set([...goal.addedIds, ...block.addedIds])];
  // The rows as they stand now: what the block wrote wins, and a row the block removed is gone.
  const written = new Map<string, PlannedSession>((goal.written ?? []).map((s) => [s.id, s]));
  const blockWrote = new Map((block.written ?? []).map((s) => [s.id, s]));
  for (const id of [...block.before.map((s) => s.id), ...block.addedIds]) {
    const row = blockWrote.get(id);
    if (row) written.set(id, row);
    else written.delete(id);
  }
  // A block the goal's plan moved first goes back to how it was before the goal.
  const moved = new Map((goal.strategiesBefore ?? []).map((s) => [s.id, s]));
  const touched = new Set(block.blockUndo.strategiesAfter.map((s) => s.id));
  const strategiesBefore = block.blockUndo.strategiesBefore.map((s) => moved.get(s.id) ?? s);
  const left = (goal.strategiesBefore ?? []).filter((s) => !touched.has(s.id));
  const { strategiesBefore: _was, ...rest } = goal;
  void _was;
  const t = strongerGoalText.notice;
  // One line says what happened to the planning: that of the step that moved trainings, or one for both.
  const blockMoved = block.before.length + block.addedIds.length > 0;
  // The goal's line that no training moved says nothing beside a block that did move them. A notice is written in Dutch.
  const same = [weekText.nothingMoved, inDutch(() => weekText.nothingMoved)];
  const goalLines = blockMoved ? goal.lines.filter((l) => !same.includes(l)) : goal.lines;
  // Never without a summary: the notice would then count its lines as trainings, the title of the block among them.
  const goalSays = goal.summary ?? (goal.lines.length === 1 ? goal.lines[0] : goal.lines.length === 0 ? inDutch(() => weekText.nothingMoved) : t.changed(goal.lines.length));
  const summary = !blockMoved ? goalSays : goalLines.length > 0 ? t.both : block.summary ?? t.both;
  const { summary: _old, ...kept } = rest;
  void _old;
  return {
    ...kept,
    title: t.title,
    lines: [...goalLines, block.title, ...block.lines],
    summary,
    why: goal.goalsAdded?.length ? t.why : t.whyChanged,
    before,
    addedIds,
    written: [...written.values()],
    ...(left.length > 0 ? { strategiesBefore: left } : {}),
    // The block keeps its own record in the change log, so undo reverts that one as well.
    blockUndo: { ...block.blockUndo, strategiesBefore, joined: { id: block.id, trigger: block.trigger, title: block.title, lines: block.lines } },
    createdAt: block.createdAt,
  };
}
