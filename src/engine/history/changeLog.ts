// Makes the append-only PlanChangeProposal trail readable: what ASCEND changed on the calendar, when and why. It only
// reads; nothing is stored or rewritten.

import { isWeekReplan } from '../week/weekReplanMark';
import { REENTRY_UNDONE_TITLE, reentryAdjustments, reentryWeekNote, type ReentryWeek } from '../body/reentry';
import type { PlanChangeItem, PlanChangeProposal, EngineEvent } from '../../models/planChange';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { caughtUpMap } from '../week/catchUp';
import { capitalize } from '../../utils/capitalize';
import { addDays, formatDateNL, localDateOf, weekdayInTextNL, weekdayLongNL } from '../../utils/dates';

function revertedIds(proposals: PlanChangeProposal[]): Set<string> {
  return new Set(proposals.map((p) => p.revertsProposalId).filter((id): id is string => Boolean(id)));
}

/**
 * One window for "Aangepast door ASCEND": the row in Week, the sheet behind it and the word on the day row all read
 * this outcome, so there are never two numbers. In doubt there is no line. A line needs a change the app thought of
 * itself, that still stands and really differs from before. Replanning the week yourself and the first plan for a new
 * goal are no adjustment, and neither is the weekly filling in of the content. A row with your lock, or that of
 * another proposal, gets no line, and neither does a training that Week does not show as a row.
 */

export const ADJUST_WINDOW_DAYS = 14;

// The system can apply these by itself, but you may also have accepted one. It is "vanzelf" only when it was recorded
// at the moment it was calculated, or without changes; more than 10 seconds in between is your Akkoord.
const AUTO_TRIGGERS = new Set<EngineEvent>(['weekly_prescription_computed', 'strength_program_changed', 'plan_check']);
const ASK_SECONDS = 10;

export interface WeekAdjustment {
  sessionId: string;
  name: string;
  // "van vr 13 naar za 14" or "erbij op zo 15".
  what: string;
  // Where the training stands now.
  date: string;
  reason: string;
  // When it was decided.
  at: string;
  // Empty when the log cannot say for certain.
  how?: 'akkoord' | 'vanzelf';
  // A gentler return: only the durations, undone for the whole week at once.
  reentry?: ReentryWeek;
}

const dayShort = (iso: string) => `${weekdayInTextNL(iso)} ${Number(iso.slice(8, 10))}`;

function notAChange(p: PlanChangeProposal): boolean {
  // A week with only what matters most is the user's own choice, not something ASCEND changed.
  return p.trigger === 'goal_created' || p.trigger === 'week_floor' || isWeekReplan(p);
}

function howDecided(p: PlanChangeProposal): WeekAdjustment['how'] {
  if (!p.resolvedAt) return undefined;
  const gap = Math.abs(Date.parse(p.resolvedAt) - Date.parse(p.createdAt)) / 1000;
  if (!Number.isFinite(gap)) return undefined;
  if (gap > ASK_SECONDS) return 'akkoord';
  const storedByApp = p.resolvedAt === p.createdAt || p.changes.length === 0;
  return AUTO_TRIGGERS.has(p.trigger) && storedByApp ? 'vanzelf' : undefined;
}

// "Dinsdag 10 november, na jouw Akkoord" or "Dinsdag 10 november, vanzelf met een melding".
export function decidedLine(a: Pick<WeekAdjustment, 'at' | 'how'>): string {
  const day = localDateOf(a.at);
  const date = `${capitalize(weekdayLongNL(day))} ${formatDateNL(day)}`;
  if (a.how === 'akkoord') return `${date}, na jouw Akkoord`;
  if (a.how === 'vanzelf') return `${date}, vanzelf met een melding`;
  return date;
}

export function weekAdjustments(
  proposals: PlanChangeProposal[],
  sessions: PlannedSession[],
  templates: SessionTemplate[],
  weekStart: string,
  asOf: string,
  // The gentler returns you accepted (AppSettings.reentryWeeks). They change no row, so the changes of a proposal do
  // not hold them.
  reentryWeeks?: unknown,
  // Whether the return really made this row shorter: a run can be held back further by what you ran lately.
  shorter: (s: PlannedSession) => boolean = () => true,
): WeekAdjustment[] {
  const since = addDays(asOf, -ADJUST_WINDOW_DAYS);
  const weekEnd = addDays(weekStart, 6);
  const reverted = revertedIds(proposals);
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const caughtUp = caughtUpMap(sessions);
  const latest = new Map<string, WeekAdjustment>();
  // How a training stood before ASCEND first touched it in the window.
  const origin = new Map<string, { date: string; skipped: boolean }>();

  const accepted = proposals
    // The window and the order read the same moment: when it was decided.
    .filter((p) => p.resolution === 'accepted' && !p.revertsProposalId && !reverted.has(p.id) && localDateOf(p.resolvedAt ?? p.createdAt) >= since)
    .sort((a, b) => (a.resolvedAt ?? a.createdAt).localeCompare(b.resolvedAt ?? b.createdAt));

  for (const p of accepted) {
    const own = (c: PlanChangeItem): PlannedSession | undefined => {
      if (c.plannedSessionId) return sessionById.get(c.plannedSessionId);
      const d = c.newSessionDraft;
      if (!d) return undefined;
      const same = sessions.filter((s) => s.templateId === d.templateId && s.scheduledDate === d.scheduledDate && s.status !== 'skipped');
      return same.find((s) => s.lock?.proposalId === p.id) ?? (same.length === 1 ? same[0] : undefined);
    };

    if (notAChange(p)) {
      for (const c of p.changes) {
        const s = own(c);
        if (s) { latest.delete(s.id); origin.delete(s.id); }
      }
      continue;
    }

    // An addition that belongs to a removal of the same training on the same day, or that stands next to a removal
    // that can no longer be read, is no change or doubtful.
    const removedHere = p.changes.filter((c) => c.action === 'remove' && c.plannedSessionId);
    const pairKey = (templateId: string, date: string) => `${templateId}|${date}`;
    const removedKeys = new Set(removedHere.map((c) => sessionById.get(c.plannedSessionId!)).filter((s): s is PlannedSession => !!s).map((s) => pairKey(s.templateId, s.scheduledDate)));
    const unreadableRemove = removedHere.some((c) => !sessionById.has(c.plannedSessionId!));
    const paired = new Set<PlanChangeItem>();
    for (const c of p.changes) {
      const d = c.action === 'add' && !c.plannedSessionId ? c.newSessionDraft : undefined;
      if (!d) continue;
      const key = pairKey(d.templateId, d.scheduledDate);
      if (removedKeys.has(key) || unreadableRemove) {
        paired.add(c);
        for (const r of removedHere) {
          const s = sessionById.get(r.plannedSessionId!);
          if (s && pairKey(s.templateId, s.scheduledDate) === key) paired.add(r);
        }
      }
    }

    for (const c of p.changes) {
      if (c.action === 'keep') continue;
      // The weekly round fills in the content of the coming trainings; that is the plan doing its work. What it moves,
      // adds or drops does count.
      if (p.trigger === 'weekly_prescription_computed' && (c.action === 'replace' || c.action === 'reduce')) continue;
      const s = own(c);
      if (!s) continue;
      // What ASCEND did with this training earlier in the window. A new row stood nowhere, hence the empty date.
      const known = origin.get(s.id);
      if (!known) origin.set(s.id, { date: c.action === 'add' && !c.plannedSessionId ? '' : c.fromDate ?? s.scheduledDate, skipped: c.action === 'add' && !!c.plannedSessionId });
      const drop = () => latest.delete(s.id);
      const undoneByNow = () => { drop(); origin.delete(s.id); };
      if (paired.has(c)) { drop(); continue; }
      // Somebody else put it there afterwards: you, or another proposal.
      if (s.lock?.by === 'user' || (s.lock?.proposalId && s.lock.proposalId !== p.id)) { drop(); continue; }

      let what: string | undefined;
      switch (c.action) {
        case 'add': {
          const date = c.newSessionDraft?.scheduledDate ?? c.toDate;
          if (s.status === 'skipped' || !date || s.scheduledDate !== date) break;
          // ASCEND took it off this day earlier in the window and now it is back: nothing changed on balance.
          if (c.plannedSessionId && known && !known.skipped && known.date === date) { undoneByNow(); continue; }
          what = c.plannedSessionId ? `weer op ${dayShort(date)}` : `erbij op ${dayShort(date)}`;
          break;
        }
        case 'remove':
          // ASCEND added it earlier in the window and now it is gone: nothing changed on balance.
          if (known && known.date === '') { undoneByNow(); continue; }
          if (s.status === 'skipped') what = `vervalt op ${dayShort(s.scheduledDate)}`;
          break;
        case 'move':
        case 'swap': {
          if (s.status === 'skipped' || !c.toDate || s.scheduledDate !== c.toDate) break;
          if (c.templateId && c.templateId !== s.templateId) break;
          const from = c.fromDate ?? known?.date;
          if (from && from !== c.toDate) {
            // Back on the day where ASCEND found it: nothing changed on balance.
            if (known && known.date === c.toDate && !known.skipped && !c.templateId) { undoneByNow(); continue; }
            what = `van ${dayShort(from)} naar ${dayShort(c.toDate)}`;
          } else what = c.templateId ? `andere invulling op ${dayShort(c.toDate)}` : `andere lengte op ${dayShort(c.toDate)}`;
          break;
        }
        case 'reduce':
          if (s.status !== 'skipped') what = `lichter op ${dayShort(s.scheduledDate)}`;
          break;
        case 'replace':
          if (s.status !== 'skipped') what = `andere invulling op ${dayShort(s.scheduledDate)}`;
          break;
        default:
          break;
      }
      if (!what) { drop(); continue; }
      latest.set(s.id, {
        sessionId: s.id,
        name: templateById.get(s.templateId)?.name ?? 'Training',
        what,
        date: s.scheduledDate,
        reason: c.reason || p.issue,
        at: p.resolvedAt ?? p.createdAt,
        how: howDecided(p),
      });
    }
  }

  // Every training in those seven days gets shorter. Another line of ASCEND for the same training goes first, and its
  // reason does not name the return again.
  const reentryAt = (from: string) => accepted.filter((p) => p.trigger === 'reentry_planned' && p.issue !== REENTRY_UNDONE_TITLE).map((p) => p.resolvedAt ?? p.createdAt).filter((at) => localDateOf(at) <= from).at(-1);
  for (const w of reentryAdjustments(reentryWeeks)) {
    if (w.until < weekStart || w.from > weekEnd) continue;
    for (const s of sessions) {
      if (s.status === 'skipped' || s.scheduledDate < w.from || s.scheduledDate > w.until || latest.has(s.id) || !shorter(s)) continue;
      if (templateById.get(s.templateId)?.type === 'recovery') continue;
      latest.set(s.id, {
        sessionId: s.id,
        name: templateById.get(s.templateId)?.name ?? 'Training',
        what: `korter op ${dayShort(s.scheduledDate)}`,
        date: s.scheduledDate,
        reason: reentryWeekNote(w, reentryWeeks),
        at: reentryAt(w.from) ?? `${w.from}T00:00:00`,
        how: 'akkoord',
        reentry: w,
      });
    }
  }

  // Only what Week shows as a row in this week.
  const shown = (s: PlannedSession | undefined) => !!s && s.scheduledDate >= weekStart && s.scheduledDate <= weekEnd
    && !(s.status === 'skipped' && (caughtUp.has(s.id) || templateById.get(s.templateId)?.type === 'recovery' || s.leave?.role === 'dropped'));
  return [...latest.values()]
    .filter((a) => shown(sessionById.get(a.sessionId)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

export function adjustmentsSub(n: number, current: boolean): string {
  return `${n} ${n === 1 ? 'training' : 'trainingen'}${current ? ' deze week' : ''}`;
}

// The trainings that get the word "aangepast" on the day row.
export function adjustedIdsOf(adjustments: WeekAdjustment[]): Set<string> {
  return new Set(adjustments.map((a) => a.sessionId));
}
