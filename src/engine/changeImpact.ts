// ASCEND — how much a plan change asks of the user (feedback pattern,
// Fase 2). Three levels, one rule set, used by every flow that changes
// the calendar:
//
//   hint      nothing on the calendar changes — just tell the user
//   notice    only the forecast range (week +2 on) changes, nothing is
//             removed: apply, show what changed, offer "ongedaan maken"
//   decision  touches this week or next week, or removes a session:
//             the user decides first (blocking sheet)
//
// The user's "Wijzigingen toepassen" setting then decides how many of
// those levels get asked vs. applied with a notice. Never a new planning
// rule — this only classifies what engine/ already proposed.

import type { PlanChangeItem } from '../models/planChange';
import type { PlannedSession, SessionTemplate } from '../models/training';
import { isDateInForecastRange } from './planningHorizon';
import { weekdayShortNL, formatDateNL } from '../utils/dates';
import { capitalize } from '../utils/capitalize';
import { topUpSetsOf } from './sessionMerge';

export type ChangeImpactLevel = 'hint' | 'notice' | 'decision';
export type ChangeApplyMode = 'always_ask' | 'auto_small' | 'auto_all';

export const CHANGE_APPLY_MODE_LABEL: Record<ChangeApplyMode, { label: string; note: string }> = {
  always_ask: { label: 'Altijd eerst vragen', note: 'Elke wijziging komt eerst als voorstel en wacht op jouw akkoord. Alleen de weekcontrole zet wat er automatisch gepland was meteen recht, met de melding Planning bijgewerkt die je ongedaan kunt maken.' },
  auto_small: { label: 'Kleine wijzigingen automatisch', note: 'Weken verder weg gaan vanzelf, met een melding die je ongedaan kunt maken. Deze en volgende week, of iets schrappen, vraagt altijd eerst.' },
  auto_all: { label: 'Alles automatisch, met melding', note: 'Alles gaat direct, met achteraf een melding van wat er veranderde en ongedaan maken.' },
};

function itemDates(item: PlanChangeItem, sessionById: Map<string, PlannedSession>): string[] {
  const dates = [item.fromDate, item.toDate, item.newSessionDraft?.scheduledDate];
  if (item.plannedSessionId) dates.push(sessionById.get(item.plannedSessionId)?.scheduledDate);
  return dates.filter((d): d is string => Boolean(d));
}

export function classifyChangeImpact(items: PlanChangeItem[], sessions: PlannedSession[], asOf: string): ChangeImpactLevel {
  const real = items.filter((i) => i.action !== 'keep');
  if (real.length === 0) return 'hint';
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const touchesNearTerm = real.some((i) => itemDates(i, sessionById).some((d) => !isDateInForecastRange(d, asOf)));
  if (touchesNearTerm || real.some((i) => i.action === 'remove')) return 'decision';
  return 'notice';
}

export function needsConfirmation(level: ChangeImpactLevel, mode: ChangeApplyMode): boolean {
  if (level === 'hint') return false;
  if (mode === 'always_ask') return true;
  if (mode === 'auto_small') return level === 'decision';
  return false;
}

// The one rule every change the app wants to make by itself goes through (a
// setting, the weekly prescription): ask first, or apply with a notice and
// undo. Without a stored choice: the advice, Kleine wijzigingen automatisch
// (docs/beslissingen/2026-10-23-wijzigingen-doet-wat-het-zegt.md).
export function askBeforeApplying(items: PlanChangeItem[], sessions: PlannedSession[], asOf: string, mode: ChangeApplyMode | undefined): boolean {
  return needsConfirmation(classifyChangeImpact(items, sessions, asOf), mode ?? 'auto_small');
}

function shortDate(iso: string): string {
  return `${weekdayShortNL(iso).toLowerCase()} ${formatDateNL(iso)}`;
}

// Plain Dutch lines, one per change: what, and from/to where.
export function describeChanges(items: PlanChangeItem[], sessions: PlannedSession[], templates: SessionTemplate[]): string[] {
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const nameOf = (templateId: string | undefined) => (templateId ? templateById.get(templateId)?.name : undefined) ?? 'Sessie';
  const lines: string[] = [];
  // In date order, so a long list reads like a calendar.
  const dateOf = (item: PlanChangeItem) => item.fromDate ?? item.newSessionDraft?.scheduledDate ?? (item.plannedSessionId ? sessionById.get(item.plannedSessionId)?.scheduledDate : undefined) ?? '';
  for (const item of [...items].sort((a, b) => dateOf(a).localeCompare(dateOf(b)))) {
    const session = item.plannedSessionId ? sessionById.get(item.plannedSessionId) : undefined;
    const name = nameOf(session?.templateId ?? item.newSessionDraft?.templateId);
    switch (item.action) {
      case 'move':
      case 'swap': {
        const from = item.fromDate ?? session?.scheduledDate;
        if (!from || !item.toDate) break;
        // Another training on its day (a long run that becomes a mountain hike), or only another length.
        if (item.templateId && item.templateId !== session?.templateId) lines.push(`${name} op ${shortDate(from)} wordt ${nameOf(item.templateId)}${from !== item.toDate ? `, op ${shortDate(item.toDate)}` : ''}`);
        else if (from === item.toDate) lines.push(`${name} op ${shortDate(from)}: andere lengte`);
        else lines.push(`${name}: ${shortDate(from)} → ${shortDate(item.toDate)}`);
        break;
      }
      case 'add':
        if (item.newSessionDraft) lines.push(`${name} toegevoegd op ${shortDate(item.newSessionDraft.scheduledDate)}`);
        break;
      case 'remove':
        if (session) lines.push(`${name} op ${shortDate(session.scheduledDate)} vervalt`);
        break;
      case 'reduce':
        if (session) lines.push(`${name} op ${shortDate(session.scheduledDate)} wordt lichter`);
        break;
      case 'replace':
        if (session) lines.push(`${name} op ${shortDate(session.scheduledDate)} krijgt een andere invulling`);
        break;
      case 'keep':
        // A training you moved yourself loses the mark of a period (engine/leaveProposal.ts):
        // say that it stays, so the notice after Akkoord is never empty.
        // Alleen een andere lengte (Langer en rijd, I-185): zeg hoeveel, anders zegt de melding "0 trainingen aangepast".
        // Samenvoegen (I-382): één korte regel op de gastheer; de gast staat erin. Voor de lengte, die hij ook krijgt.
        // Bijvullen (I-387): hoeveel sets erbij, op de ontvangende training.
        if (item.forgeAdd?.kind === 'topup' && session) lines.push(`${name} ${shortDate(session.scheduledDate)}: ${topUpSetsOf(item.forgeAdd)} sets erbij`);
        else if (item.forgeAdd && session) lines.push(`${name} ${shortDate(session.scheduledDate)}: samen met ${item.forgeAdd.from.map((id) => nameOf(sessionById.get(id)?.templateId)).join(' en ')}`);
        else if (item.plannedMinutes !== undefined && session) lines.push(`${name} op ${shortDate(session.scheduledDate)}: ${item.fromMinutes !== undefined ? `${item.fromMinutes} → ` : ''}${item.toMinutes ?? item.plannedMinutes} minuten`);
        else if (item.leave === null && session) lines.push(`${name} op ${shortDate(session.scheduledDate)} blijft staan${item.restore ? ', weer op gewone lengte' : ''}`);
        break;
      default:
        break;
    }
  }
  return lines;
}

// The one line of the notice after the weekly prescription ran. Most of its
// items only adjust the content of a session in the weeks ahead (a replace);
// those are not "85 sessies aangepast". Moves, additions and removals are
// counted on their own.
export function prescriptionSummary(items: PlanChangeItem[]): string {
  const content = items.filter((c) => c.action === 'replace' || c.action === 'reduce').length;
  const structural = items.length - content;
  const parts: string[] = [];
  if (structural > 0) parts.push(`${structural} ${structural === 1 ? 'training verplaatst, toegevoegd of vervallen' : 'trainingen verplaatst, toegevoegd of vervallen'}`);
  if (content > 0) parts.push(`${content === 1 ? 'de inhoud van 1 training' : `de inhoud van ${content} trainingen`} in de komende weken bijgesteld`);
  const text = parts.join(', ');
  return capitalize(text);
}

// The earliest day a proposal changes (moved from or to), skipping what it only keeps.
export function firstChangeDate(changes: readonly { action: string; fromDate?: string; toDate?: string }[]): string | undefined {
  const days = changes.filter((c) => c.action !== 'keep').flatMap((c) => [c.fromDate, c.toDate]).filter((d): d is string => !!d);
  return days.length > 0 ? days.sort()[0] : undefined;
}
