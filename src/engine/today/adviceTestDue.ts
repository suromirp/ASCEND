// Rule TEST-DUE. Triggers, the first that holds: a race ahead without a counting test of the last eight weeks; back after a
// long stop or illness; two ordinary runs above the threshold; a wide margin (engine/body/thresholdMargin.ts). Effect: one
// run of the coming ten days becomes a 5 km test on its own day. No day changes; at most one other run next to it becomes
// an easy one in the same proposal. Without a day on which that fits it says nothing. Who has not run 5 km lately gets no
// test. Pure.

import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { PlanChangeItem } from '../../models/planChange';
import { PROPOSAL_LINE } from '../../data/proposalLine';
import { testDueText } from '../../text/testDue';
import { addDays, daysBetween, formatWeekdayDateNL, mondayOfWeek } from '../../utils/dates';
import { openComplaints } from '../body/bodyMap';
import { runsAboveThreshold, thresholdMargin, trainingBreaks } from '../body/thresholdMargin';
import { FATIGUE_THRESHOLDS } from '../body/legFatigue';
import { isRaceGoal } from '../goals/goalLabels';
import { raceDatesOf } from '../goals/raceWindow';
import { logSport, templateSport } from '../history/sports';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import { findHeavyConflicts, freshnessAt } from '../planning/scheduler';
import { hasRole, idIsTestOrRace } from '../planning/templateRoles';
import { OLD_TEST_WEEKS, testAgeWeeks } from '../running/raceForecast';
import { countedTests, type CountedTests } from '../running/racePrediction';
import { dayRules, mayPropose, recoveryState } from '../week/dayRules';
import { floorWeeks } from '../week/floorWeeks';
import { lockLevel } from '../week/weekValidator';
import { type Advice, type AdviceInputs, proposal, recoveryWeekGuard } from './adviceShared';
import { TEST_RUN_ID } from './adviceTestRun';
import { calmStartOpen, currentCalmStart, currentRaceLadder } from './calmStart';

const AHEAD_DAYS = 10;
// A test or race this close ahead gives the number itself, so there are always two weeks between two of them.
const NEXT_DAYS = 24;
// A test you skipped or ran this recently is not asked again.
const RECENT_DAYS = 21;
// Closer to the race a test costs fresh legs (the same line as the last weeks of raceForecast.ts).
const BEFORE_RACE_DAYS = 21;
const HARD_RPE = 8;
const PROVEN_KM = 5;
const PROVEN_DAYS = 42;
const EASY = 'tpl_easy_run';
// After a stop or illness first two ordinary weeks.
const BACK_DAYS = 14;
// Without a race the threshold asks, and not sooner than this after a test.
const THRESHOLD_WEEKS = 12;
const ABOVE_RUNS = 2;

interface DuePlan {
  run: PlannedSession;
  // The run too close to the test, which becomes an easy one.
  eased?: PlannedSession;
  cost: number;
}

/** The first running race ahead, whatever place that goal has in the plan. */
export function raceForTest(goals: readonly TrainingGoal[], today: string): AdviceInputs['testRace'] {
  const dated = goals.filter((g): g is TrainingGoal & { targetDate: string } => g.status === 'active' && isRaceGoal(g) && !!g.targetDate && g.targetDate > today);
  const first = dated.sort((a, b) => a.targetDate.localeCompare(b.targetDate))[0];
  return first && { goalId: first.id, name: first.name, raceDate: first.targetDate };
}

interface DueReason {
  id: string;
  lead: string;
  brief: string;
  why: string;
}

function dueReason(inputs: AdviceInputs, counted: CountedTests): DueReason | undefined {
  const today = inputs.asOf;
  const race = inputs.testRace;
  const last = counted.tests.at(-1);
  const key = last?.date ?? 'geen';
  const weeks = last && testAgeWeeks(last.date, today);
  const answered = [...inputs.respondedIds].filter((id) => id.startsWith('testdue:') && id.endsWith(`:${key}`));
  // One that waits for your answer, or that you left out, was run all the same.
  const ran = [...counted.tests, ...counted.waiting, ...counted.ignored].map((t) => t.date).filter((d) => d <= today).sort().at(-1);

  if (race && (ran === undefined || testAgeWeeks(ran, today) >= OLD_TEST_WEEKS)) {
    const id = `testdue:${race.goalId}:${key}`;
    // An answer for another race, or from before this race, does not hold here.
    if (answered.some((a) => a === id || a.endsWith(`+${race.goalId}:${key}`))) return undefined;
    return weeks === undefined
      ? { id, lead: testDueText.leadNone(race.name), brief: testDueText.briefNone, why: testDueText.why(PROPOSAL_LINE) }
      : { id, lead: testDueText.leadOld(race.name, weeks), brief: testDueText.briefOld(weeks), why: testDueText.why(PROPOSAL_LINE) };
  }

  if (answered.length > 0) return undefined;
  const margin = inputs.testThreshold && { settings: inputs.testThreshold, logs: inputs.logs, options: { judgments: inputs.testJudgments, ask: inputs.askDoubtTest, templates: inputs.templates }, today };
  const state = margin && thresholdMargin(margin);
  if (!race && !state) return undefined;
  const why = testDueText.whyThreshold(PROPOSAL_LINE);
  // With a race the paces count, and those come from the last test. Without one a newer threshold is enough. Long back
  // is no news any more.
  const from = !race && state?.since && ran && state.since > ran ? state.since : ran;
  const pause = from === undefined ? undefined : trainingBreaks(inputs.logs, inputs.illnessEpisodes, today, from).at(-1);
  if (pause && testAgeWeeks(pause.end ?? today, today) < OLD_TEST_WEEKS && (race || state?.testHelps)) {
    const stop = pause.kind === 'stop';
    // The race in the id: a no here is then also a no to the question for that race.
    return { id: `testdue:pauze-${pause.from}${race ? `+${race.goalId}` : ''}:${key}`, lead: stop ? testDueText.leadStop(Math.floor(daysBetween(pause.from, pause.end ?? today) / 7)) : testDueText.leadIll, brief: stop ? testDueText.briefStop : testDueText.briefIll, why: testDueText.whyBreak(PROPOSAL_LINE) };
  }
  // From here the question is about the threshold alone, so a test must be able to change something. With a race the
  // question for that race comes first.
  if (race || !margin || !state?.testHelps) return undefined;
  if (ran !== undefined && testAgeWeeks(ran, today) < THRESHOLD_WEEKS) return undefined;
  if (!state.lab && runsAboveThreshold(margin, ran).length >= ABOVE_RUNS) return { id: `testdue:lopen:${key}`, lead: testDueText.leadAbove(state.value), brief: testDueText.briefAbove, why };
  if (state.wide) return { id: `testdue:drempel:${key}`, lead: testDueText.leadWide(state.low, state.high), brief: testDueText.briefWide, why };
  return undefined;
}

/** `accepts`: whether the plan after these changes raises no new concern (adviceCompute.ts). */
export function testDueAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, usedIds: ReadonlySet<string>, accepts: (items: PlanChangeItem[]) => boolean): Advice[] {
  const today = inputs.asOf;
  const test = templateById.get(TEST_RUN_ID);
  const race = inputs.testRace;
  if (!test) return [];
  const why = dueReason(inputs, countedTests(inputs.logs, { judgments: inputs.testJudgments, ask: inputs.askDoubtTest, templates: inputs.templates }));
  if (!why) return [];
  // Whatever the reason: no hard test during a long stop or illness, nor in the first two weeks after it, and a run from
  // before it proves nothing about now.
  const backs = trainingBreaks(inputs.logs, inputs.illnessEpisodes, today).map((b) => b.end ?? today);
  if (backs.some((d) => daysBetween(d, today) < BACK_DAYS)) return [];
  const provenFrom = backs.sort().at(-1) ?? '';

  if (!mayPropose(today, inputs.illnessEpisodes) || recoveryWeekGuard(inputs) || openComplaints(inputs.injuries, today).length > 0) return [];
  if (calmStartOpen(currentCalmStart(), today, currentRaceLadder())) return [];
  if (!inputs.logs.some((l) => logSport(l) === 'running' && (l.cardioData?.distanceKm ?? 0) >= PROVEN_KM && l.completedDate <= today && l.completedDate >= provenFrom && daysBetween(l.completedDate, today) <= PROVEN_DAYS)) return [];

  // A test or race you just ran counts here, also when it gave no usable time.
  if (inputs.logs.some((l) => idIsTestOrRace(l.templateId, templateById) && l.completedDate <= today && daysBetween(l.completedDate, today) <= RECENT_DAYS)) return [];
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const isTest = (s: PlannedSession) => idIsTestOrRace(s.templateId, templateById) || s.raceEase?.templateId === TEST_RUN_ID;
  const stands = (s: PlannedSession) => {
    const days = daysBetween(today, s.scheduledDate);
    if (s.status === 'skipped') return s.leave?.role !== 'dropped' && Math.abs(days) <= RECENT_DAYS;
    return !loggedIds.has(s.id) && days >= -RECENT_DAYS && days <= NEXT_DAYS;
  };
  if (inputs.plannedSessions.some((s) => isTest(s) && stands(s))) return [];

  const rules = dayRules({ today, leave: inputs.leave, illness: inputs.illnessEpisodes, races: raceDatesOf(inputs.plannedSessions, templateById), ...recoveryState(inputs.closingRecoveries) });
  const free = (s: PlannedSession) => s.status !== 'skipped' && !s.raceEase && !usedIds.has(s.id) && lockLevel(s, loggedIds, today) === 3;
  const easy = templateById.get(EASY);
  // Also a run outside the plan.
  const hardToday = inputs.logs.some((l) => {
    const t = templateById.get(l.templateId);
    return l.completedDate === today && logSport(l) === 'running' && ((t && hasRole(t, 'hard_run')) || (l.rpe ?? 0) >= HARD_RPE);
  });
  // The user kept only what matters most in these weeks, so nothing gets harder there.
  const floors = floorWeeks(inputs.extraSession?.planChangeLog ?? [], inputs.plannedSessions);
  const planFor = (run: PlannedSession): DuePlan | undefined => {
    const t = templateById.get(run.templateId);
    const date = run.scheduledDate;
    if (!t || templateSport(t) !== 'running' || !free(run)) return undefined;
    // In the place of a hard run the week gets no heavier, so that comes first. The long run gives way last.
    const cost = hasRole(t, 'hard_run') ? 0 : run.templateId === EASY ? 1 : hasRole(t, 'long') ? 2 : undefined;
    if (cost === undefined || date <= today || date > addDays(today, AHEAD_DAYS) || (race && date > addDays(race.raceDate, -BEFORE_RACE_DAYS))) return undefined;
    if (hardToday && daysBetween(today, date) <= 1) return undefined;
    if (floors.has(mondayOfWeek(date))) return undefined;
    if (rules.ill(date) || rules.holds(date, 'off', 'trek', 'light', 'recovery')) return undefined;
    let others = inputs.plannedSessions.filter((o) => o.id !== run.id && o.status !== 'skipped' && (o.scheduledDate >= today || loggedIds.has(o.id)));
    // The spacing rule lets a tempo run stand the day before; for an honest test that is too close.
    const hardBeside = others.filter((o) => { const ot = templateById.get(o.templateId); return !!ot && hasRole(ot, 'hard_run') && Math.abs(daysBetween(o.scheduledDate, date)) <= 1; });
    const near = [...new Set([...findHeavyConflicts(run.id, test, date, others, templateById, inputs.logs), ...hardBeside])];
    const [eased] = near;
    if (eased) {
      const et = templateById.get(eased.templateId);
      if (near.length > 1 || cost === 2 || !easy || !et || templateSport(et) !== 'running' || !free(eased) || eased.scheduledDate <= today || floors.has(mondayOfWeek(eased.scheduledDate))) return undefined;
      others = others.map((o) => (o.id === eased.id ? { ...o, templateId: EASY, plannedMinutes: undefined } : o));
    }
    if (freshnessAt(date, others, templateById, inputs.logs).index > FATIGUE_THRESHOLDS.test.fresh) return undefined;
    // What already stood together on that day may stay together: the test is no longer than what it replaces.
    const week = others.filter((o) => o.weekStartDate === run.weekStartDate);
    const room = (x: SessionTemplate) => dayHasRoomFor(date, x, week, templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, today);
    if (!room(test) && (room(t) || test.durationVariants.full > (run.plannedMinutes ?? t.durationVariants.full))) return undefined;
    return { run, eased, cost: cost + (eased ? 3 : 0) };
  };
  const by = ['engine/adviceEngine.ts', 'TEST-DUE'];
  const becomes = (s: PlannedSession, t: SessionTemplate, reason: string): PlanChangeItem => ({
    plannedSessionId: s.id, action: 'move', fromDate: s.scheduledDate, toDate: s.scheduledDate, templateId: t.id, plannedMinutes: t.durationVariants.full, reason, generatedBy: by,
  });
  const itemsFor = (p: DuePlan) => [becomes(p.run, test, testDueText.reason), ...(p.eased && easy ? [becomes(p.eased, easy, testDueText.easedReason)] : [])];
  const found = inputs.plannedSessions.flatMap((s) => planFor(s) ?? [])
    .sort((a, b) => a.cost - b.cost || a.run.scheduledDate.localeCompare(b.run.scheduledDate) || a.run.id.localeCompare(b.run.id))
    .find((p) => accepts(itemsFor(p)));
  if (!found) return [];

  const when = formatWeekdayDateNL(found.run.scheduledDate);
  const title = testDueText.title(when);
  const nameOf = (s: PlannedSession) => templateById.get(s.templateId)?.name ?? '';
  const change = [testDueText.change(nameOf(found.run), when), ...(found.eased ? [testDueText.eased(nameOf(found.eased), formatWeekdayDateNL(found.eased.scheduledDate))] : []), testDueText.rest].join(' ');
  return [{
    id: why.id, trigger: 'plan_update', ruleId: 'TEST-DUE', title, lead: why.lead, brief: why.brief,
    effect: `${why.lead} ${change} ${testDueText.tip} ${testDueText.decline}`, tip: testDueText.tip, why: why.why, priority: 1,
    proposal: proposal(title, itemsFor(found), change, why.why),
  }];
}
