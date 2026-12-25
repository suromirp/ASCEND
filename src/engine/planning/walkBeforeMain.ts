// The day before your main trek: no hike and no long run, but a short walk, as before the other treks
// (engine/running/walkBeforeTrek.ts). A plan from before this keeps its training until your "Akkoord"
// (AppSettings.walkBeforeMain): on a proposal about that trek, or on the offer of planUpdateOffer.ts.
// Decision: ascend-admin/docs/decisions/2026-12-24-the-plan-never-changes-unasked.md. Pure.

import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { goalsText } from '../../text/goals';
import { inDutch } from '../../text/language';
import { addDays } from '../../utils/dates';
import { goalKindOf } from '../goals/goalLabels';
import { mainGoal } from '../goals/mainGoal';
import { asksWalkBefore, isWalkBefore, walkBeforeTrek } from '../running/walkBeforeTrek';
import { previewBetween, type PreviewMove } from './proposalPreview';
import { plannedMinutesOf } from './substitutions';
import { isTrek, type DatedGoal } from './trekPhases';

type Milestones = readonly Pick<GoalMilestone, 'goalId'>[];

export const walkBeforeMainConsent = { walkBeforeMain: 'agreed' as const };
export const walkBeforeMainOn = (settings: { walkBeforeMain?: unknown } | undefined): boolean => settings?.walkBeforeMain === 'agreed';
export const walkBeforeOfferId = (goalId: string): string => `walk-before:${goalId}`;

/** The main goal, when it is a trek that still has to start. */
export function mainTrekAhead(goals: readonly TrainingGoal[], milestones: Milestones, today: string): DatedGoal | undefined {
  const main = mainGoal(goals, new Set(milestones.map((m) => m.goalId)));
  return main?.status === 'active' && main.targetDate && main.targetDate > today && isTrek(main) ? { ...main, targetDate: main.targetDate } : undefined;
}

/** The program with the day of that walk, which every planning run and proposal reads. Without your Akkoord, or without a trek ahead, the field goes. */
export function withWalkBefore(program: Program, goals: readonly TrainingGoal[], milestones: Milestones, settings: { walkBeforeMain?: unknown }, today: string): Program {
  const { walkBefore: _old, ...rest } = program;
  void _old;
  const trek = walkBeforeMainOn(settings) ? mainTrekAhead(goals, milestones, today) : undefined;
  return trek ? { ...rest, walkBefore: addDays(trek.targetDate, -1) } : rest;
}

/** Whether a proposal about a goal brings that Akkoord: the main trek is new, or gets another day or kind. After "Liever niet" only another day asks again. */
export function bringsWalkBefore(now: DatedGoal | undefined, was: DatedGoal | undefined, declined: (offerId: string) => boolean): boolean {
  if (!now) return false;
  if (now.id === was?.id && now.targetDate === was.targetDate) return !declined(walkBeforeOfferId(now.id)) && goalKindOf(now) !== goalKindOf(was);
  return true;
}

/** What it changes, for a proposal: only when a hike or a long run of that day becomes the walk, and not one that was that walk already. */
export function walkBeforeLines(trek: DatedGoal | undefined, was: readonly PlannedSession[], rows: readonly PlannedSession[], templates: readonly SessionTemplate[]): string[] {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const eve = trek && addDays(trek.targetDate, -1);
  return trek && rows.some((s) => isWalkBefore(s, byId) && s.scheduledDate === eve) && !was.some((s) => isWalkBefore(s, byId) && s.scheduledDate === eve) ? inDutch(() => [goalsText.trek.eve(trek.name)]) : [];
}

/** The offer for a plan from before this, only while a hike or a long run stands on that day. */
export function walkBeforeOffer(facts: { settings: { walkBeforeMain?: unknown }; goals: readonly TrainingGoal[]; milestones: Milestones; today: string; planned: readonly PlannedSession[]; templates: readonly SessionTemplate[]; logs: readonly { plannedSessionId?: string }[] }): DatedGoal | undefined {
  const trek = walkBeforeMainOn(facts.settings) ? undefined : mainTrekAhead(facts.goals, facts.milestones, facts.today);
  if (!trek) return undefined;
  const byId = new Map(facts.templates.map((t) => [t.id, t]));
  const done = new Set(facts.logs.map((l) => l.plannedSessionId));
  const eve = addDays(trek.targetDate, -1);
  return facts.planned.some((s) => s.scheduledDate === eve && s.status !== 'skipped' && !done.has(s.id) && asksWalkBefore(s, byId)) ? trek : undefined;
}

/** What that offer changes, as rows to show before you answer. The planning run itself makes the walk, so both say the same. */
export function walkBeforeMoves(trek: DatedGoal, { planned, templates, logs, program }: { planned: readonly PlannedSession[]; templates: SessionTemplate[]; logs: readonly { plannedSessionId?: string }[]; program: Program | null | undefined }): PreviewMove[] {
  if (!program) return [];
  const byId = new Map(templates.map((t) => [t.id, t]));
  const done = new Set(logs.map((l) => l.plannedSessionId));
  const eve = addDays(trek.targetDate, -1);
  const open = planned.filter((s) => s.scheduledDate === eve && s.status !== 'skipped' && !done.has(s.id));
  const walks = new Map<string, PlannedSession>();
  walkBeforeTrek(open, [], { ...program, walkBefore: eve }, walks, [], byId);
  return previewBetween(open, open.map((s) => walks.get(s.id) ?? s), templates, undefined, [], program).moves.map((move) => {
    const was = open.find((s) => s.id === move.sessionId);
    const template = was && byId.get(was.templateId);
    return was && template ? { ...move, wasMinutes: plannedMinutesOf(was, template, program) } : move;
  });
}
