// The card on Vandaag for what the weekly prescription would change. Its id says which kinds of training it adds and
// for which goals, so that "Liever niet" also holds next week, when the same question would come with other days. Pure.

import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { SessionTemplate } from '../../models/training';
import type { TrainingGoal } from '../../models/goals';
import { inDutch } from '../../text/language';
import { weekText } from '../../text/week';
import { formatShortDateNL, formatWeekdayDateNL } from '../../utils/dates';
import { stringHashKey } from '../../utils/stringHash';
import type { Advice } from '../today/adviceEngine';
import type { StoredResponse } from './learning';

const ADDS = 'planner-add';
export const PLANNER_RULE = 'WEEKLY-PRESCRIPTION';

/** The goals that steer now. Another goal, another day or a goal that asks for something else makes it a new question. */
const goalsKey = (goals: readonly TrainingGoal[]): string =>
  stringHashKey(goals.filter((g) => g.status === 'active').map((g) => JSON.stringify([g.id, g.kind, g.targetDate, g.requirements, g.details])).sort().join('|'));

export function plannerCardId(changes: readonly PlanChangeItem[], goals: readonly TrainingGoal[]): string {
  const signature = stringHashKey(changes.map((c) => `${c.action}:${c.plannedSessionId ?? c.newSessionDraft?.templateId}:${c.toDate ?? c.newSessionDraft?.scheduledDate ?? ''}`).sort().join('|'));
  const kinds = [...new Set(changes.flatMap((c) => (c.action === 'add' && c.newSessionDraft ? [c.newSessionDraft.templateId] : [])))].sort();
  return kinds.length > 0 ? `${ADDS}:${goalsKey(goals)}:${kinds.join('+')}:${signature}` : `planner:${signature}`;
}

/** The kinds of training you said no to for the goals of now. */
export function declinedKinds(responses: Readonly<Record<string, StoredResponse>> | undefined, goals: readonly TrainingGoal[]): Set<string> {
  const from = `${ADDS}:${goalsKey(goals)}:`;
  return new Set(Object.entries(responses ?? {})
    .filter(([id, r]) => r?.response === 'declined' && id.startsWith(from))
    .flatMap(([id]) => id.slice(from.length).split(':')[0].split('+')));
}

/** False when a goal changed since the card was made: its question is then about a plan that is no longer there. */
export const plannerCardHolds = (id: string, goals: readonly TrainingGoal[]): boolean => !id.startsWith(`${ADDS}:`) || id.startsWith(`${ADDS}:${goalsKey(goals)}:`);

/** "6 keer Bergop wandelen erbij, van vr 12 maart tot en met vr 7 mei." One sentence per kind, the most frequent first. */
function addedLines(changes: readonly PlanChangeItem[], templates: readonly SessionTemplate[]): string[] {
  const days = new Map<string, string[]>();
  for (const c of changes) {
    if (c.action !== 'add' || !c.newSessionDraft) continue;
    const { templateId, scheduledDate } = c.newSessionDraft;
    days.set(templateId, [...(days.get(templateId) ?? []), scheduledDate]);
  }
  return [...days].sort(([, a], [, b]) => b.length - a.length).map(([templateId, dates]) => {
    const name = templates.find((t) => t.id === templateId)?.name ?? weekText.planner.training;
    const [first, last] = [dates.reduce((a, b) => (a < b ? a : b)), dates.reduce((a, b) => (a > b ? a : b))].map(formatWeekdayDateNL);
    return dates.length === 1 ? weekText.planner.addedOnce(name, first) : weekText.planner.added(name, dates.length, first, last);
  });
}

/** The same in one line for Vandaag, which shows two lines at most: how many, and between which days. */
function addedBrief(changes: readonly PlanChangeItem[]): string {
  const days = changes.flatMap((c) => (c.action === 'add' && c.newSessionDraft ? [c.newSessionDraft.scheduledDate] : [])).sort();
  return weekText.planner.brief(days.length, formatShortDateNL(days[0]), formatShortDateNL(days[days.length - 1]));
}

/** The question itself: what comes on top and when, every day in the list below it, and how far "Liever niet" reaches. */
export const plannerCard = ({ proposal, realChanges, templates, goals }: {
  proposal: PlanChangeProposal; realChanges: PlanChangeItem[]; templates: SessionTemplate[]; goals: readonly TrainingGoal[];
}): Advice => inDutch(() => {
  const text = weekText.planner;
  const added = addedLines(realChanges, templates);
  const others = realChanges.filter((c) => c.action !== 'add').length;
  const lead = added.length > 0 ? [...added, ...(others > 0 ? [text.others(others)] : [])].join(' ') : text.changes(realChanges.length);
  return {
    id: plannerCardId(realChanges, goals),
    trigger: 'plan_update',
    ruleId: PLANNER_RULE,
    title: added.length > 0 && others === 0 ? text.addTitle : text.title,
    effect: added.length > 0 ? `${lead} ${text.declineReach}` : lead,
    lead,
    ...(added.length > 0 ? { brief: addedBrief(realChanges), tip: text.declineReach } : {}),
    why: `${text.why} ${proposal.explanation}`,
    // The highest number comes first. A question about the plan itself goes before, because its answer changes this one.
    priority: 1,
    proposal,
  };
});
