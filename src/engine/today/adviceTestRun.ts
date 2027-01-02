import { FATIGUE_THRESHOLDS } from '../body/legFatigue';
import { isPlainWalk, isRestTemplate } from '../history/sports';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { dayRules, mayPropose, recoveryState } from '../week/dayRules';
import { findHeavyConflicts, freshnessAt, respectsHeavySpacing, isHeavyBeforeTest, isLegHeavyTemplate, testRestHours, withTestRestHours } from '../planning/scheduler';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import { addDays, daysBetween, mondayOfWeek, formatWeekdayDateNL } from '../../utils/dates';
import { type AdviceInputs, type Advice, isDone, inProgram, leavesNextHardFresh, proposal, MAX_OPTIONS, recoveryWeekGuard } from './adviceShared';
import { raceDatesOf } from '../goals/raceWindow';
import { caughtUpFromIds } from '../history/sessionMerge';
import { PROPOSAL_LINE } from '../../data/proposalLine';

// Rule TEST-MAKE-ROOM. Trigger: the 5 km test run was missed or skipped. The test sets the race pace, so it is worth
// more than most trainings around it. Effect: a free day that keeps the spacing, or else the least important training
// on a fitting day gives way. Never the long run, the mountain hike, a race or leg strength. Always a proposal.
export const TEST_RUN_ID = 'tpl_test_run';
const TEST_ROOM_DAYS = 9;

// Lowest goes first; undefined is never taken out.
function removalCost(templateId: string, template: SessionTemplate): number | undefined {
  if (['tpl_strides_run', 'tpl_fartlek', 'tpl_progression_run', 'tpl_recovery_run', 'tpl_ruck_walk', 'tpl_bergconditie'].includes(templateId)) return 1;
  if (templateId === 'tpl_easy_run') return 2;
  if (template.type === 'strength' && !isLegHeavyTemplate(template)) return 3;
  if (['tpl_hill_intervals', 'tpl_hills_descent', 'tpl_intervals', 'tpl_tempo_run'].includes(templateId)) return 4;
  return undefined;
}

// A proposal to move one given test for another reason than a missed test or tired legs. The same search and spacing
// rules, around the date of the test itself.
export interface ForcedTestMove {
  sessionId: string;
  id: string;
  title: string;
  why: string;
}

// The retry of TEST-RETRY that did not happen gets one new day through the same search. Nothing the user locked moves
// or gives way for it, and without a fitting day there is no advice.
interface RetryAgain {
  row: PlannedSession;
  id: string;
  title: string;
  why: string;
  blocked: (date: string) => boolean;
  yours: (s: PlannedSession) => boolean;
  // A session that another open proposal already changes, or the leg day the leg card speaks for.
  taken: (s: PlannedSession) => boolean;
}

export function testRunAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, usedIds: Set<string>, forced?: ForcedTestMove, again?: RetryAgain): Advice[] {
  if (!mayPropose(inputs.asOf, inputs.illnessEpisodes)) return [];
  // In the recovery week after a race no test is caught up or tried again. A test that moves because of the evening
  // before (`forced`) is not catching up.
  if (!forced && recoveryWeekGuard(inputs)) return [];
  const test = templateById.get(TEST_RUN_ID);
  if (!test) return [];
  const today = inputs.asOf;
  const races = raceDatesOf(inputs.plannedSessions, templateById);
  // One rule for the choice of day (dayRules): illness, the taper of a race and the recovery after a closed goal.
  const rules = dayRules({ today, illness: inputs.illnessEpisodes, races, ...recoveryState(inputs.closingRecoveries) });
  const recovering = (d: string) => rules.holds(d, 'recovery');
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const open = (s: PlannedSession) => s.status !== 'skipped' && !loggedIds.has(s.id);
  // The two weeks before a race are the taper.
  if (!forced && inputs.plannedSessions.some((s) => s.templateId === 'tpl_race' && open(s) && daysBetween(today, s.scheduledDate) >= 0 && daysBetween(today, s.scheduledDate) <= 14)) return [];
  // A test on the rest day is arranged like a missed one, around its own date. This holds for any test ahead, because
  // the week check leaves the place of a test to this rule.
  const restDates = new Set(inputs.plannedSessions.filter((s) => open(s) && isRestTemplate(templateById.get(s.templateId))).map((s) => s.scheduledDate));
  const onRestDay = again ? undefined : inputs.plannedSessions
    // A test you put there yourself stays: your own hand needs no advice about an empty day.
    .filter((s) => s.templateId === TEST_RUN_ID && open(s) && s.lock?.by !== 'user' && s.scheduledDate > today && restDates.has(s.scheduledDate) && !usedIds.has(s.id))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
  // A test in the next two weeks for which the legs are clearly not fresh by the index. Near the line the card says
  // to decide during the warm-up.
  const notFresh = onRestDay || again ? undefined : inputs.plannedSessions
    .filter((s) => s.templateId === TEST_RUN_ID && open(s) && s.scheduledDate > today && daysBetween(today, s.scheduledDate) <= 14 && !usedIds.has(s.id)
      && freshnessAt(s.scheduledDate, inputs.plannedSessions.filter((o) => o.id !== s.id), templateById, inputs.logs).index > FATIGUE_THRESHOLDS.test.doubt)
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
  const forcedSession = forced ? inputs.plannedSessions.find((s) => s.id === forced.sessionId && s.templateId === TEST_RUN_ID && open(s)) : undefined;
  if (forced && !forcedSession) return [];
  const around = forcedSession ?? onRestDay ?? notFresh;
  // Another test already waits in the next two weeks.
  if (!around && inputs.plannedSessions.some((s) => s.templateId === TEST_RUN_ID && open(s) && s.scheduledDate >= today && daysBetween(today, s.scheduledDate) <= 14)) return [];

  // A retry that did not happen belongs to TEST-RETRY, so that one voice asks and one answer is enough.
  const caughtUp = caughtUpFromIds(inputs.plannedSessions);
  const lost = again?.row ?? around ?? inputs.plannedSessions
    .filter((s) => s.templateId === TEST_RUN_ID && !loggedIds.has(s.id) && !isDone(s, inputs.logs, loggedIds) && inProgram(s, inputs.program) && !inputs.removedByPlanIds?.has(s.id) && !caughtUp.has(s.id) && !usedIds.has(s.id) && !inputs.retryRows?.has(s.id)
      && !rules.ill(s.scheduledDate)
      // A test from the taper of a race lapses, the same as in Week.
      && !rules.taperDone(s.scheduledDate)
      && (s.status === 'skipped' ? daysBetween(s.scheduledDate, today) >= -14 && daysBetween(s.scheduledDate, today) <= 7 : s.scheduledDate < today && daysBetween(s.scheduledDate, today) <= 7))
    .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
  if (!lost) return [];

  const load = (without: Set<string>) => inputs.plannedSessions.filter((s) => s.id !== lost.id && !without.has(s.id) && s.status !== 'skipped' && (s.scheduledDate >= today || loggedIds.has(s.id)));
  const weekOf = (date: string) => inputs.plannedSessions.filter((s) => s.weekStartDate === mondayOfWeek(date) && s.id !== lost.id && s.status !== 'skipped');
  // The days after today, or around the date of the test itself, nearest first. Never a rest day.
  const days = around
    ? Array.from({ length: 9 }, (_, i) => addDays(lost.scheduledDate, [1, -1, 2, -2, 3, -3, 4, -4, 5][i]))
      .filter((d) => d > today && !restDates.has(d) && !rules.ill(d) && (forced !== undefined || !recovering(d)))
    : Array.from({ length: TEST_ROOM_DAYS }, (_, i) => addDays(today, i + 1))
      .filter((d) => !recovering(d) && (!again || (!again.blocked(d) && !rules.ill(d))));
  const ruleId = forced ? 'TEST-INFLUENCE' : again ? 'TEST-RETRY' : 'TEST-MAKE-ROOM';
  const by = ['engine/adviceEngine.ts', again ? 'TEST-RETRY' : 'TEST-MAKE-ROOM'];
  const why = forced?.why ?? again?.why ?? `De testloop van 5 km is het meetpunt voor je wedstrijdtempo: daaruit volgen je tempo en je voorspelde tijd. Daarom hoort hij erin, ook als er een andere training voor moet wijken. ${PROPOSAL_LINE}`;
  const missedWord = lost.status === 'skipped' ? 'overgeslagen' : 'gemist';
  const title = forced ? forced.title : again ? again.title : onRestDay ? `Testloop van ${formatWeekdayDateNL(lost.scheduledDate)} staat op een lege dag` : notFresh ? `Testloop van ${formatWeekdayDateNL(lost.scheduledDate)}: je benen zijn dan nog niet fris` : `Testloop van ${formatWeekdayDateNL(lost.scheduledDate)} ${missedWord}`;
  const adviceId = forced?.id ?? again?.id ?? `testroom:${lost.id}`;
  const moveItem = (date: string): PlanChangeItem => ({ plannedSessionId: lost.id, action: 'move', fromDate: lost.scheduledDate, toDate: date, reason: 'De testloop is het meetpunt voor je tempo.', generatedBy: by });

  // Leg strength moves out of the way before anything is dropped: to after the test, the same evening or in the days
  // after. Running first and lifting later leaves the next run alone (Doma and Deakin 2013). Strength that does not
  // fit beside the test moves to the nearest day where it fits. Moved leg strength must not leave the next hard
  // session too heavy.
  const nextHardStaysFresh = (d: string, s: PlannedSession, others: PlannedSession[]) => leavesNextHardFresh(inputs, templateById, d, s, others);

  function moveStrengthFor(date: string): Advice[] | undefined {
    if (!test || !lost) return undefined;
    const base = load(new Set());
    const sameDay = base.filter((s) => s.scheduledDate === date && templateById.get(s.templateId)?.type !== 'recovery');
    const roomOk = dayHasRoomFor(date, test, weekOf(date), templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, inputs.asOf);
    const blockers = findHeavyConflicts(lost.id, test, date, base, templateById, inputs.logs);
    const toMove = [...blockers, ...(roomOk ? [] : sameDay.filter((s) => !blockers.some((b) => b.id === s.id)))];
    if (toMove.length === 0 || !toMove.every(movable)) return undefined;
    const testAt: PlannedSession = { ...lost, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned' };
    let now = base;
    const moves: { session: PlannedSession; to: string }[] = [];
    for (const s of toMove) {
      const t = templateById.get(s.templateId)!;
      const legs = isLegHeavyTemplate(t);
      const others = now.filter((o) => o.id !== s.id);
      // Leg strength goes after the test, that evening first; upper body to the nearest free day.
      const targets = legs ? [0, 1, 2, 3] : [1, -1, 2, -2, 3];
      const to = targets.map((d) => addDays(date, d)).find((d) => {
        if (d < (inputs.placeFrom ?? today) || d === s.scheduledDate && d === date || restDates.has(d) || rules.ill(d) || !!again?.blocked(d)) return false;
        const week = [...weekOf(d).filter((o) => o.id !== s.id && !moves.some((m) => m.session.id === o.id)), ...moves.filter((m) => m.to === d).map((m) => ({ ...m.session, scheduledDate: m.to })), ...(d === date ? [testAt] : [])];
        return dayHasRoomFor(d, t, week, templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, inputs.asOf)
          && respectsHeavySpacing(d, t, [...others, testAt], templateById, inputs.logs, s.id)
          && nextHardStaysFresh(d, s, [...others, testAt]);
      });
      if (!to) break;
      moves.push({ session: s, to });
      now = [...others, { ...s, scheduledDate: to, weekStartDate: mondayOfWeek(to) }];
    }
    const weekAfter = [...weekOf(date).filter((o) => !moves.some((m) => m.session.id === o.id)), ...moves.map((m) => ({ ...m.session, scheduledDate: m.to }))];
    if (moves.length !== toMove.length || !dayHasRoomFor(date, test, weekAfter, templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, inputs.asOf) || !respectsHeavySpacing(date, test, now, templateById, inputs.logs, lost.id)) return undefined;
    const moveLines = moves.map((m) => `${templateById.get(m.session.templateId)?.name ?? 'Kracht'} naar ${m.to === date ? `${formatWeekdayDateNL(m.to)}, na de test (liefst 6 uur later)` : formatWeekdayDateNL(m.to)}`);
    const items: PlanChangeItem[] = [
      ...moves.map((m): PlanChangeItem => ({ plannedSessionId: m.session.id, action: 'move', fromDate: m.session.scheduledDate, toDate: m.to, reason: 'Na de test, zodat je benen fris zijn voor de testloop.', generatedBy: by })),
      moveItem(date),
    ];
    const effect = `Doe hem ${formatWeekdayDateNL(date)}, en ${moveLines.join(' en ')}. Eerst lopen en daarna kracht verstoort je volgende loop niet, andersom wel.`;
    return [{ id: adviceId, trigger: around || again ? 'plan_update' : 'session_missed', ruleId, title, effect, why, priority: 3, proposal: proposal(title, items, `De testloop komt op ${formatWeekdayDateNL(date)}; ${moveLines.join('; ')}.`, why) }];
  }

  // Nearest day first: a free day, or a day that becomes free by moving strength, before the next day is tried.
  const isStrength = (s: PlannedSession) => templateById.get(s.templateId)?.type === 'strength';
  const movable = (s: PlannedSession) => isStrength(s) && s.scheduledDate >= today && !loggedIds.has(s.id) && !again?.yours(s) && !again?.taken(s);
  // The smallest change wins: a day further away weighs one, every training moved aside two.
  const daysFrom = (date: string) => (around ? Math.abs(daysBetween(lost.scheduledDate, date)) : daysBetween(today, date));
  interface Candidate { cost: number; date: string; label: string; effect: string; proposal: PlanChangeProposal }
  const candidates: Candidate[] = [];
  for (const date of days) {
    const free = dayHasRoomFor(date, test, weekOf(date), templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, inputs.asOf)
      && respectsHeavySpacing(date, test, load(new Set()), templateById, inputs.logs, lost.id);
    if (!free) {
      const moved = moveStrengthFor(date);
      if (moved) {
        const extra = moved[0].proposal!.changes.filter((c) => c.plannedSessionId !== lost.id);
        const label = `${formatWeekdayDateNL(date)}, ${extra.map((c) => `${templateById.get(inputs.plannedSessions.find((x) => x.id === c.plannedSessionId)?.templateId ?? '')?.name ?? 'training'} naar ${formatWeekdayDateNL(c.toDate!)}`).join(', ')}`;
        candidates.push({ cost: daysFrom(date) + 2 * extra.length, date, label, effect: moved[0].effect, proposal: moved[0].proposal! });
      }
      continue;
    }
    const sameDayLegs = weekOf(date).filter((s) => s.scheduledDate === date && open(s) && (() => { const t = templateById.get(s.templateId); return !!t && t.type === 'strength' && isLegHeavyTemplate(t); })());
    const legsName = sameDayLegs.length > 0 ? templateById.get(sameDayLegs[0].templateId)?.name ?? 'Beenkracht' : undefined;
    const legsNote = legsName ? ` ${legsName} die dag pas na de test, liefst 6 uur later (minstens 3): eerst lopen, dan kracht.` : '';
    // The option shows this leg day, so accepting it also fixes it.
    const keeps = sameDayLegs.filter((l) => !again?.yours(l) && !again?.taken(l)).map((l): PlanChangeItem => ({ plannedSessionId: l.id, action: 'keep', reason: `${legsName} blijft die dag, na de test.`, generatedBy: by }));
    candidates.push({ cost: daysFrom(date), date, label: `${formatWeekdayDateNL(date)}${legsName ? `, ${legsName} erna` : ''}`, effect: `Doe hem ${formatWeekdayDateNL(date)}.${legsNote}`, proposal: proposal(title, [moveItem(date), ...keeps], `De testloop komt op ${formatWeekdayDateNL(date)}.`, why) });
  }

  const isWalkRow = (s: PlannedSession) => { const t = templateById.get(s.templateId); return !!t && isPlainWalk(t); };

  // Dropping weighs more than moving, so these come after the options above. In a test week the test is the quality
  // session, so the hills of that week may go.
  for (const date of days) {
    // What is on that day only has to go when the test does not fit beside it.
    const fitsBeside = dayHasRoomFor(date, test, weekOf(date), templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, inputs.asOf);
    // A walk is never let go to make room, so a day it fills is no option.
    if (!fitsBeside && inputs.plannedSessions.some((s) => s.scheduledDate === date && open(s) && isWalkRow(s))) continue;
    const there = fitsBeside ? [] : inputs.plannedSessions.filter((s) => s.scheduledDate === date && s.id !== lost.id && open(s) && templateById.get(s.templateId)?.type !== 'recovery');
    const blockers = findHeavyConflicts(lost.id, test, date, load(new Set(there.map((s) => s.id))), templateById, inputs.logs);
    const remove = [...there, ...blockers.filter((b) => !there.some((t) => t.id === b.id))];
    if (remove.length === 0 || remove.some((s) => loggedIds.has(s.id) || s.scheduledDate < today || !!again?.yours(s) || !!again?.taken(s))) continue;
    const costs = remove.map((s) => { const t = templateById.get(s.templateId); return t ? removalCost(s.templateId, t) : undefined; });
    if (costs.some((c) => c === undefined)) continue;
    if (!respectsHeavySpacing(date, test, load(new Set(remove.map((s) => s.id))), templateById, inputs.logs, lost.id)) continue;
    const names = remove.map((s) => templateById.get(s.templateId)?.name ?? 'training');
    const items: PlanChangeItem[] = [
      ...remove.map((s): PlanChangeItem => ({ plannedSessionId: s.id, action: 'remove', reason: 'Plaats gemaakt voor de testloop.', generatedBy: by })),
      moveItem(date),
    ];
    const verb = remove.length === 1 ? 'vervalt' : 'vervallen';
    const sameDay = remove.every((s) => s.scheduledDate === date);
    const effect = sameDay
      ? `Er is geen vrije dag. Voorstel: ${names.join(' en ')} van ${formatWeekdayDateNL(date)} ${verb} en de testloop komt daar.`
      : `Er is geen dag met frisse benen. Voorstel: de testloop op ${formatWeekdayDateNL(date)}, en ${remove.map((s) => `${templateById.get(s.templateId)?.name ?? 'training'} van ${formatWeekdayDateNL(s.scheduledDate)}`).join(' en ')} ${verb}. In een testweek is de test je kwaliteitstraining.`;
    candidates.push({ cost: daysFrom(date) + 3 + (costs as number[]).reduce((a, b) => a + b, 0), date, label: `${formatWeekdayDateNL(date)}, ${names.join(' en ')} ${verb}`, effect, proposal: proposal(title, items, `${names.join(' en ')} ${verb}; de testloop komt op ${formatWeekdayDateNL(date)}.`, why) });
  }

  // One option per day, so that a no to tomorrow still leaves other days.
  for (const c of candidates) c.label = `Testloop ${c.label}`;
  const ranked = candidates.sort((a, b) => a.cost - b.cost || a.date.localeCompare(b.date)).filter((c, n, all) => all.findIndex((o) => o.date === c.date) === n).slice(0, MAX_OPTIONS);
  const trigger = around || again ? 'plan_update' as const : 'session_missed' as const;
  if (ranked.length > 0) {
    const [first] = ranked;
    return [{ id: adviceId, trigger, ruleId, title, effect: first.effect, why, priority: 3, proposal: first.proposal, options: ranked.length > 1 ? ranked.map((c) => ({ label: c.label, effect: c.effect, proposal: c.proposal })) : undefined }];
  }
  // The retry gets no advice without a workable day.
  if (again) return [];
  // No day with 72 hours of rest: the text says so, and the best day at 48 hours becomes a proposal of its own with
  // the hours in the text.
  if (!forced && testRestHours() === 72) {
    const noDay = around ? 'Rond die dag is er geen dag met 72 uur rust na een zware dag.' : `Binnen ${TEST_ROOM_DAYS} dagen is er geen dag met 72 uur rust na een zware dag.`;
    const at48 = withTestRestHours(48, () => testRunAdvice(inputs, templateById, usedIds)).find((a) => a.id === adviceId && a.proposal);
    if (at48?.proposal) {
      const date = at48.proposal.changes.find((c) => c.plannedSessionId === lost.id)?.toDate ?? lost.scheduledDate;
      const heavy = lastHeavyNear(date, inputs, templateById, lost.id);
      const hours = heavy ? ` Dan staat de test ${daysBetween(heavy.date, date) * 24} uur na ${heavy.name}, niet de 72 uur van het advies.` : '';
      const effect = `${noDay} Op 48 uur kan het wel: ${at48.effect.charAt(0).toLowerCase()}${at48.effect.slice(1)}${hours}`;
      return [{ id: adviceId, trigger, ruleId, title, effect, why, priority: 3, proposal: { ...at48.proposal, consequences: `${noDay} ${at48.proposal.consequences}${hours}` } }];
    }
    return [{ id: adviceId, trigger, ruleId, title, effect: `${noDay} De volgende testloop staat in je plan; je kunt de testloop ook zelf in Week verplaatsen.`, why, priority: 1 }];
  }
  return [{ id: adviceId, trigger, ruleId, title, effect: 'De komende dagen is er geen goede plek voor de testloop zonder je zware dagen te raken. De volgende testloop staat in je plan; je kunt de testloop ook zelf in Week verplaatsen.', why, priority: 1 }];
}

// Planned and not skipped, or logged. Gives the hours in the text of a test at 48 hours.
function lastHeavyNear(date: string, inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, except: string): { date: string; name: string } | undefined {
  const heavy = (templateId: string) => { const t = templateById.get(templateId); return !!t && isHeavyBeforeTest(t); };
  const near = (d: string) => daysBetween(d, date) >= 1 && daysBetween(d, date) <= 2;
  const planned = inputs.plannedSessions.filter((s) => s.id !== except && s.status !== 'skipped' && near(s.scheduledDate) && heavy(s.templateId)).map((s) => ({ date: s.scheduledDate, templateId: s.templateId }));
  const logged = inputs.logs.filter((l) => near(l.completedDate) && heavy(l.templateId)).map((l) => ({ date: l.completedDate, templateId: l.templateId }));
  const last = [...planned, ...logged].sort((a, b) => b.date.localeCompare(a.date))[0];
  return last ? { date: last.date, name: templateById.get(last.templateId)?.name ?? 'een zware dag' } : undefined;
}

// The same preview, spacing and consent as every other proposal. Undefined without a place that keeps the leg rules.
export function testMoveAdvice(inputs: AdviceInputs, forced: ForcedTestMove): Advice | undefined {
  const templateById = new Map(inputs.templates.map((t) => [t.id, t]));
  return testRunAdvice(inputs, templateById, new Set(), forced).find((a) => a.proposal);
}
