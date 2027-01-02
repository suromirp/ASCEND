// How much a change of the plan asks of you. 'hint': nothing on the calendar changes. 'notice': only the weeks from
// two weeks ahead change, and only in day or length. 'decision': it touches this or next week, adds or removes a session or
// makes it another training.
// The setting "Wijzigingen toepassen" then decides which of these are asked first and which are applied with a
// notice.

import { isRestTemplate } from '../history/sports';
import { plural } from '../../text/plural';
import { inDutch } from '../../text/language';
import { weekText } from '../../text/week';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { isDateInForecastRange } from './planningHorizon';
import { addDays, formatDateNL, mondayOfWeek, weekdayInTextNL } from '../../utils/dates';
import { capitalize } from '../../utils/capitalize';
import { topUpSetsOf } from '../history/sessionMerge';

export type ChangeImpactLevel = 'hint' | 'notice' | 'decision';
export type ChangeApplyMode = 'always_ask' | 'auto_small' | 'auto_all';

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
  const another = (i: PlanChangeItem) => !!i.templateId && !!i.plannedSessionId && i.templateId !== sessionById.get(i.plannedSessionId)?.templateId;
  if (touchesNearTerm || real.some((i) => i.action === 'remove' || i.action === 'add' || another(i))) return 'decision';
  return 'notice';
}

export function needsConfirmation(level: ChangeImpactLevel, mode: ChangeApplyMode): boolean {
  if (level === 'hint') return false;
  if (mode === 'always_ask') return true;
  if (mode === 'auto_small') return level === 'decision';
  return false;
}

/**
 * Every change the app wants to make by itself goes through this rule: ask first, or apply with a notice and undo.
 * Without a stored choice the advice holds, "Kleine wijzigingen automatisch".
 */
export function askBeforeApplying(items: PlanChangeItem[], sessions: PlannedSession[], asOf: string, mode: ChangeApplyMode | undefined): boolean {
  return needsConfirmation(classifyChangeImpact(items, sessions, asOf), mode ?? 'auto_small');
}

function shortDate(iso: string): string {
  return `${weekdayInTextNL(iso)} ${formatDateNL(iso)}`;
}

export function describeChanges(items: PlanChangeItem[], sessions: PlannedSession[], templates: SessionTemplate[]): string[] {
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const nameOf = (templateId: string | undefined) => (templateId ? templateById.get(templateId)?.name : undefined) ?? 'Sessie';
  const added = (what: string, date: string) => `${what} toegevoegd op ${shortDate(date)}`;
  const lines: string[] = [];
  // In date order, so that a long list reads like a calendar.
  const dateOf = (item: PlanChangeItem) => item.fromDate ?? item.newSessionDraft?.scheduledDate ?? (item.plannedSessionId ? sessionById.get(item.plannedSessionId)?.scheduledDate : undefined) ?? '';
  for (const item of [...items].sort((a, b) => dateOf(a).localeCompare(dateOf(b)))) {
    const session = item.plannedSessionId ? sessionById.get(item.plannedSessionId) : undefined;
    const name = nameOf(session?.templateId ?? item.newSessionDraft?.templateId);
    // A rest row is an empty day: nothing to read about it, except when a training takes its place.
    if (isRestTemplate(templateById.get(session?.templateId ?? item.newSessionDraft?.templateId ?? ''))) {
      const day = item.toDate ?? item.fromDate ?? session?.scheduledDate;
      if (day && item.templateId && !isRestTemplate(templateById.get(item.templateId))) lines.push(added(nameOf(item.templateId), day));
      continue;
    }
    switch (item.action) {
      case 'move':
      case 'swap': {
        const from = item.fromDate ?? session?.scheduledDate;
        if (!from || !item.toDate) break;
        // Another training on its day, or only another length.
        if (item.templateId && item.templateId !== session?.templateId) lines.push(`${name} op ${shortDate(from)} wordt ${nameOf(item.templateId)}${from !== item.toDate ? `, op ${shortDate(item.toDate)}` : ''}`);
        else if (from === item.toDate) lines.push(`${name} op ${shortDate(from)}: andere lengte`);
        else lines.push(`${name}: ${shortDate(from)} → ${shortDate(item.toDate)}${item.plannedMinutes !== undefined && item.plannedMinutes !== session?.plannedMinutes ? `, ${item.plannedMinutes} minuten` : ''}`);
        break;
      }
      case 'add':
        if (item.newSessionDraft) lines.push(added(name, item.newSessionDraft.scheduledDate));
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
        // What stays also gets a line, or the notice after "Akkoord" is empty: a merged or topped up training,
        // another length, or a training of yours that loses the mark of a period. Merging goes before length,
        // because the host gets a new length too.
        if (item.forgeAdd?.kind === 'topup' && session) lines.push(`${name} ${shortDate(session.scheduledDate)}: ${topUpSetsOf(item.forgeAdd)} ${plural(topUpSetsOf(item.forgeAdd), 'set', 'sets')} erbij`);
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

/** The lines of a notice. Only rest rows give none, and the notice would then count "0 trainingen". */
export function noticeLines(items: PlanChangeItem[], sessions: PlannedSession[], templates: SessionTemplate[]): string[] {
  const lines = describeChanges(items, sessions, templates);
  return lines.length > 0 ? lines : [inDutch(() => weekText.nothingMoved)];
}

/**
 * Most items of the weekly prescription only adjust the content of a session, so those are counted apart from
 * moves, additions and removals.
 */
export function prescriptionSummary(items: PlanChangeItem[]): string {
  const content = items.filter((c) => c.action === 'replace' || c.action === 'reduce').length;
  const structural = items.length - content;
  const parts: string[] = [];
  if (structural > 0) parts.push(`${structural} ${structural === 1 ? 'training verplaatst, toegevoegd of vervallen' : 'trainingen verplaatst, toegevoegd of vervallen'}`);
  if (content > 0) parts.push(`${content === 1 ? 'de inhoud van 1 training' : `de inhoud van ${content} trainingen`} in de komende weken bijgesteld`);
  const text = parts.join(', ');
  return capitalize(text);
}

/** Up to this day a proposal lists its changes one by one: two weeks from the first change, so one far ahead shows as rows too. */
export const listedUntil = (changes: Parameters<typeof firstChangeDate>[0], today: string): string => addDays(mondayOfWeek(firstChangeDate(changes) ?? today), 13);

function firstChangeDate(changes: readonly { action: string; fromDate?: string; toDate?: string }[]): string | undefined {
  const days = changes.filter((c) => c.action !== 'keep').flatMap((c) => [c.fromDate, c.toDate]).filter((d): d is string => !!d);
  return days.length > 0 ? days.sort()[0] : undefined;
}
