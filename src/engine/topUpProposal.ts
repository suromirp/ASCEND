// ASCEND: het voorstel om sets van een gemiste krachttraining bij te vullen in een latere van dezelfde week (I-387,
// besluit docs/beslissingen/2026-12-12-bijvullen.md). Nooit stil: altijd een PlanChangeProposal met Akkoord en Liever
// niet. Akkoord schrijft één veld op één rij (via 'keep', engine/proposalEngine.ts#applyPlanChangeItems): `forgeAdd`
// soort topup op de ontvangende training, met een slot van het voorstel. Geen log, geen sjabloon. Ongedaan maken zet
// de rij terug zolang hij niet gelogd is (engine/undoGuard.ts). Puur.
//
// Plaats: geen kaart op Vandaag (besluit samenvoegen-basis, Plaats in de app, punt 4). De rij Bijvullen in het blad van
// de gemiste training in Week opent dit voorstel; na Akkoord krijgt de ontvangende rij in Week een korte regel.

import type { PlanChangeItem, PlanChangeProposal } from '../models/planChange';
import { MUSCLE_LABEL, type MuscleGroup } from '../models/exercise';
import type { PlannedSession } from '../models/training';
import { formatWeekdayDateNL, weekdayShortNL } from '../utils/dates';
import { makeId } from '../utils/id';
import type { Advice } from './adviceShared';
import { topUpForgeAdd, type TopUpPlan } from './forgeShortfall';
import { topUpSetsOf } from './sessionMerge';

export const TOP_UP_RULE = 'MISSED-TOPUP';
export const TOP_UP_WHY = 'Voor spiergroei telt je weekvolume. Wat niet past vervalt; er komt niets bij in een volgende week.';

const dayShort = (iso: string) => `${weekdayShortNL(iso).toLowerCase()} ${Number(iso.slice(8, 10))}`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} en ${xs.at(-1)}`);
const setsWord = (n: number) => `${n} ${n === 1 ? 'set' : 'sets'}`;

// De regels van het voorstel: het feit, wat erbij komt en wat het de training kost.
export function topUpText(plan: TopUpPlan, muscleName: (m: MuscleGroup) => string = (m) => lower(MUSCLE_LABEL[m])): { title: string; line: string; cost: string; short: string } {
  const added = plan.sets.after - plan.sets.before;
  const what = list(plan.muscles.map((m) => `${setsWord(m.sets)} ${muscleName(m.muscle)}`));
  const line = `Je ${lower(plan.missedTemplate.name)} is gemist. In ${lower(plan.hostTemplate.name)} van ${formatWeekdayDateNL(plan.host.scheduledDate)} kunnen ${what} erbij.`;
  // Binnen je tijdsgrens alleen als er een grens is; anders alleen het feit (Warden).
  const cost = `Die training gaat van ${plan.sets.before} naar ${plan.sets.after} sets${plan.limit > 0 ? ' en blijft binnen je tijdsgrens' : ''}.`;
  // Kort genoeg voor de rij in het blad op 360 px.
  return { title: 'Sets bijvullen', line, cost, short: `${setsWord(added)} in ${lower(plan.hostTemplate.name)}, ${dayShort(plan.host.scheduledDate)}` };
}

// De ene rij van het voorstel: de ontvangende training krijgt `forgeAdd`, dag en status blijven.
export function topUpItems(plan: TopUpPlan, proposalId: string, at: string): PlanChangeItem[] {
  return [{
    plannedSessionId: plan.host.id,
    action: 'keep',
    forgeAdd: topUpForgeAdd(plan, proposalId, at),
    reason: `Bijgevuld voor ${lower(plan.missedTemplate.name)}.`,
    generatedBy: ['engine/topUpProposal.ts', TOP_UP_RULE],
  }];
}

export function topUpProposal(plan: TopUpPlan, now: Date = new Date()): PlanChangeProposal {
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

// Het voorstel als advies, voor het blad met Akkoord en Liever niet vanuit Week (components/ProposalSheet.tsx).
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

// De regel op de ontvangende rij in Week: "+4 sets voor bovenlichaam a". Alleen zolang het bijvullen geldt (dezelfde
// toets als engine/forgeSlots.ts: de gemiste training kreeg geen log en is niet samengevoegd).
export function topUpNoteFor(
  s: Pick<PlannedSession, 'forgeAdd'>,
  sessions: readonly PlannedSession[],
  logged: ReadonlySet<string | undefined>,
  merged: ReadonlySet<string>,
  nameOf: (templateId: string) => string | undefined,
): string | undefined {
  const add = s.forgeAdd;
  if (add?.kind !== 'topup' || add.from.some((id) => logged.has(id) || merged.has(id))) return undefined;
  const missed = sessions.find((g) => add.from.includes(g.id));
  return `+${setsWord(topUpSetsOf(add))} voor ${lower((missed && nameOf(missed.templateId)) ?? 'een gemiste training')}`;
}
