// The offers on Vandaag for a plan that waits for your word: past a main goal that is over but open, to a trek or the next
// one, or, for a plan from before a rule of the planning, that rule (several races, a beginner, hikes that follow the route
// of a trek, the day before the main trek, hiking weekends, a third run, more strength after the race). Such a plan only changes after Akkoord. Each has
// one id, so "Liever niet" does not come back. One at a time, the past main goal and the treks first. Pure.

import { PROPOSAL_LINE } from '../../data/proposalLine';
import { LADDER_STRENGTH } from '../../data/raceLadder';
import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import { goalsText } from '../../text/goals';
import { ladderText } from '../../text/ladder';
import { racePrepText } from '../../text/racePrep';
import { wholeBodyText } from '../../text/wholeBody';
import { inDutch } from '../../text/language';
import { closingAdviceId, closingVisibleOnToday } from '../goals/goalClosing';
import { goalTiming } from '../goals/goalRoute';
import { isPlanned } from '../goals/goalLabels';
import { mainGoal } from '../goals/mainGoal';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { calmGoalDaysConsent } from '../running/calmGoalDays';
import { GOAL_DAYS_ID, goalDaysOffer } from '../running/calmGoalDaysOffer';
import { raceBuildUpConsent } from '../running/raceBuildUp';
import { RACE_BUILD_UP_ID } from '../running/raceLeadInOffer';
import { raceBuildUpOffer, racesAhead, type RacePlan } from '../running/raceBuildUpOffer';
import { moreStrengthChange, thirdRunChange, type ThirdRunChange, type ThirdRunFacts } from '../running/thirdRun';
import { raceLadderOf } from '../running/ladderRaces';
import type { Advice } from '../today/adviceShared';
import { calmStartOpen, isSteadyLadder, parseCalmLadder, parseCalmStart, raceLadderEnd, raceLadderTempoFrom, tempoTooLate } from '../today/calmStart';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { parseSessionCap } from './sessionCap';
import { beginnerStart, isUnderWay, trainsRegularly, weekTrainings, type PlanSettings } from './beginnerQuestion';
import { weekendOffer, weekendStepLines, withWeekendStep } from './weekendStepOffer';
import { routeOfferId, routeOfPlan, routeTrek, trekRouteConsent, trekRouteLines, trekRouteOn, withoutFirstDays } from './trekRoute';
import { phaseTrek, plannedTreks, trekEnd, trekPhasesAgreed, trekPhasesConsent, trekPhasesOn, type DatedGoal } from './trekPhases';

export type PlanUpdate = 'pastMain' | 'trek' | 'nextTrek' | 'races' | 'goalDays' | 'ladder' | 'start' | 'route' | 'weekend' | 'run' | 'strength';

interface Facts {
  settings: PlanSettings & RacePlan['settings'] & ThirdRunFacts['settings'] & { trekRoute?: unknown; walkBeforeMain?: unknown; sessionCap?: unknown };
  goals: readonly TrainingGoal[];
  milestones: readonly GoalMilestone[];
  today: string;
  logs: readonly SessionLog[];
  templates: SessionTemplate[];
  strategies?: ThirdRunFacts['strategies'];
}
interface ProposalFacts extends Facts {
  planned: readonly PlannedSession[];
  /** Your no to the smaller hiking weekends. */
  declined?: (id: string) => boolean;
  program: Program | null | undefined;
}

/** The Akkoord, as it goes into the settings. */
export const planUpdateConsent = (update: Exclude<PlanUpdate, 'weekend' | 'pastMain' | 'run' | 'strength'>, today: string) =>
  (update === 'races' ? { ...raceBuildUpConsent, ...calmGoalDaysConsent } : update === 'goalDays' ? calmGoalDaysConsent : update === 'route' ? trekRouteConsent
    : update === 'trek' || update === 'nextTrek' ? { ...trekPhasesConsent, trekPhasesFrom: today, ...(update === 'trek' ? trekRouteConsent : {}) }
      : { ...(update === 'start' ? { calmStart: mondayOfWeek(today) } : {}), calmLadder: 'gentle' as const });

/** What the Akkoord changes: a setting, or the past main goal the plan goes on past. For a trek and its route the weekends ride along, so they do not come as a second question.
 * For a third run or more strength also the trainings and the strength block. */
export function planUpdateChange(update: PlanUpdate, facts: ProposalFacts): { settings?: ReturnType<typeof planUpdateConsent> | ThirdRunChange['settings']; program?: Program; weekendsToo?: true; goals?: TrainingGoal[]; trigger?: 'goal_changed' } & Partial<Pick<ThirdRunChange, 'strengthBlock' | 'startItems'>> {
  if (update === 'run' || update === 'strength') {
    const change = daysOf(update, facts);
    return change ? { settings: change.settings, strengthBlock: change.strengthBlock, startItems: change.startItems } : {};
  }
  if (update === 'weekend') return { program: withWeekendStep(facts) };
  if (update === 'pastMain') {
    const main = pastMain(facts)?.main;
    return { trigger: 'goal_changed', weekendsToo: true, goals: main ? [{ ...main, passedDate: main.targetDate }] : [] };
  }
  return { settings: planUpdateConsent(update, facts.today), ...(update === 'trek' || update === 'nextTrek' || update === 'route' ? { weekendsToo: true as const } : {}) };
}

// Not on the ladder of walking and jogging, where the extra day would only be a walk.
const thirdRunOf = (facts: ProposalFacts) => {
  const { settings, goals, logs, today } = facts;
  return parseCalmLadder(settings.calmLadder) && calmStartOpen(settings.calmStart, today, raceLadderOf(settings, goals, logs, today)) ? undefined : thirdRunChange(facts);
};

const daysOf = (update: PlanUpdate, facts: ProposalFacts) => (update === 'run' ? thirdRunOf(facts) : update === 'strength' ? moreStrengthChange(facts) : undefined);

const treksAhead = ({ goals, milestones, today }: Pick<Facts, 'goals' | 'milestones' | 'today'>) => plannedTreks(goals, mainGoal(goals, new Set(milestones.map((m) => m.goalId)))?.id)
  .filter((g) => trekEnd(g) >= today).sort((a, b) => a.targetDate.localeCompare(b.targetDate));

// The main goal that is over but still open, where the plan ends, and the first goal ahead that waits behind it.
function pastMain({ goals, milestones, today }: Pick<Facts, 'goals' | 'milestones' | 'today'>): { main: DatedGoal; next: DatedGoal } | undefined {
  const main = mainGoal(goals, new Set(milestones.map((m) => m.goalId)));
  if (!main?.targetDate || goalTiming(main, today).state !== 'past') return undefined;
  const next = goals
    .filter((g): g is DatedGoal => g.status === 'active' && g.id !== main.id && !!g.targetDate && g.targetDate > today && isPlanned(g, main.id))
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate))[0];
  return next && { main: { ...main, targetDate: main.targetDate }, next };
}

/** What Vandaag says on an empty day after a main goal that is over but still open. */
export function afterMainText(facts: Pick<Facts, 'goals' | 'milestones' | 'today'>): string {
  const next = pastMain(facts)?.next;
  return inDutch(() => (next ? goalsText.trek.waits(next.name) : goalsText.trek.nothingAhead));
}

// The trek ahead that the phases would count back from, while they still count back from one that is over.
function nextTrek({ settings, goals, milestones, today }: Pick<Facts, 'settings' | 'goals' | 'milestones' | 'today'>): { over: DatedGoal; next: DatedGoal } | undefined {
  const over = phaseTrek(goals, milestones, settings);
  if (!over || trekEnd(over) >= today) return undefined;
  const next = phaseTrek(goals, milestones, { ...trekPhasesConsent, trekPhasesFrom: today });
  return next && next.targetDate > today ? { over, next } : undefined;
}

/** What the consent for a trek changes, for the proposal. Empty when no trek besides the main goal is ahead. */
export function trekPhaseLines(facts: Pick<Facts, 'goals' | 'milestones' | 'today'> & { settings?: Facts['settings'] }): string[] {
  const treks = treksAhead(facts);
  const counts = phaseTrek(facts.goals, facts.milestones, trekPhasesAgreed(facts.settings, facts.today));
  return inDutch(() => [
    ...(counts && counts.targetDate > facts.today ? [goalsText.trek.phases(counts.name)] : []),
    ...treks.map((g) => goalsText.trek.days(g.name)),
  ]);
}

// The weeks after the ladder in which strength comes back to its ordinary length.
const STRENGTH_BACK_DAYS = 28;

/** What the ladder of now changes for a plan on an older one. Empty when nothing would change any more. */
function ladderLines({ settings, goals, logs, today, templates }: Facts): string[] {
  const now = raceLadderOf(settings, goals, logs, today);
  if (!now || now.gentle || !calmStartOpen(settings.calmStart, today, now)) return [];
  const ladder = raceLadderOf({ ...settings, calmLadder: 'gentle' }, goals, logs, today);
  if (!ladder) return [];
  const { hold } = LADDER_STRENGTH.value;
  const tempo = raceLadderTempoFrom(ladder);
  const cap = parseSessionCap(settings.sessionCap) ?? 0;
  // The light start with strength is shorter already.
  const strength = !(cap > 0 && cap <= hold) && weekTrainings({ settings, templates }).some((t) => t.type === 'strength' && t.startStage === undefined) && !ladder.fullStrength && today < addDays(raceLadderEnd(ladder), STRENGTH_BACK_DAYS);
  // Only where the older ladder had one: a race in that very week never did.
  const lateTempo = today < tempo && tempoTooLate(ladder, tempo) && !tempoTooLate(ladder, tempo, 1);
  // The offer is about strength. A late tempo run alone is no reason to change a plan that runs.
  if (now.steady && !strength) return [];
  return inDutch(() => [
    ...(now.steady ? [] : [ladderText.steady]),
    ...(strength ? [ladderText.gentle(hold)] : []),
    ...(lateTempo ? [ladderText.noLateTempo] : []),
  ]);
}

/** Two calm weeks that still run, toward a race or a trek, and nobody who trains regularly by now. */
const startsTooSoon = ({ settings, goals, logs, today }: Facts): boolean =>
  !parseCalmLadder(settings.calmLadder) && calmStartOpen(settings.calmStart, today) && goals.some((g) => isUnderWay(g, today)) && !trainsRegularly(logs, today);

// With "Na je hoofddoel" on keeping fit the plan does not stop there, but it still counts from the goal that is over.
const keepsGoing = ({ settings }: Pick<Facts, 'settings'>) => settings.afterMainGoal === 'maintain';

const offerText = (update: Exclude<PlanUpdate, 'races'>, steady: boolean, kept = false) => {
  if (update === 'pastMain') return kept ? goalsText.trek.offerPastKept : goalsText.trek.offerPast;
  if (update === 'route') return goalsText.trek.route.offer;
  if (update === 'goalDays') return racePrepText.goalDays.offer;
  if (update === 'trek') return goalsText.trek.offer;
  if (update === 'nextTrek') return goalsText.trek.offerNext;
  if (update === 'run') return racePrepText.thirdRun.offer;
  if (update === 'strength') return wholeBodyText.back.offer;
  if (update === 'weekend') return goalsText.trek.weekendOffer;
  if (update === 'start') return ladderText.offerStart;
  return steady ? { ...ladderText.offerGentle, effect: ladderText.offerGentle.effect(LADDER_STRENGTH.value.hold) } : ladderText.offer;
};

function offerNotes(update: PlanUpdate, facts: ProposalFacts): string[] {
  switch (update) {
    case 'pastMain': { const past = pastMain(facts); return past ? [(keepsGoing(facts) ? goalsText.trek.goesOnKept : goalsText.trek.goesOn)(past.main.name, past.next.name)] : []; }
    case 'trek': return trekPhaseLines(facts);
    case 'nextTrek': { const next = nextTrek(facts)?.next; return next ? [goalsText.trek.phases(next.name)] : []; }
    case 'goalDays':
    case 'races': return goalDaysOffer(facts)?.lines ?? [];
    case 'route': return [];
    case 'start': return beginnerStart(facts).lines;
    case 'weekend': return weekendStepLines({ ...facts, withNow: true }, withWeekendStep(facts));
    case 'run': case 'strength': return daysOf(update, facts)?.lines ?? [];
    default: return ladderLines(facts);
  }
}

/** The words of the proposal that Vandaag opens. For the races and the route of a trek the planning run adds what changes, measured on the new plan. */
export const planUpdateProposal = (update: PlanUpdate, facts: ProposalFacts): { title: string; why: string; explanation: string; notes: string[]; sameDays?: string } => inDutch(() => {
  const title = update === 'races' ? racePrepText.buildUp.offer.title(racesAhead(facts).length) : offerText(update, isSteadyLadder(facts.settings.calmLadder)).title;
  return { title, why: `${title}.`, explanation: `${PROPOSAL_LINE} ${ladderText.planUpdate.keeps}`, notes: offerNotes(update, facts), ...(update === 'ladder' || update === 'races' || update === 'weekend' ? { sameDays: ladderText.planUpdate.sameDays } : {}) };
});

const card = (update: Exclude<PlanUpdate, 'races'>, id: string, steady = false, kept = false): Advice => ({
  id, trigger: 'plan_update', ruleId: 'PLAN-UPDATE', ...inDutch(() => offerText(update, steady, kept)), priority: 2, planUpdate: update,
});

/** The offer of the build-up around races by itself, whatever else waits before it. */
export function raceCard(facts: ProposalFacts): Advice[] {
  return inDutch(() => {
    if (raceBuildUpOffer({ ...facts, sessions: facts.planned }).length === 0) return [];
    const { title, ...text } = racePrepText.buildUp.offer;
    return [{ id: RACE_BUILD_UP_ID, trigger: 'plan_update', ruleId: 'PLAN-UPDATE', ...text, title: title(racesAhead(facts).length), priority: 2, planUpdate: 'races' }];
  });
}

/** The offer of the calm days around your races and treks. The build-up brings them along, so while that one is open this one waits. */
function goalDaysCard(facts: ProposalFacts): Advice[] {
  const offer = goalDaysOffer(facts);
  return offer ? [{ ...card('goalDays', GOAL_DAYS_ID), moves: offer.moves }] : [];
}

// Only when it changes a hike ahead. The smaller weekends ride along, so that your route can also ask more than the
// written plan, except after your no to them.
function routeOffer(facts: ProposalFacts & { declined: (id: string) => boolean }): string | undefined {
  const { settings, goals, milestones, program, templates, planned, today, declined } = facts;
  const trek = trekRouteOn(settings) ? undefined : routeTrek(goals, milestones, settings);
  // A no stands, also when the trek it was given to is over or closed.
  if (!trek || !program || goals.some((g) => declined(routeOfferId(g.id)))) return undefined;
  const { trekDay, packKg } = routeOfPlan(goals, milestones, { ...settings, ...trekRouteConsent });
  const next = { ...(withWeekendStep(facts) ?? program), ...(trekDay ? { trekDay } : {}), ...(packKg ? { packTargetKg: packKg } : {}) };
  const sessions = trekDay?.days === 1 ? withoutFirstDays(planned) : planned;
  return trekRouteLines({ program, templates, sessions: planned }, { program: next, templates, sessions }, trek, today).length > 0 ? routeOfferId(trek.goal.id) : undefined;
}

export function planUpdateAdvice(facts: ProposalFacts & { responded: (id: string) => boolean }): Advice[] {
  const { settings, responded } = facts;
  const out: Advice[] = [];
  const past = pastMain(facts);
  if (past && !closingVisibleOnToday(past.main, facts.today, responded(closingAdviceId(past.main.id)))) out.push(card('pastMain', `main-past:${past.main.id}:${past.next.id}`, false, keepsGoing(facts)));
  const trek = trekPhasesOn(settings) ? undefined : treksAhead(facts).at(0);
  if (trek) out.push(card('trek', `trek-phases:${trek.id}`));
  // Closing the trek that is over does the same and says how it went, so that question goes first.
  const after = nextTrek(facts);
  if (after && !closingVisibleOnToday(after.over, facts.today, responded(closingAdviceId(after.over.id)))) out.push(card('nextTrek', `trek-next:${after.over.id}:${after.next.id}`));
  const races = raceCard(facts).filter((a) => !responded(a.id));
  out.push(...(races.length > 0 ? races : goalDaysCard(facts)));
  const start = parseCalmStart(settings.calmStart);
  const steady = isSteadyLadder(settings.calmLadder);
  if (startsTooSoon(facts)) out.push(card('start', `ladder-start:${start}`));
  else if (ladderLines(facts).length > 0) out.push(card('ladder', `${steady ? 'gentle' : 'steady'}-ladder:${start}`, steady));
  const run = thirdRunOf(facts);
  if (run) out.push(card('run', `third-run:${run.about}`));
  const strength = moreStrengthChange(facts);
  if (strength) out.push(card('strength', `more-strength:${strength.about}`));
  const weekend = { ...facts, declined: responded };
  const route = routeOffer(weekend);
  if (route) out.push(card('route', route));
  const id = weekendOffer(weekend);
  if (id && weekendStepLines(facts, withWeekendStep(weekend), raceLadderOf(settings, facts.goals, facts.logs, facts.today)).length > 0) out.push(card('weekend', id));
  return out.filter((a) => !responded(a.id)).slice(0, 1);
}
