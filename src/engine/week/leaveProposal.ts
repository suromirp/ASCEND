// Adding, changing or removing a period is always a proposal with Akkoord. The planning run makes it, and the proposal
// sheet previews it with the same run, so what it shows is what you get and a second run after Akkoord changes nothing.
// Only open sessions from today on are compared. What you locked yourself, a test and a race stay, and the notes say
// so.

import type { TrainingGoal } from '../../models/goals';
import type { LeavePeriod, PlannedLeaveMark } from '../../models/leave';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { inDutch } from '../../text/language';
import { weekText } from '../../text/week';
import { makeId } from '../../utils/id';
import { LEAVE_KIND_LABEL, LEAVE_KIND_SHORT, dayCount, describePeriodCompact, describePeriodDates, leaveLabelOn, leaveName, pastLeaveLine, sortPeriods } from './leave';
import { planReach, reachLostLine } from '../goals/planReach';
import { trekLightDaysBefore } from '../goals/trekTaper';
import { dayRules } from './dayRules';
import { settledPass, type PlanPassContext } from '../planning/planPass';
import { marksOf } from '../planning/rowMarks';
import { lengthChanges } from '../planning/lengthChanges';
import { fixedInLeave, fixedKeptInNoGym, fixedLeaveNote, fixedNoGymNote } from './fixedSports';
import { tooEarlyFor } from './openDays';
import { lockLevel, type Finding } from './weekValidator';
import { REPAIR_REASON } from './weekRepair';
import { isNoGymRun, isNoGymStrength } from '../forge/exercises/noGym';
import { idIsTestOrRace } from '../planning/templateRoles';
import { lightWeekText } from '../../text/lightWeek';
import { onlyStrengthOff, resolveNoGym } from '../forge/exercises/noGymDetails';

const SOURCE = ['engine/leaveProposal.ts'];
const AFTER_DAYS = 14;
// The days after a trek in which a heavy leg day may be short (72 hours).
const TREK_REST_DAYS = 3;

export interface LeavePlanInput {
  mode: 'add' | 'remove';
  // To add (not stored yet) or to remove (stored).
  period: LeavePeriod;
  // The periods as they are stored now.
  existing: LeavePeriod[];
  // When a stored period changes: the period as it is stored now. What it moved, let go or placed is put back first,
  // and then the planning runs with the new period, so no stray walk stays on the old days.
  replaces?: LeavePeriod;
  sessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  today: string;
  /** Your goals, to say it when the plan no longer gets you ready for one of them. */
  goals?: readonly TrainingGoal[];
  // Only with a mountain goal does the line about hills say that they are good for the mountains.
  mountainGoal?: boolean;
  // The context of the planning run for a set of periods.
  context: (periods: LeavePeriod[]) => PlanPassContext;
}

export interface LeavePlan {
  mode: 'add' | 'remove';
  period: LeavePeriod;
  replaces?: LeavePeriod;
  periodsAfter: LeavePeriod[];
  proposal: PlanChangeProposal;
  // Sentences about what stays as it is: yours, a test or a race.
  notes: string[];
  // Trainings that stay on their day and get another length: a run after the period grows from what comes before it.
  lengths: string[];
}

const dayText = (iso: string) => describePeriodDates({ startDate: iso, endDate: iso });

export function planLeaveChange(input: LeavePlanInput): LeavePlan {
  const { mode, period, existing, sessions, logs, templates, today, replaces } = input;
  const periodsAfter = sortPeriods(mode === 'add' ? [...existing.filter((p) => p.id !== period.id), period] : existing.filter((p) => p.id !== period.id));
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const byId = new Map(templates.map((t) => [t.id, t]));
  const nameOf = (templateId: string) => byId.get(templateId)?.name ?? 'Training';
  const formerKind = (replaces ?? period).kind;
  const former = formerKind === 'trek' ? 'de tocht' : formerKind === 'no_training' ? 'je vakantie' : formerKind === 'no_gym' ? (onlyStrengthOff(replaces ?? period) ? lightWeekText.own.former : 'je periode zonder sportschool') : 'je vrije dagen';
  const windowEnd = addDays(replaces && replaces.endDate > period.endDate ? replaces.endDate : period.endDate, AFTER_DAYS);

  // What the planning looks like without the earlier work of the period. A training that you moved yourself and that
  // the new period still makes short keeps its length and passes to the new period.
  const newRules = dayRules({ today, leave: [period] });
  const stillShort = (s: PlannedSession): boolean => {
    if (period.kind === 'no_gym') return !!newRules.noGymPeriod(s.scheduledDate);
    if (period.kind === 'trek') { const gap = daysBetween(period.endDate, s.scheduledDate); return gap >= 1 && gap <= TREK_REST_DAYS; }
    return false;
  };
  const from = input.context(periodsAfter).placeFrom ?? today;
  const start = mode === 'remove' ? putBack(sessions, period.id, { today, from, known: existing }, logged, byId) : replaces ? putBack(sessions, replaces.id, { today, from }, logged, byId, { stillShort, periodId: period.id }) : sessions;
  const base = new Map(start.map((s) => [s.id, s]));
  // The day a training has without this period. One that another period let go remembers it in its mark.
  const ownDay = (s: PlannedSession): string => (s.status === 'skipped' && s.leave?.from) || s.scheduledDate;
  // New sessions get a draft id here, so they can never be mistaken for a stored one.
  let drafts = 0;
  const passContext = { ...input.context(periodsAfter), newId: () => `leave-draft-${++drafts}`, leaveReshuffle: mode === 'add' && (period.kind === 'no_training' || period.kind === 'no_gym'), leaveLimit: windowEnd,
    // Akkoord fixes what this period moves, but not what comes back when it goes.
    ...(mode === 'add' ? { stoodOn: new Map(start.map((s) => [s.id, ownDay(s)])), ownDays: new Map(start.filter((s) => s.leave?.role !== 'placed' && (s.status !== 'skipped' || s.leave)).map((s) => [s.id, s.leave?.from ?? s.scheduledDate])) } : {}) };
  const result = settledPass(start, passContext);
  const reasonFor = (session: PlannedSession | undefined, date: string, what: 'remove' | 'move' | 'add', back = false): string => {
    if (back) return what === 'remove' ? `Hoorde bij ${former} zoals die was: ${dayText(date)} vervalt.` : `Terug naar ${dayText(date)}, ${former} ligt nu anders.`;
    if (mode === 'remove') return what === 'remove' ? `Hoorde bij ${(onlyStrengthOff(period) ? leaveName(period) : LEAVE_KIND_LABEL[period.kind]).toLowerCase()}: ${dayText(date)} vervalt.` : `Terug naar ${dayText(date)}, je periode is weg.`;
    const label = leaveLabelOn(date, periodsAfter);
    // Without a gym, the step itself says why.
    if (what === 'add' && session && ownReason(session.id)) return ownReason(session.id)!;
    if (what === 'add') return label?.kind === 'trek' ? `Tochtdag ${dayText(date)}: een wandeling met je rugzak.` : `Vrije dag ${dayText(date)}: er past een wandeling.`;
    if (label?.kind === 'off') return `Vakantie: geen training op ${dayText(date)}.`;
    if (label?.kind === 'trek') return `Tocht: op ${dayText(date)} alleen de wandeling.`;
    if (label?.kind === 'light') return `${label.title}: ${dayText(date)} blijft licht.`;
    // On a day of no period, the reason is what the week check found and not the period.
    const found = session ? result.repairs.filter((r) => r.sessionId === session.id && r.rule !== 'LEAVE-PLACE' && r.rule !== 'LEAVE-AROUND').pop() : undefined;
    if (found && !label) return `${nameOf(session!.templateId)} op ${dayText(date)}: ${found.reason ?? REPAIR_REASON[found.rule]}.`;
    return session ? `${nameOf(session.templateId)} past niet meer op ${dayText(date)} door je periode.` : 'Past bij je periode.';
  };

  // A repair can carry a reason of its own, such as a leg day next to a trek.
  const ownReason = (id: string, removed = false) => result.repairs.filter((r) => r.sessionId === id && !!r.removed === removed && r.reason).pop()?.reason;

  // A change of length alone counts only when it belongs to this period: the short version it made, or the full length
  // it gives back.
  const minutesChanged = (s: PlannedSession, a: PlannedSession) =>
    // As short already for another reason, such as a race: the mark alone is news, or the next opening writes it.
    (!!a.leave?.shortened && a.leave.periodId === period.id && s.leave?.periodId !== period.id) || a.plannedMinutes !== s.plannedMinutes && (!!ownReason(s.id) || s.leave?.periodId === period.id || s.leave?.periodId === replaces?.id);

  const lengthOf = (a: PlannedSession) => ({ ...(a.plannedMinutes !== undefined ? { plannedMinutes: a.plannedMinutes } : {}), ...(a.madeShort ? { madeShort: a.madeShort } : {}) });
  const items: PlanChangeItem[] = [];
  const after = new Map(result.sessions.map((s) => [s.id, s]));
  const stored = new Map(sessions.map((s) => [s.id, s]));
  const inWindow = (date: string) => date >= today && date <= windowEnd;
  const clear = mode === 'remove';
  // The mark a changed session gets. On removal there is none. On a change there is none when the session is back where
  // it stood by itself, and otherwise a mark of the new period relative to where it stood after putting back.
  const markOf = (s: PlannedSession, a: PlannedSession | undefined, role: 'moved' | 'dropped'): PlannedLeaveMark | null => {
    if (clear) {
      // Another period on its own day lets it go again, and must find it back when it goes too.
      const own = base.get(s.id);
      const other = role === 'dropped' && own ? periodsAfter.find((p) => p.startDate <= own.scheduledDate && p.endDate >= own.scheduledDate) : undefined;
      return own && other ? { periodId: other.id, role, from: own.scheduledDate } : null;
    }
    // The period shortened this training, and the mark says so.
    const shortened = role === 'moved' && a?.leave?.shortened ? { shortened: true as const } : {};
    if (!replaces) return { periodId: period.id, role, from: s.scheduledDate, ...shortened };
    const b = base.get(s.id);
    if (!b) return null;
    if (s.leave?.periodId === replaces.id && a && a.status !== 'skipped' && a.scheduledDate === b.scheduledDate && a.plannedMinutes === b.plannedMinutes && b.status !== 'skipped') return null;
    return { periodId: period.id, role, from: b.scheduledDate, ...shortened };
  };
  const isBack = (s: PlannedSession, a: PlannedSession | undefined) => !!replaces && s.leave?.periodId === replaces.id && markOf(s, a, 'moved') === null;

  // A training you moved yourself after the period moved it keeps its day and lock. Only the mark of the period goes.
  const ownedBefore = (s: PlannedSession) => !!s.leave && (s.leave.periodId === period.id || s.leave.periodId === replaces?.id);
  const markOnly = (s: PlannedSession, a: PlannedSession | undefined) =>
    s.lock?.by === 'user' && ownedBefore(s) && !!a && !a.leave && a.scheduledDate === s.scheduledDate && a.status === s.status && a.plannedMinutes === s.plannedMinutes;
  // The rest after a trek and a period without a gym both make a training short, but for a different reason.
  const shortWhy = formerKind === 'trek'
    ? 'De korte versie hoorde bij de 72 uur rust na de tocht.'
    : formerKind === 'no_gym' ? 'De korte versie hoorde bij je periode zonder sportschool.' : 'De korte versie hoorde bij je periode.';
  const lengthBack = (s: PlannedSession, a: PlannedSession | undefined) =>
    s.lock?.by === 'user' && ownedBefore(s) && !!s.leave?.shortened && !!a && !a.leave && a.scheduledDate === s.scheduledDate && a.status === s.status && s.plannedMinutes !== undefined && a.plannedMinutes === undefined;

  for (const s of sessions) {
    if (logged.has(s.id)) continue;
    const a = after.get(s.id);
    // The mark goes with the period wherever you put the training, also outside the window.
    if (s.scheduledDate >= today && markOnly(s, a)) {
      items.push({ plannedSessionId: s.id, action: 'keep', fromDate: s.scheduledDate, toDate: s.scheduledDate, reason: `${nameOf(s.templateId)} op ${dayText(s.scheduledDate)} zette je zelf neer. Die blijft staan.`, generatedBy: SOURCE, leave: null });
      continue;
    }
    // Shortened by the period: it keeps your day and lock and gets its own length back.
    if (s.scheduledDate >= today && lengthBack(s, a)) {
      // `plannedMinutes` holds the short length it has now; any other value makes the item stale (`staleItems`).
      items.push({ plannedSessionId: s.id, action: 'keep', fromDate: s.scheduledDate, toDate: s.scheduledDate, restore: true, plannedMinutes: s.plannedMinutes, reason: `${nameOf(s.templateId)} op ${dayText(s.scheduledDate)} zette je zelf neer. Die blijft staan, weer op zijn gewone lengte. ${shortWhy}`, generatedBy: SOURCE, leave: null });
      continue;
    }
    if (!inWindow(s.scheduledDate)) continue;
    if (s.status === 'skipped') {
      // Let go because of the period, and now back on the plan.
      if (a && a.status !== 'skipped' && inWindow(a.scheduledDate)) {
        const back = !!replaces && base.get(s.id)?.status !== 'skipped';
        // The row itself comes back, without the mark of the period, so there is no second row next to the skipped one.
        // On another day than its own, this period put it there: marked and fixed like every training it moves.
        const own = ownDay(base.get(s.id) ?? s);
        // Back in a period without a gym that stays, it is short for that one, and gets its length back with it.
        const leave: PlannedLeaveMark | null = clear && a.leave?.shortened ? a.leave : clear || a.scheduledDate === own ? null : { periodId: period.id, role: 'moved', from: own, ...(a.leave?.shortened ? { shortened: true as const } : {}) };
        items.push({ plannedSessionId: s.id, action: 'add', newSessionDraft: { templateId: a.templateId, scheduledDate: a.scheduledDate, weekStartDate: mondayOfWeek(a.scheduledDate) }, toDate: a.scheduledDate, ...lengthOf(a), marks: marksOf(a), reason: reasonFor(a, a.scheduledDate, 'add', back), generatedBy: SOURCE, leave });
      }
      continue;
    }
    if (!a || a.status === 'skipped') {
      // A leg day that the week check let go next to a trek has a reason of its own.
      const own = ownReason(s.id, true);
      // A walking day that this period placed goes off the plan with it, so no skipped row stays next to the new days.
      const ownPlaced = s.leave?.role === 'placed' && (s.leave.periodId === period.id || s.leave.periodId === replaces?.id) && !base.has(s.id);
      if (ownPlaced) {
        items.push({ plannedSessionId: s.id, action: 'remove', discard: true, fromDate: s.scheduledDate, reason: own ?? reasonFor(s, s.scheduledDate, 'remove', !!replaces), generatedBy: SOURCE });
        continue;
      }
      items.push({ plannedSessionId: s.id, action: 'remove', fromDate: s.scheduledDate, reason: own ?? reasonFor(s, s.scheduledDate, 'remove', !!replaces && !base.has(s.id)), generatedBy: SOURCE, leave: markOf(s, a, 'dropped') });
    } else if (a.scheduledDate !== s.scheduledDate || minutesChanged(s, a)) {
      const mark = markOf(s, a, 'moved');
      // A session of this period that is back where it stood by itself is not fixed in place and has no fixed length.
      // An own length in the stored plan is kept.
      const restore = mark === null && (s.leave?.periodId === period.id || s.leave?.periodId === replaces?.id);
      items.push({
        plannedSessionId: s.id, action: 'move', fromDate: s.scheduledDate, toDate: a.scheduledDate,
        ...(restore ? (a.plannedMinutes !== undefined ? { plannedMinutes: a.plannedMinutes } : {}) : a.plannedMinutes !== undefined && a.plannedMinutes !== s.plannedMinutes ? { plannedMinutes: a.plannedMinutes } : a.plannedMinutes === undefined && s.plannedMinutes !== undefined && minutesChanged(s, a) ? { plannedMinutes: byId.get(a.templateId)?.durationVariants.full } : {}),
        ...(restore ? { restore: true } : {}), ...(a.madeShort ? { madeShort: a.madeShort } : {}),
        ...(a.templateId !== s.templateId ? { templateId: a.templateId } : {}), marks: marksOf(a),
        reason: ownReason(s.id) ?? reasonFor(s, s.scheduledDate, 'move', isBack(s, a)), generatedBy: SOURCE,
        leave: mark,
      });
    } else if (a.templateId !== s.templateId) {
      // Another number of runs in the week can give a run another kind on its own day. It stays the system's own.
      items.push({
        plannedSessionId: s.id, action: 'move', fromDate: s.scheduledDate, toDate: a.scheduledDate, restore: true, templateId: a.templateId, ...lengthOf(a), marks: marksOf(a),
        reason: inDutch(() => weekText.otherKind.period(nameOf(s.templateId), dayText(s.scheduledDate), nameOf(a.templateId))), generatedBy: SOURCE,
      });
    }
  }
  for (const a of result.sessions) {
    if (stored.has(a.id) || !inWindow(a.scheduledDate) || a.status === 'skipped') continue;
    const mark: PlannedLeaveMark | null | undefined = clear ? null : a.leave;
    items.push({ action: 'add', newSessionDraft: { templateId: a.templateId, scheduledDate: a.scheduledDate, weekStartDate: mondayOfWeek(a.scheduledDate) }, toDate: a.scheduledDate, reason: reasonFor(a, a.scheduledDate, 'add'), generatedBy: SOURCE, ...lengthOf(a), marks: marksOf(a), ...(mark !== undefined ? { leave: mark } : {}) });
  }

  // The title also stands in the notice bar, so it is short: the most important word first, then the date.
  const label = dayCount(period) > 1 && period.kind !== 'no_training' && period.kind !== 'no_gym' ? (period.kind === 'trek' ? 'Tocht' : 'Vrije dagen') : LEAVE_KIND_SHORT[period.kind];
  const when = describePeriodCompact(period);
  const title = period.trek?.name ? `Tocht ${period.trek.name}` : onlyStrengthOff(period) ? leaveName(period) : label;
  // A training of yours that only loses its mark does not count, because nothing in the planning moves.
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
  const notes = notesFor(result.remaining, inWindow, mode, (id) => after.get(id)?.lock?.by === 'user');
  // A test or race right before or inside a trek stays where it is, and the proposal says so.
  if (mode === 'add' && period.kind === 'trek') {
    for (const s of result.sessions) {
      if (s.status === 'skipped' || !idIsTestOrRace(s.templateId, byId) || s.scheduledDate < addDays(period.startDate, -trekLightDaysBefore(dayCount(period), period.trek?.importance)) || s.scheduledDate > period.endDate) continue;
      notes.push(`${nameOf(s.templateId)} op ${dayText(s.scheduledDate)} valt bij je tocht. Die verschuift niet zomaar. Kies zelf een andere dag als je fris wilt vertrekken.`);
    }
  }
  // The same for a test or race in a period without a gym.
  if (mode === 'add' && period.kind === 'no_gym') {
    for (const s of result.sessions) {
      if (s.status === 'skipped' || !idIsTestOrRace(s.templateId, byId) || s.scheduledDate < period.startDate || s.scheduledDate > period.endDate || s.scheduledDate < today) continue;
      notes.push(`${nameOf(s.templateId)} op ${dayText(s.scheduledDate)} valt in je periode zonder sportschool. Die verschuift niet zomaar. Kies zelf een andere dag als je hem thuis wilt lopen.`);
    }
    // What you fixed in place stays a gym session or a run as it is, and that is never silent.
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
  // A fixed appointment of a sport lapses in a holiday or on a trek, and the proposal says which one.
  if (mode === 'add') {
    // For days that are past the proposal moves nothing. It only says which days now count as away.
    const past = pastLeaveLine(period, today, replaces);
    if (past) notes.unshift(past);
    const fixedSports = input.context(periodsAfter).fixedSports ?? undefined;
    for (const item of fixedInLeave(input.today, period.endDate, fixedSports, [period])) notes.push(fixedLeaveNote(item));
    // In a period without a gym the fixed appointment stays, and the proposal says so. A stricter period on the same
    // day wins.
    if (period.kind === 'no_gym') for (const item of fixedKeptInNoGym(input.today, period.endDate, fixedSports, periodsAfter)) if (item.period.id === period.id) notes.push(fixedNoGymNote(item));
  }
  const program = passContext.program;
  notes.push(...(input.goals ?? []).filter((g) => g.planRole !== 'track').flatMap((g) => reachLostLine(g, planReach(g, { program, templates, sessions }, logs, today), planReach(g, { program, templates, sessions: result.sessions }, logs, today))));
  const { lines: lengths } = lengthChanges({ sessions, templates, program }, { sessions: result.sessions, templates, program }, { today, listedUntil: windowEnd, logged, named: new Set(items.map((i) => i.plannedSessionId ?? '')) });
  return { mode, period, ...(replaces ? { replaces } : {}), periodsAfter, proposal, notes: [...new Set(notes)], lengths };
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

// What the planning could not or may not change.
function notesFor(remaining: Finding[], inWindow: (date: string) => boolean, mode: 'add' | 'remove', yours: (id: string) => boolean): string[] {
  if (mode === 'remove') return [];
  const lines: string[] = [];
  for (const f of remaining) {
    if ((f.rule !== 'LEAVE-OFF' && f.rule !== 'LEAVE-LIGHT' && f.rule !== 'LEG-SPACING') || !inWindow(f.date)) continue;
    if (f.level === 1 && f.sessionIds.some(yours)) lines.push(`${f.message} Die heb je zelf vastgezet, dus die blijft staan.`);
    else if (f.level === 2) lines.push(`${f.message} Een test of wedstrijd verschuift niet zomaar. Kies zelf een andere dag.`);
    else lines.push(f.message);
  }
  return [...new Set(lines)];
}

// What the period moved goes back, what it let go comes back and what it placed goes. Never what is logged or past, and
// never what you moved yourself after it. With `change` the period is changed and not removed: what you moved yourself
// and the new period still makes short keeps its length and gets the mark of the new period.
function putBack(sessions: PlannedSession[], periodId: string, { today, from, known }: { today: string; from: string; known?: readonly LeavePeriod[] }, logged: Set<string | undefined>, byId: Map<string, SessionTemplate>, change?: { stillShort: (s: PlannedSession) => boolean; periodId: string }): PlannedSession[] {
  const out: PlannedSession[] = [];
  for (const s of sessions) {
    const mark = s.leave;
    // Let go by a period that went while another one still lay over that day: nobody else brings it back.
    const orphan = !!known && mark?.role === 'dropped' && s.status === 'skipped' && !known.some((p) => p.id === mark.periodId);
    if (!mark || (mark.periodId !== periodId && !orphan) || logged.has(s.id) || s.scheduledDate < today) { out.push(s); continue; }
    const byYou = s.lock?.by === 'user';
    if (mark.role === 'placed') {
      // Skipped by you, so there is nothing to take out.
      if (s.status === 'skipped') out.push(s);
      continue;
    }
    // Moved by you since: it stays where you put it, but loses its mark. Otherwise it keeps pointing at a period that
    // is gone or changed, and keeps asking for Akkoord when you drag it.
    const t = byId.get(s.templateId);
    // The own length of a shortened training comes back, also when you moved it since.
    const shortBack = mark.role === 'moved' && !!mark.shortened && !!t && s.plannedMinutes !== undefined && s.plannedMinutes === t.durationVariants.short;
    if (byYou && shortBack && change?.stillShort(s)) {
      out.push({ ...s, leave: { ...mark, periodId: change.periodId } });
      continue;
    }
    if (byYou) {
      const yours: PlannedSession = { ...s };
      delete yours.leave;
      if (shortBack) delete yours.plannedMinutes;
      // A training of yours that you let go for this period with Akkoord comes back on your day with your lock. When
      // the changed period still has no gym on that day, it stays let go with the new mark. This holds only for a row
      // that was let go on the day you put it, which is the day in the mark; one you moved since only loses its mark.
      if (mark.role === 'dropped' && s.status === 'skipped' && mark.from === s.scheduledDate) {
        if (tooEarlyFor(s.scheduledDate, t)) { out.push(s); continue; }
        if (change?.stillShort(s)) { out.push({ ...s, leave: { ...mark, periodId: change.periodId } }); continue; }
        yours.status = s.movedFromDate ? 'moved' : 'planned';
      }
      out.push(yours);
      continue;
    }
    if (!mark.from || mark.from < from) { out.push(s); continue; }
    // Just after illness its own day is too early for something heavy. What was let go or skipped since stays so, and what
    // moved keeps its later day.
    const early = tooEarlyFor(mark.from, t);
    if (early && s.status === 'skipped') { out.push(s); continue; }
    const back: PlannedSession = { ...s, status: 'planned', ...(early ? {} : { scheduledDate: mark.from, weekStartDate: mondayOfWeek(mark.from) }) };
    delete back.lock;
    delete back.leave;
    delete back.movedFromDate;
    // `shortBack` is true only when the mark says that the period shortened it, not when it was short for another
    // reason.
    if (shortBack) delete back.plannedMinutes;
    out.push(back);
  }
  return out;
}
