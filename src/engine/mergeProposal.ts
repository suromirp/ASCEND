// ASCEND: het voorstel om een gemiste krachttraining samen te voegen met een andere van dezelfde week (I-382 stap 4,
// besluit docs/beslissingen/2026-12-12-samenvoegen-basis.md). Nooit stil: altijd een PlanChangeProposal met Akkoord en
// Liever niet. Akkoord schrijft twee velden op twee rijen (via 'keep', engine/proposalEngine.ts#applyPlanChangeItems):
// `forgeAdd` op de gastheer en `mergedInto` op de gast, met een slot van het voorstel. Geen log, geen sjabloon.
// Ongedaan maken zet beide rijen terug zolang de gastheer niet gelogd is (engine/undoGuard.ts). Puur.
//
// Plaats (Pathfinder vooraf, besluit hoofdstuk Plaats in de app): op Vandaag als vervolg op het gemist-advies
// (adviceWeek.ts#missedAdvice, drie dagen), daarna alleen via Samenvoegen in het blad van de gemiste training in Week.

import type { PlanChangeItem, PlanChangeProposal } from '../models/planChange';
import { MUSCLE_LABEL, type MuscleGroup } from '../models/exercise';
import { formatWeekdayDateNL, weekdayShortNL } from '../utils/dates';
import type { PlannedSession } from '../models/training';
import { mergeHostOf } from './sessionMerge';
import { makeId } from '../utils/id';
import { forgeAddFor, type MergePlan } from './mergeSessions';
import type { Advice, MergeInputs } from './adviceShared';
import { resolveTimeCap } from './forgeTimeCap';
import { resolveStrengthSettings, type StrengthSettings } from './strengthSettings';
import { strengthTrainingOn } from './strengthTraining';

export const MERGE_RULE = 'MISSED-MERGE';
export const MERGE_WHY = 'Je spieren krijgen dezelfde zware lifts één keer deze week; wat wegvalt is vooral bijwerk.';

const dayShort = (iso: string) => `${weekdayShortNL(iso).toLowerCase()} ${Number(iso.slice(8, 10))}`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} en ${xs.at(-1)}`);

// De regels van het voorstel: wat er gebeurt, wat het kost en de tijd.
export function mergeText(plan: MergePlan, muscleName: (m: MuscleGroup) => string = (m) => lower(MUSCLE_LABEL[m])): { title: string; line: string; cost: string; short: string } {
  const g = plan.guestTemplate.name;
  const h = plan.hostTemplate.name;
  const day = formatWeekdayDateNL(plan.host.scheduledDate);
  const { before, after } = plan.minutes;
  const win = before - after;
  const line = `Je ${lower(g)} is gemist. Op ${day} kun je de zware lifts van ${lower(g)} en ${lower(h)} samen doen: ${after} minuten in plaats van ${before}.${win > 0 ? ` Je wint ${win} minuten.` : ''}`;
  const shortOf = plan.short.slice(0, 2).map((s) => `${s.sets} ${s.sets === 1 ? 'set' : 'sets'} ${muscleName(s.muscle)}`);
  const cost = `De losse oefeningen van beide trainingen vallen weg.${shortOf.length > 0 ? ` Je mist deze week ongeveer ${list(shortOf)}.` : ''}`;
  // Kort genoeg voor de melding na Akkoord en de rij in het blad op 360 px (Lookout).
  return { title: `${g} samengevoegd`, line, cost, short: `Samen met ${lower(h)}, ${dayShort(plan.host.scheduledDate)}` };
}

// De twee rijen van het voorstel. `at` en `proposalId` staan in beide velden, zodat de afleiding ze aan elkaar kan
// koppelen (engine/sessionMerge.ts#mergeHostOf).
export function mergeItems(plan: MergePlan, proposalId: string, at: string): PlanChangeItem[] {
  const generatedBy = ['engine/mergeProposal.ts', MERGE_RULE];
  const forgeAdd = forgeAddFor(plan, proposalId, at);
  return [
    // De gastheer krijgt de lengte van de samengevoegde training: Vandaag, Week en Forge noemen hetzelfde getal (Lookout).
    { plannedSessionId: plan.host.id, action: 'keep', forgeAdd, plannedMinutes: plan.minutes.after, reason: `Met de zware lifts van ${lower(plan.guestTemplate.name)}.`, generatedBy },
    { plannedSessionId: plan.guest.id, action: 'keep', mergedInto: { hostId: plan.host.id, at, proposalId }, reason: `Samengevoegd met ${lower(plan.hostTemplate.name)}.`, generatedBy },
  ];
}

// Het hele voorstel, voor het blad in Week.
export function mergeProposal(plan: MergePlan, now: Date = new Date()): PlanChangeProposal {
  const id = makeId('planchange');
  const text = mergeText(plan);
  return {
    id,
    trigger: 'sessions_merged',
    issue: text.title,
    changes: mergeItems(plan, id, now.toISOString()),
    alternatives: [],
    consequences: `${text.line} ${text.cost}`,
    explanation: MERGE_WHY,
    createdAt: now.toISOString(),
  };
}

// Een voorstel dat ook samenvoegt (het gemist-advies, adviceWeek.ts#missedAdvice): de velden wijzen naar het id van het
// voorstel zelf, zodat Akkoord twee rijen schrijft die bij elkaar horen. Zonder samenvoeging: hetzelfde voorstel.
export function withMergeIds(p: PlanChangeProposal): PlanChangeProposal {
  if (!p.changes.some((c) => c.forgeAdd || c.mergedInto)) return p;
  return {
    ...p,
    trigger: 'sessions_merged',
    changes: p.changes.map((c) => (c.forgeAdd ? { ...c, forgeAdd: { ...c.forgeAdd, proposalId: p.id } } : c.mergedInto ? { ...c, mergedInto: { ...c.mergedInto, proposalId: p.id } } : c)),
  };
}

// Wat samenvoegen uit je instellingen leest: aan of uit en de grens (Instellingen, Forge), je krachtmodel, je eigen duur
// per training en je tijdsgrens. Kracht bijhouden uit: niets.
export function mergeInputsOf(settings: {
  strengthModel?: StrengthSettings;
  sessionDurationEstimates?: Partial<Record<string, number>>;
  forgeCapStrength?: unknown;
  forgeCapLegs?: unknown;
  strengthTraining?: Parameters<typeof strengthTrainingOn>[0]['strengthTraining'];
}): MergeInputs {
  const s = resolveStrengthSettings(settings.strengthModel);
  return {
    on: s.mergeMissed && strengthTrainingOn({ strengthTraining: settings.strengthTraining }),
    cap: s.mergeCap,
    model: settings.strengthModel,
    durations: settings.sessionDurationEstimates,
    timeCap: resolveTimeCap({ forgeCapStrength: settings.forgeCapStrength, forgeCapLegs: settings.forgeCapLegs }),
  };
}


// De regel op een rij in Week (zoals catchUp.ts#catchUpNoteFor): op de gast "in benen a van do 12", op de gastheer
// "met de lifts van bovenlichaam a". Alleen als de samenvoeging nu geldt (`merged`, engine/sessionMerge.ts).
export function mergeNoteFor(
  s: PlannedSession,
  sessions: readonly PlannedSession[],
  merged: ReadonlySet<string>,
  nameOf: (templateId: string) => string | undefined,
): string | undefined {
  if (merged.has(s.id)) {
    const host = mergeHostOf(s, sessions);
    return host ? `samen op ${dayShort(host.scheduledDate)}` : undefined;
  }
  if (s.forgeAdd?.kind !== 'merge') return undefined;
  const from = s.forgeAdd.from;
  const guest = sessions.find((g) => from.includes(g.id) && merged.has(g.id) && mergeHostOf(g, sessions)?.id === s.id);
  return guest ? `met ${lower(nameOf(guest.templateId) ?? 'een gemiste training')}` : undefined;
}

// De regel in Forge en op de Vandaag-kaart van de gastheer: "Samengevoegd met Bovenlichaam A van dinsdag 10 november".
// Alleen als de samenvoeging nu geldt.
export function mergeHostLine(
  s: Pick<PlannedSession, 'id' | 'forgeAdd'> | undefined,
  sessions: readonly PlannedSession[],
  merged: ReadonlySet<string>,
  nameOf: (templateId: string) => string | undefined,
): string | undefined {
  if (!s || s.forgeAdd?.kind !== 'merge') return undefined;
  const from = s.forgeAdd.from;
  const guest = sessions.find((g) => from.includes(g.id) && merged.has(g.id) && mergeHostOf(g, sessions)?.id === s.id);
  return guest ? `Samengevoegd met ${nameOf(guest.templateId) ?? 'een gemiste training'} van ${formatWeekdayDateNL(guest.scheduledDate)}` : undefined;
}

// Het voorstel als advies, voor het blad Zo ziet je week eruit (components/ProposalSheet.tsx) vanuit Week.
export function mergeAdvice(plan: MergePlan, now: Date = new Date()): Advice {
  const text = mergeText(plan);
  return {
    id: `merge:${plan.guest.id}`,
    trigger: 'session_missed',
    ruleId: MERGE_RULE,
    title: text.title,
    lead: text.line,
    effect: `${text.line} ${text.cost}`,
    why: MERGE_WHY,
    priority: 2,
    proposal: mergeProposal(plan, now),
  };
}
