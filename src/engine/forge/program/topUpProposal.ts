// The proposal to add sets of a missed strength training to a later one of the same week. Always a proposal with
// Akkoord and Liever niet. Akkoord writes one field on one row: `forgeAdd` on the receiving training, with a lock of
// the proposal; no log and no template. Undo puts the row back as long as it is not logged (undoGuard.ts).

import type { PlanChangeItem, PlanChangeProposal } from '../../../models/planChange';
import { MUSCLE_LABEL, type MuscleGroup } from '../../../models/exercise';
import type { PlannedSession } from '../../../models/training';
import { formatWeekdayDateNL, weekdayInTextNL } from '../../../utils/dates';
import { makeId } from '../../../utils/id';
import type { Advice } from '../../today/adviceShared';
import { topUpForgeAdd, type TopUpPlan } from '../session/forgeShortfall';
import { topUpSetsOf } from '../../history/sessionMerge';

const TOP_UP_RULE = 'MISSED-TOPUP';
const TOP_UP_WHY = 'Voor spiergroei telt je weekvolume. Wat niet past vervalt; er komt niets bij in een volgende week.';

const dayShort = (iso: string) => `${weekdayInTextNL(iso)} ${Number(iso.slice(8, 10))}`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} en ${xs.at(-1)}`);
const setsWord = (n: number) => `${n} ${n === 1 ? 'set' : 'sets'}`;

/** The fact, what is added and what it costs the training. */
export function topUpText(plan: TopUpPlan, muscleName: (m: MuscleGroup) => string = (m) => lower(MUSCLE_LABEL[m])): { title: string; line: string; cost: string; short: string } {
  const added = plan.sets.after - plan.sets.before;
  const what = list(plan.muscles.map((m) => `${setsWord(m.sets)} ${muscleName(m.muscle)}`));
  const line = `Je ${lower(plan.missedTemplate.name)} is gemist. In ${lower(plan.hostTemplate.name)} van ${formatWeekdayDateNL(plan.host.scheduledDate)} kunnen ${what} erbij.`;
  // It says "binnen je tijdsgrens" only when there is a limit.
  const cost = `Die training gaat van ${plan.sets.before} naar ${plan.sets.after} sets${plan.limit > 0 ? ' en blijft binnen je tijdsgrens' : ''}.`;
  // Short enough for the row in the sheet at 360 px.
  return { title: 'Sets bijvullen', line, cost, short: `${setsWord(added)} in ${lower(plan.hostTemplate.name)}, ${dayShort(plan.host.scheduledDate)}` };
}

/** The one row of the proposal: the receiving training gets `forgeAdd`; day and status stay. */
export function topUpItems(plan: TopUpPlan, proposalId: string, at: string): PlanChangeItem[] {
  return [{
    plannedSessionId: plan.host.id,
    action: 'keep',
    forgeAdd: topUpForgeAdd(plan, proposalId, at),
    reason: `Bijgevuld voor ${lower(plan.missedTemplate.name)}.`,
    generatedBy: ['engine/topUpProposal.ts', TOP_UP_RULE],
  }];
}

function topUpProposal(plan: TopUpPlan, now: Date = new Date()): PlanChangeProposal {
  const id = makeId('planchange');
  const text = topUpText(plan);
  return {
    id,
    trigger: 'sets_topped_up',
    issue: text.title,
    changes: topUpItems(plan, id, now.toISOString()),
    alternatives: [],
    consequences: `${text.line} ${text.cost}`,
    explanation: TOP_UP_WHY,
    createdAt: now.toISOString(),
  };
}

/** The proposal as advice, for the sheet with Akkoord and Liever niet opened from Week. */
export function topUpAdvice(plan: TopUpPlan, now: Date = new Date()): Advice {
  const text = topUpText(plan);
  return {
    id: `topup:${plan.missed.id}`,
    trigger: 'session_missed',
    ruleId: TOP_UP_RULE,
    title: text.title,
    lead: text.line,
    effect: `${text.line} ${text.cost}`,
    why: TOP_UP_WHY,
    priority: 2,
    proposal: topUpProposal(plan, now),
  };
}

/**
 * The line on the receiving row in Week: "+4 sets bijgevuld", short enough for 360 px next to day and minutes. Only
 * as long as the addition holds, by the same test as forgeSlots.ts: the missed training got no log and was not
 * merged.
 */
export function topUpNoteFor(
  s: Pick<PlannedSession, 'forgeAdd'>,
  lapsed: (fromId: string) => boolean,
): string | undefined {
  const add = s.forgeAdd;
  if (add?.kind !== 'topup' || add.from.some(lapsed)) return undefined;
  return `+${setsWord(topUpSetsOf(add))} bijgevuld`;
}
