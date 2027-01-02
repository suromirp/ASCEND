// The proposal to merge a missed strength training into another one of the same week. Never silent: always Akkoord or
// Liever niet. Akkoord writes two fields, `forgeAdd` on the host and `mergedInto` on the guest, locked by the
// proposal; no log and no template changes. Undo puts both rows back as long as the host is not logged.

import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { MUSCLE_LABEL, type MuscleGroup } from '../../models/exercise';
import { formatWeekdayDateNL, weekdayInTextNL } from '../../utils/dates';
import type { PlannedSession } from '../../models/training';
import { mergeHostOf } from './sessionMerge';
import { makeId } from '../../utils/id';
import { forgeAddFor, type MergePlan } from './mergeSessions';
import type { Advice, MergeInputs } from '../today/adviceShared';
import { resolveTimeCap } from '../forge/session/forgeTimeCap';
import { resolveStrengthSettings } from '../forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../forge/program/strengthSettings/strengthSettingsShape';
import { strengthTrainingOn } from '../forge/program/strengthTraining';

export const MERGE_RULE = 'MISSED-MERGE';
const MERGE_WHY = 'Je spieren krijgen dezelfde zware lifts één keer deze week; wat wegvalt zijn vooral sets van kleinere oefeningen.';

const dayShort = (iso: string) => `${weekdayInTextNL(iso)} ${Number(iso.slice(8, 10))}`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} en ${xs.at(-1)}`);

export function mergeText(plan: MergePlan, muscleName: (m: MuscleGroup) => string = (m) => lower(MUSCLE_LABEL[m])): { title: string; line: string; cost: string; short: string } {
  const g = plan.guestTemplate.name;
  const h = plan.hostTemplate.name;
  const day = formatWeekdayDateNL(plan.host.scheduledDate);
  const { before, after } = plan.minutes;
  const win = before - after;
  const line = `Je ${lower(g)} is gemist. Op ${day} kun je de zware lifts van ${lower(g)} en ${lower(h)} samen doen: ${after} minuten in plaats van ${before}.${win > 0 ? ` Je wint ${win} minuten.` : ''}`;
  const shortOf = plan.short.slice(0, 2).map((s) => `${s.sets} ${s.sets === 1 ? 'set' : 'sets'} ${muscleName(s.muscle)}`);
  const cost = `De losse oefeningen van beide trainingen vallen weg.${shortOf.length > 0 ? ` Je mist deze week ongeveer ${list(shortOf)}.` : ''}`;
  // Short enough for the notice after Akkoord and the row in the sheet at 360 px.
  return { title: `${g} samengevoegd`, line, cost, short: `Samen met ${lower(h)}, ${dayShort(plan.host.scheduledDate)}` };
}

// Both fields carry `at` and `proposalId`, because `mergeHostOf` uses them to match the two rows.
export function mergeItems(plan: MergePlan, proposalId: string, at: string): PlanChangeItem[] {
  const generatedBy = ['engine/mergeProposal.ts', MERGE_RULE];
  const forgeAdd = forgeAddFor(plan, proposalId, at);
  return [
    // The host gets the duration of the merged training, so Vandaag, Week and Forge name the same number.
    { plannedSessionId: plan.host.id, action: 'keep', forgeAdd, plannedMinutes: plan.minutes.after, reason: `Met de zware lifts van ${lower(plan.guestTemplate.name)}.`, generatedBy },
    { plannedSessionId: plan.guest.id, action: 'keep', mergedInto: { hostId: plan.host.id, at, proposalId }, reason: `Samengevoegd met ${lower(plan.hostTemplate.name)}.`, generatedBy },
  ];
}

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

// The fields must point at the id of the proposal itself, so Akkoord writes two rows that belong together. A proposal
// without a merge comes back unchanged.
export function withMergeIds(p: PlanChangeProposal): PlanChangeProposal {
  if (!p.changes.some((c) => c.forgeAdd || c.mergedInto)) return p;
  return {
    ...p,
    trigger: 'sessions_merged',
    changes: p.changes.map((c) => (c.forgeAdd ? { ...c, forgeAdd: { ...c.forgeAdd, proposalId: p.id } } : c.mergedInto ? { ...c, mergedInto: { ...c.mergedInto, proposalId: p.id } } : c)),
  };
}

// With strength tracking off there is nothing.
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


// On the guest "in benen a van do 12", on the host "met de lifts van bovenlichaam a". Only while the merge holds
// (`merged`).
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

// "Samengevoegd met Bovenlichaam A van dinsdag 10 november", in Forge and on the host's card. Only while the merge
// holds.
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
