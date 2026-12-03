// ASCEND: adding or removing a period of free days, a holiday or a trek is
// a proposal with Akkoord, never a silent change of the planning. This turns
// the planning run (engine/planPass.ts, with the period in it) into the
// items of a PlanChangeProposal: what moves, what is let go, what is added.
// The proposal sheet previews them with the same planning run, so what it
// shows is what you get (engine/proposalPreview.ts), and a second run after
// Akkoord changes nothing.
//
// Adding: run the planning with the period, compare with the stored plan.
// Removing: first put back what the period moved, let go or placed (the
// marks on the sessions, models/leave.ts), then run the planning without it.
//
// History is never touched: only open sessions from today on are compared. A
// session you locked yourself stays where it is, also on a holiday day: it
// is reported in the notes, not moved. A test or race is never moved here.
//
// Pure: no React, no IndexedDB.

import type { LeavePeriod, PlannedLeaveMark } from '../models/leave';
import type { PlanChangeItem, PlanChangeProposal } from '../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../utils/dates';
import { makeId } from '../utils/id';
import { LEAVE_KIND_LABEL, LEAVE_KIND_SHORT, dayCount, describePeriodCompact, describePeriodDates, leaveLabelOn, pastLeaveLine, sortPeriods } from './leave';
import { trekLightDaysBefore } from './trekTaper';
import { dayRules } from './dayRules';
import { planPass, type PlanPassContext } from './planPass';
import { fixedInLeave, fixedKeptInNoGym, fixedLeaveNote, fixedNoGymNote } from './fixedSports';
import { REPAIR_REASON, lockLevel, type Finding } from './weekValidator';
import { isNoGymRun, isNoGymStrength } from './noGym';
import { idIsTestOrRace } from './templateRoles';
import { resolveNoGym } from './noGymDetails';

const SOURCE = ['engine/leaveProposal.ts'];
const AFTER_DAYS = 14;
// The days after a tocht in which a heavy leg day may be short (72 hours, engine/weekValidator.ts).
const TREK_REST_DAYS = 3;

export interface LeavePlanInput {
  mode: 'add' | 'remove';
  // The period to add (not stored yet) or to remove (stored).
  period: LeavePeriod;
  // The periods as stored now.
  existing: LeavePeriod[];
  // Changing a stored period (a tocht you move or change): the period as it
  // is stored now. What it moved, let go or placed is put back first, then the
  // planning runs with the new period, so no stray walk is left on the old days.
  replaces?: LeavePeriod;
  sessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  today: string;
  // The main goal is a mountain goal (engine/mountainMuscles.ts#mainGoalIsMountain): only then does
  // the line about hills say it is good for the mountains.
  mountainGoal?: boolean;
  // The planning run for a set of periods: its context (engine/planPass.ts).
  context: (periods: LeavePeriod[]) => PlanPassContext;
}

export interface LeavePlan {
  mode: 'add' | 'remove';
  period: LeavePeriod;
  replaces?: LeavePeriod;
  periodsAfter: LeavePeriod[];
  proposal: PlanChangeProposal;
  // Plain sentences about what stays as it is: yours, a test or a race.
  notes: string[];
}

const dayText = (iso: string) => describePeriodDates({ startDate: iso, endDate: iso });

export function planLeaveChange(input: LeavePlanInput): LeavePlan {
  const { mode, period, existing, sessions, logs, templates, today, replaces } = input;
  const periodsAfter = sortPeriods(mode === 'add' ? [...existing.filter((p) => p.id !== period.id), period] : existing.filter((p) => p.id !== period.id));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const byId = new Map(templates.map((t) => [t.id, t]));
  const nameOf = (templateId: string) => byId.get(templateId)?.name ?? 'Training';
  // How the period that is changed is called in a reason: "de tocht", or "je vakantie".
  const formerKind = (replaces ?? period).kind;
  const former = formerKind === 'trek' ? 'de tocht' : formerKind === 'no_training' ? 'je vakantie' : formerKind === 'no_gym' ? 'je periode zonder sportschool' : 'je vrije dagen';
  const windowEnd = addDays(replaces && replaces.endDate > period.endDate ? replaces.endDate : period.endDate, AFTER_DAYS);

  // What the planning looks like without the period's earlier work.
  // Changing a period: a training you moved yourself that the new period still makes short keeps
  // its length and passes to the new period (Warden, tweede review punt 1).
  // Zonder sportschool via de ene regel (engine/dayRules.ts, I-82).
  const newRules = dayRules({ today, leave: [period] });
  const stillShort = (s: PlannedSession): boolean => {
    if (period.kind === 'no_gym') return !!newRules.noGymPeriod(s.scheduledDate);
    if (period.kind === 'trek') { const gap = daysBetween(period.endDate, s.scheduledDate); return gap >= 1 && gap <= TREK_REST_DAYS; }
    return false;
  };
  const start = mode === 'remove' ? putBack(sessions, period.id, today, logged, byId) : replaces ? putBack(sessions, replaces.id, today, logged, byId, { stillShort, periodId: period.id }) : sessions;
  const base = new Map(start.map((s) => [s.id, s]));
  // New sessions get ids of their own here, so they can never be mistaken for a stored one.
  let drafts = 0;
  const passContext = { ...input.context(periodsAfter), newId: () => `leave-draft-${++drafts}`, leaveReshuffle: mode === 'add' && (period.kind === 'no_training' || period.kind === 'no_gym'), leaveLimit: windowEnd };
  const result = planPass(start, passContext);
  const reasonFor = (session: PlannedSession | undefined, date: string, what: 'remove' | 'move' | 'add', back = false): string => {
    if (back) return what === 'remove' ? `Hoorde bij ${former} zoals die was: ${dayText(date)} vervalt.` : `Terug naar ${dayText(date)}, ${former} ligt nu anders.`;
    if (mode === 'remove') return what === 'remove' ? `Hoorde bij ${LEAVE_KIND_LABEL[period.kind].toLowerCase()}: ${dayText(date)} vervalt.` : `Terug naar ${dayText(date)}, je periode is weg.`;
    const label = leaveLabelOn(date, periodsAfter);
    // Without a gym the step itself says why (engine/noGym.ts).
    if (what === 'add' && session && ownReason(session.id)) return ownReason(session.id)!;
    if (what === 'add') return label?.kind === 'trek' ? `Tochtdag ${dayText(date)}: een wandeling met je rugzak.` : `Vrije dag ${dayText(date)}: er past een wandeling.`;
    if (label?.kind === 'off') return `Vakantie: geen training op ${dayText(date)}.`;
    if (label?.kind === 'trek') return `Tocht: op ${dayText(date)} alleen de wandeling.`;
    if (label?.kind === 'light') return `${label.title}: ${dayText(date)} blijft licht.`;
    // A repair of the week check on a day of no period: say what the check found, not that the period did it.
    const found = session ? result.repairs.filter((r) => r.sessionId === session.id && r.rule !== 'LEAVE-PLACE' && r.rule !== 'LEAVE-AROUND').pop() : undefined;
    if (found && !label) return `${nameOf(session!.templateId)} op ${dayText(date)}: ${found.reason ?? REPAIR_REASON[found.rule]}.`;
    return session ? `${nameOf(session.templateId)} past niet meer op ${dayText(date)} door je periode.` : 'Past bij je periode.';
  };

  // A repair of the week check with a reason of its own (a leg day next to the tocht).
  const ownReason = (id: string, removed = false) => result.repairs.filter((r) => r.sessionId === id && !!r.removed === removed && r.reason).pop()?.reason;

  // A change of length alone counts when it belongs to this tocht: the short
  // version it made (rest after a tocht), or the full length it gives back.
  const minutesChanged = (s: PlannedSession, a: PlannedSession) =>
    a.plannedMinutes !== s.plannedMinutes && (!!ownReason(s.id) || s.leave?.periodId === period.id || s.leave?.periodId === replaces?.id);

  const items: PlanChangeItem[] = [];
  const after = new Map(result.sessions.map((s) => [s.id, s]));
  const stored = new Map(sessions.map((s) => [s.id, s]));
  const inWindow = (date: string) => date >= today && date <= windowEnd;
  const clear = mode === 'remove';
  // The mark a changed session gets. Removing: none (it is put back). Changing
  // a tocht: none when it is back where it naturally was, else a mark of the
  // new period relative to where it stood after putting back.
  const markOf = (s: PlannedSession, a: PlannedSession | undefined, role: 'moved' | 'dropped'): PlannedLeaveMark | null => {
    if (clear) return null;
    // The tocht shortened a leg day (rest after a tocht): the mark says so.
    const shortened = role === 'moved' && a?.leave?.shortened ? { shortened: true as const } : {};
    if (!replaces) return { periodId: period.id, role, from: s.scheduledDate, ...shortened };
    const b = base.get(s.id);
    if (!b) return null;
    if (s.leave?.periodId === replaces.id && a && a.status !== 'skipped' && a.scheduledDate === b.scheduledDate && a.plannedMinutes === b.plannedMinutes && b.status !== 'skipped') return null;
    return { periodId: period.id, role, from: b.scheduledDate, ...shortened };
  };
  const isBack = (s: PlannedSession, a: PlannedSession | undefined) => !!replaces && s.leave?.periodId === replaces.id && markOf(s, a, 'moved') === null;

  // A training you moved yourself after the period moved it keeps its day and
  // its lock; only the mark of the period goes (putBack). No other change.
  const ownedBefore = (s: PlannedSession) => !!s.leave && (s.leave.periodId === period.id || s.leave.periodId === replaces?.id);
  const markOnly = (s: PlannedSession, a: PlannedSession | undefined) =>
    s.lock?.by === 'user' && ownedBefore(s) && !!a && !a.leave && a.scheduledDate === s.scheduledDate && a.status === s.status && a.plannedMinutes === s.plannedMinutes;
  // Why it was short, in its own words: the rest after a tocht and a period without a gym both make a
  // training short, but for another reason (backlog 9 november).
  const shortWhy = formerKind === 'trek'
    ? 'De korte versie hoorde bij de 72 uur rust na de tocht.'
    : formerKind === 'no_gym' ? 'De korte versie hoorde bij je periode zonder sportschool.' : 'De korte versie hoorde bij je periode.';
  const lengthBack = (s: PlannedSession, a: PlannedSession | undefined) =>
    s.lock?.by === 'user' && ownedBefore(s) && !!s.leave?.shortened && !!a && !a.leave && a.scheduledDate === s.scheduledDate && a.status === s.status && s.plannedMinutes !== undefined && a.plannedMinutes === undefined;

  for (const s of sessions) {
    if (logged.has(s.id)) continue;
    const a = after.get(s.id);
    // Wherever you put it: the mark goes with the period, also outside the window.
    if (s.scheduledDate >= today && markOnly(s, a)) {
      items.push({ plannedSessionId: s.id, action: 'keep', fromDate: s.scheduledDate, toDate: s.scheduledDate, reason: `${nameOf(s.templateId)} op ${dayText(s.scheduledDate)} zette je zelf neer. Die blijft staan.`, generatedBy: SOURCE, leave: null });
      continue;
    }
    // The same, made short by the period: it keeps your day and lock and gets its own length back.
    if (s.scheduledDate >= today && lengthBack(s, a)) {
      // `plannedMinutes`: the short length it has now; anything else makes the item stale (staleItems).
      items.push({ plannedSessionId: s.id, action: 'keep', fromDate: s.scheduledDate, toDate: s.scheduledDate, restore: true, plannedMinutes: s.plannedMinutes, reason: `${nameOf(s.templateId)} op ${dayText(s.scheduledDate)} zette je zelf neer. Die blijft staan, weer op zijn gewone lengte. ${shortWhy}`, generatedBy: SOURCE, leave: null });
      continue;
    }
    if (!inWindow(s.scheduledDate)) continue;
    if (s.status === 'skipped') {
      // Let go because of the period, and now back on the plan.
      if (a && a.status !== 'skipped' && inWindow(a.scheduledDate)) {
        const back = !!replaces && base.get(s.id)?.status !== 'skipped';
        // The row itself comes back (not a second one next to the skipped one),
        // and it loses the mark of the period that let it go.
        items.push({ plannedSessionId: s.id, action: 'add', newSessionDraft: { templateId: a.templateId, scheduledDate: a.scheduledDate, weekStartDate: mondayOfWeek(a.scheduledDate) }, toDate: a.scheduledDate, reason: reasonFor(a, a.scheduledDate, 'add', back), generatedBy: SOURCE, leave: null });
      }
      continue;
    }
    if (!a || a.status === 'skipped') {
      // A leg day the week check let go next to the tocht says why in its own words.
      const own = ownReason(s.id, true);
      // A tochtdag this period placed itself goes with it: off the plan, not a
      // skipped row next to the new days (Doorloop, punt 1).
      const ownPlaced = s.leave?.role === 'placed' && (s.leave.periodId === period.id || s.leave.periodId === replaces?.id) && !base.has(s.id);
      if (ownPlaced) {
        items.push({ plannedSessionId: s.id, action: 'remove', discard: true, fromDate: s.scheduledDate, reason: own ?? reasonFor(s, s.scheduledDate, 'remove', !!replaces), generatedBy: SOURCE });
        continue;
      }
      items.push({ plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, reason: own ?? reasonFor(s, s.scheduledDate, 'remove', !!replaces && !base.has(s.id)), generatedBy: SOURCE, leave: markOf(s, a, 'dropped') });
    } else if (a.scheduledDate !== s.scheduledDate || minutesChanged(s, a)) {
      const mark = markOf(s, a, 'moved');
      // One rule for putting back: a session of this tocht that is back where it
      // stood by itself is not fixed in place and has no fixed length. Its length
      // is left to the phase (an own length of the stored plan is kept).
      const restore = mark === null && (s.leave?.periodId === period.id || s.leave?.periodId === replaces?.id);
      items.push({
        plannedSessionId: s.id, action: 'move', fromDate: s.scheduledDate, toDate: a.scheduledDate,
        ...(restore ? (a.plannedMinutes !== undefined ? { plannedMinutes: a.plannedMinutes } : {}) : a.plannedMinutes !== undefined && a.plannedMinutes !== s.plannedMinutes ? { plannedMinutes: a.plannedMinutes } : a.plannedMinutes === undefined && s.plannedMinutes !== undefined && minutesChanged(s, a) ? { plannedMinutes: byId.get(a.templateId)?.durationVariants.full } : {}),
        ...(restore ? { restore: true } : {}),
        reason: ownReason(s.id) ?? reasonFor(s, s.scheduledDate, 'move', isBack(s, a)), generatedBy: SOURCE,
        leave: mark,
      });
    }
  }
  for (const a of result.sessions) {
    if (stored.has(a.id) || !inWindow(a.scheduledDate) || a.status === 'skipped') continue;
    const mark: PlannedLeaveMark | null | undefined = clear ? null : a.leave;
    items.push({ action: 'add', newSessionDraft: { templateId: a.templateId, scheduledDate: a.scheduledDate, weekStartDate: mondayOfWeek(a.scheduledDate) }, toDate: a.scheduledDate, reason: reasonFor(a, a.scheduledDate, 'add'), generatedBy: SOURCE, ...(a.plannedMinutes !== undefined ? { plannedMinutes: a.plannedMinutes } : {}), ...(mark !== undefined ? { leave: mark } : {}) });
  }

  // De titel staat ook in de meldingsbalk, dus kort: het belangrijkste woord eerst, dan de datum.
  const label = dayCount(period) > 1 && period.kind !== 'no_training' && period.kind !== 'no_gym' ? (period.kind === 'trek' ? 'Tocht' : 'Vrije dagen') : LEAVE_KIND_SHORT[period.kind];
  const when = describePeriodCompact(period);
  const title = period.trek?.name ? `Tocht ${period.trek.name}` : label;
  // Only a training of yours that loses its mark: nothing in the planning moves.
  const moving = items.filter((c) => c.action !== 'keep').length;
  const proposal: PlanChangeProposal = {
    id: makeId('planchange'),
    trigger: mode === 'add' ? 'leave_added' : 'leave_removed',
    leavePeriodId: period.id,
    issue: mode === 'add' ? `${replaces ? `${title} gewijzigd` : title}, ${when}` : `${title} verwijderd, ${when}`,
    changes: items,
    alternatives: [],
    consequences: explain(mode, period, moving, !!replaces),
    explanation: 'Een vrije periode verandert je planning nooit ongemerkt. Eerst zie je wat er verschuift, vervalt of erbij komt; het gebeurt pas na jouw akkoord. Wat je zelf vastzette blijft op zijn dag; een geplande test of wedstrijd en alles wat al geweest is blijven zoals het is.',
    createdAt: new Date().toISOString(),
  };
  const notes = notesFor(result.remaining, inWindow, mode);
  // A test or race right before or inside a trek stays where it is: say so.
  if (mode === 'add' && period.kind === 'trek') {
    for (const s of result.sessions) {
      if (s.status === 'skipped' || !idIsTestOrRace(s.templateId, byId) || s.scheduledDate < addDays(period.startDate, -trekLightDaysBefore(dayCount(period), period.trek?.importance)) || s.scheduledDate > period.endDate) continue;
      notes.push(`${nameOf(s.templateId)} op ${dayText(s.scheduledDate)} valt bij je tocht. Die verschuift niet zomaar. Kies zelf een andere dag als je fris wilt vertrekken.`);
    }
  }
  // A test or race in a period without a gym stays where it is: say so.
  if (mode === 'add' && period.kind === 'no_gym') {
    for (const s of result.sessions) {
      if (s.status === 'skipped' || !idIsTestOrRace(s.templateId, byId) || s.scheduledDate < period.startDate || s.scheduledDate > period.endDate || s.scheduledDate < today) continue;
      notes.push(`${nameOf(s.templateId)} op ${dayText(s.scheduledDate)} valt in je periode zonder sportschool. Die verschuift niet zomaar. Kies zelf een andere dag als je hem thuis wilt lopen.`);
    }
    // What is fixed in place stays a gym session or a run as it is: say so, never silent (Warden punt 2).
    const light = resolveNoGym(period).amount === 'light';
    const rulesAfter = dayRules({ today, leave: periodsAfter });
    for (const s of result.sessions) {
      const t = byId.get(s.templateId);
      if (s.status === 'skipped' || logged.has(s.id) || s.scheduledDate < today || s.scheduledDate < period.startDate || s.scheduledDate > period.endDate) continue;
      if (lockLevel(s, logged, today) !== 1 || idIsTestOrRace(s.templateId, byId) || !rulesAfter.noGymPeriod(s.scheduledDate)) continue;
      if (s.leave && (s.leave.periodId === period.id || s.leave.periodId === replaces?.id)) continue;
      if (isNoGymStrength(t)) notes.push(`${nameOf(s.templateId)} op ${dayText(s.scheduledDate)} staat vast. Die blijft staan, ook zonder sportschool.`);
      else if (isNoGymRun(t)) notes.push(`${nameOf(s.templateId)} op ${dayText(s.scheduledDate)} staat vast. Die blijft staan${light ? ' en telt mee voor je twee keer lopen' : ''}.`);
    }
    if (resolveNoGym(period).hills) notes.push(`Heuvels in de buurt: één loop per week is een heuveltraining. Neem bij je andere loopjes de heuvels rustig op en beheerst af.${input.mountainGoal ? ' Goed voor je benen in de bergen.' : ''}`);
  }
  // A fixed appointment of a sport (engine/fixedSports.ts) in a holiday or on a tocht lapses, the advice: say
  // which, so it is never silent. In a period without a gym it stays, and the proposal says that too.
  if (mode === 'add') {
    // Achteraf vastgelegd of verlengd (I-124): voor dagen die voorbij zijn verplaatst het voorstel niets, het zegt
    // alleen welke dagen nu als weg tellen.
    const past = pastLeaveLine(period, today, replaces);
    if (past) notes.unshift(past);
    const fixedSports = input.context(periodsAfter).fixedSports ?? undefined;
    for (const item of fixedInLeave(input.today, period.endDate, fixedSports, [period])) notes.push(fixedLeaveNote(item));
    // Without a gym it stays: say which, so it is never silent (and a stricter period on the same day wins).
    if (period.kind === 'no_gym') for (const item of fixedKeptInNoGym(input.today, period.endDate, fixedSports, periodsAfter)) if (item.period.id === period.id) notes.push(fixedNoGymNote(item));
  }
  return { mode, period, ...(replaces ? { replaces } : {}), periodsAfter, proposal, notes: [...new Set(notes)] };
}

function explain(mode: 'add' | 'remove', period: LeavePeriod, count: number, changed = false): string {
  if (count === 0) {
    if (changed) return period.kind === 'trek' ? 'De tocht is bijgewerkt. Voorstellen houden er rekening mee.' : 'De periode is bijgewerkt. Voorstellen houden er rekening mee.';
    return mode === 'add'
      ? 'De periode is bewaard. Voorstellen houden er rekening mee.'
      : 'De periode is verwijderd.';
  }
  if (mode === 'remove') return 'Wat de periode verschoof of liet vervallen, staat weer op zijn plek.';
  if (period.kind === 'no_gym') {
    const d = resolveNoGym(period);
    const runs = d.amount === 'light' ? 'Je loopt twee keer per week, korter en rustig.' : 'Je looptrainingen blijven zoals gepland, alleen zonder sportschool.';
    const hills = d.hills ? ' Eén loop per week is een heuveltraining.' : '';
    return `${runs}${hills} Kracht in de sportschool wordt een korte sessie met je eigen gewicht of vervalt, zoals je koos. Tussen twee krachtsessies zit minstens 48 uur.`;
  }
  if (period.kind === 'no_training') return 'Op je vakantiedagen staat geen training meer. Wat er stond, schuift naar een andere dag van die week of vervalt, binnen de gewone regels voor rust tussen zware dagen.';
  if (period.kind === 'trek' && period.trek?.importance === 'goal') return 'Elke tochtdag is een wandeldag met je rugzak. De dagen ervoor blijven licht, zodat je fris vertrekt, en de dag erna ook. Zware beendagen houden de gewone rust tot en na de tocht.';
  if (period.kind === 'trek') return 'Elke tochtdag is een wandeldag met je rugzak. De dag ervoor en erna blijft licht, en zware beendagen houden de gewone rust tot en na de tocht.';
  return 'Op je vrije dag past een wandeling, binnen de gewone regels voor rust tussen zware dagen.';
}

// What the planning could not or may not change, in plain words.
function notesFor(remaining: Finding[], inWindow: (date: string) => boolean, mode: 'add' | 'remove'): string[] {
  if (mode === 'remove') return [];
  const lines: string[] = [];
  for (const f of remaining) {
    if ((f.rule !== 'LEAVE-OFF' && f.rule !== 'LEAVE-LIGHT' && f.rule !== 'LEG-SPACING') || !inWindow(f.date)) continue;
    if (f.level === 1) lines.push(`${f.message} Die heb je zelf vastgezet, dus die blijft staan.`);
    else if (f.level === 2) lines.push(`${f.message} Een test of wedstrijd verschuift niet zomaar. Kies zelf een andere dag.`);
    else lines.push(f.message);
  }
  return [...new Set(lines)];
}

// Removing a period: what it moved is moved back, what it let go of comes
// back, what it placed goes. Never what is logged or past, and never what you
// moved yourself after it.
// `change`: the period is changed, not removed. What you moved yourself and the new period still
// makes short keeps its length and gets the mark of the new period.
function putBack(sessions: PlannedSession[], periodId: string, today: string, logged: Set<string | undefined>, byId: Map<string, SessionTemplate>, change?: { stillShort: (s: PlannedSession) => boolean; periodId: string }): PlannedSession[] {
  const out: PlannedSession[] = [];
  for (const s of sessions) {
    const mark = s.leave;
    if (!mark || mark.periodId !== periodId || logged.has(s.id) || s.scheduledDate < today) { out.push(s); continue; }
    const byYou = s.lock?.by === 'user';
    if (mark.role === 'placed') {
      // Skipped by you: nothing to take out. Otherwise it goes with the period.
      if (s.status === 'skipped') out.push(s);
      continue;
    }
    // Moved by you since: it stays where you put it, but the period no longer
    // owns it. Its mark goes, so it does not keep pointing at a period that is
    // gone or changed (and keep asking for Akkoord when you drag it).
    const t = byId.get(s.templateId);
    // Shortened by the period (a run without a gym, a leg day after a tocht): its own length comes
    // back, also when you moved it since (Warden, blokkade 1).
    const shortBack = mark.role === 'moved' && !!mark.shortened && !!t && s.plannedMinutes !== undefined && s.plannedMinutes === t.durationVariants.short;
    if (byYou && shortBack && change?.stillShort(s)) {
      out.push({ ...s, leave: { ...mark, periodId: change.periodId } });
      continue;
    }
    if (byYou) {
      const yours: PlannedSession = { ...s };
      delete yours.leave;
      if (shortBack) delete yours.plannedMinutes;
      // A training of yours that you let go for this period with Akkoord (Let op, engine/noGymGuard.ts#planNoGymFix):
      // back on the plan on your day, with your lock (Warden, 16 november). A changed period that still has no gym on
      // that day keeps it let go, with its own mark.
      // Only a row let go on the day you put it (the mark says that day); one you moved since keeps only losing its mark.
      if (mark.role === 'dropped' && s.status === 'skipped' && mark.from === s.scheduledDate) {
        if (change?.stillShort(s)) { out.push({ ...s, leave: { ...mark, periodId: change.periodId } }); continue; }
        yours.status = s.movedFromDate ? 'moved' : 'planned';
      }
      out.push(yours);
      continue;
    }
    if (!mark.from || mark.from < today) { out.push(s); continue; }
    const back: PlannedSession = { ...s, status: 'planned', scheduledDate: mark.from, weekStartDate: mondayOfWeek(mark.from) };
    delete back.lock;
    delete back.leave;
    delete back.movedFromDate;
    // Only when the mark says the period shortened it, not when it was short for another reason.
    if (shortBack) delete back.plannedMinutes;
    out.push(back);
  }
  return out;
}
