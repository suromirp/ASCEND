// A rest day from your own behaviour. When you often train on your rest day while Monday or Friday is almost always
// free and protects a heavy weekend, that becomes advice. It opens the normal rest day proposal, and only when that
// proposal is clean. The thresholds are an assumption of our own and not sport science. This is about the fixed rest
// day; `restDayThisWeek` picks a day for a single week.

import type { PlanChangeProposal } from '../../models/planChange';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { addDays, isoWeekday, mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import { makeId } from '../../utils/id';
import type { Advice } from '../today/adviceShared';
import { dayRules } from './dayRules';
import { logDay } from '../history/logDay';
import { raceDatesOf } from '../goals/raceWindow';
import type { Finding } from './weekValidator';
import { PATTERN_WEEKS } from './weekdayPattern';

// How many weeks back, how many must count at least, how often you must have trained on the rest day, and which share
// of the weeks the candidate must have been free.
const RHYTHM_WEEKS = PATTERN_WEEKS;
export const RHYTHM_MIN_WEEKS = 6;
const RHYTHM_MIN_TRAINED_NOW = 3;
const RHYTHM_FREE_SHARE = 0.75;

export interface RhythmInput {
  today: string;
  // 1 (Monday) to 5 (Friday).
  restDay: number;
  logs: readonly Pick<SessionLog, 'completedDate' | 'plannedSessionId' | 'source' | 'type'>[];
  planned: readonly Pick<PlannedSession, 'id' | 'scheduledDate'>[];
  // A week with a day of a holiday, trek or illness, of a period without a gym or of the taper of a race does not
  // count.
  excludedDays?: ReadonlySet<string>;
  // The weekend block is on, or a heavy Saturday or Sunday is coming.
  weekendHeavy: boolean;
  // During a calmer return your rhythm says nothing.
  quiet?: boolean;
}

export interface Rhythm {
  // `restDay` is the candidate and `from` the rest day of now, both 1 to 5.
  restDay: number;
  from: number;
  weeks: number;
  trainedNow: number;
  freeCandidate: number;
  line: string;
}

const dayName = (wd: number) => weekdayLongNL(addDays('2026-01-05', wd - 1));
const upper = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;

// The weekdays you trained on, per week, before the week of today. A week counts only when it has no excluded day and
// you trained in it, because a week without training says nothing about a weekday.
function trainedWeeks(input: RhythmInput): Set<number>[] {
  const plannedById = new Map(input.planned.map((s) => [s.id, s]));
  const first = addDays(mondayOfWeek(input.today), -RHYTHM_WEEKS * 7);
  const weeks: Set<number>[] = [];
  for (let w = 0; w < RHYTHM_WEEKS; w++) {
    const monday = addDays(first, w * 7);
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    if (input.excludedDays && days.some((d) => input.excludedDays!.has(d))) continue;
    const trained = new Set<number>();
    for (const l of input.logs) {
      if (l.type === 'recovery') continue;
      const day = logDay(l, plannedById);
      if (day >= monday && day <= days[6]) trained.add(isoWeekday(day));
    }
    if (trained.size > 0) weeks.push(trained);
  }
  return weeks;
}

export function restDayRhythm(input: RhythmInput): Rhythm | undefined {
  if (input.quiet || !input.weekendHeavy || input.restDay < 1 || input.restDay > 5) return undefined;
  const weeks = trainedWeeks(input);
  const n = weeks.length;
  if (n < RHYTHM_MIN_WEEKS) return undefined;
  const trained = (wd: number) => weeks.filter((w) => w.has(wd)).length;
  const trainedNow = trained(input.restDay);
  if (trainedNow < RHYTHM_MIN_TRAINED_NOW) return undefined;
  const needFree = Math.ceil(n * RHYTHM_FREE_SHARE);
  // The day after the weekend goes before the day before it.
  const candidate = [1, 5].find((wd) => wd !== input.restDay && n - trained(wd) >= needFree);
  if (!candidate) return undefined;
  const free = n - trained(candidate);
  return {
    restDay: candidate,
    from: input.restDay,
    weeks: n,
    trainedNow,
    freeCandidate: free,
    line: `Je traint op ${dayName(input.restDay)} in ${trainedNow} van de ${n} weken. ${upper(dayName(candidate))} was vrij in ${free} van de ${n}.`,
  };
}

/** What this advice needs from the rest day proposal. */
export interface RhythmPlan {
  proposal: PlanChangeProposal;
  // What the week check still finds after the planning run.
  remaining: readonly Finding[];
}

export interface RhythmOfferInput extends RhythmInput {
  sessions: readonly PlannedSession[];
  // A rest row moves along and does not count as a training on the new rest day.
  isRestTemplate: (templateId: string) => boolean;
  plan: (restDay: number) => RhythmPlan;
}

export interface RhythmOffer extends Rhythm {
  plan: RhythmPlan;
}

// Only a new finding counts: a rule that occurs more often after the change than now.
function newFindings(after: readonly Finding[], before: readonly Finding[]): boolean {
  const count = (list: readonly Finding[], rule: string) => list.filter((f) => f.rule === rule).length;
  return after.some((f) => count(after, f.rule) > count(before, f.rule));
}

/**
 * The advice with its proposal, or nothing. There is no advice when a training on the new rest day fits nowhere:
 * the proposal drops one, or one still stands on that weekday in the next two weeks. There is none either when the
 * week check finds something new.
 */
export function restDayRhythmOffer(input: RhythmOfferInput): RhythmOffer | undefined {
  const rhythm = restDayRhythm(input);
  if (!rhythm) return undefined;
  const plan = input.plan(rhythm.restDay);
  const changes = plan.proposal.changes.filter((c) => c.action !== 'keep');
  if (changes.length === 0 || changes.some((c) => c.action === 'remove')) return undefined;
  // Where each open training stands after the proposal.
  const dateOf = new Map<string, { date: string; templateId: string }>();
  const horizonEnd = addDays(input.today, 14);
  for (const s of input.sessions) if (s.status !== 'skipped' && s.scheduledDate >= input.today) dateOf.set(s.id, { date: s.scheduledDate, templateId: s.templateId });
  let drafts = 0;
  for (const c of changes) {
    if (c.plannedSessionId && c.toDate) {
      const was = dateOf.get(c.plannedSessionId);
      dateOf.set(c.plannedSessionId, { date: c.toDate, templateId: was?.templateId ?? c.newSessionDraft?.templateId ?? '' });
    } else if (c.newSessionDraft && c.toDate) dateOf.set(`draft-${drafts++}`, { date: c.toDate, templateId: c.newSessionDraft.templateId });
  }
  for (const { date, templateId } of dateOf.values()) {
    if (date < horizonEnd && isoWeekday(date) === rhythm.restDay && !input.isRestTemplate(templateId)) return undefined;
  }
  const base = input.plan(input.restDay);
  if (newFindings(plan.remaining, base.remaining)) return undefined;
  return { ...rhythm, plan };
}

/**
 * One id per candidate day and per block of eight weeks, so Liever niet holds for about eight weeks without storing
 * anything besides the answer.
 */
export function rhythmAdviceId(restDay: number, today: string): string {
  const days = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  return `rustdag-ritme:${restDay}:${Math.floor(days / (RHYTHM_WEEKS * 7))}`;
}

export const REST_RHYTHM_RULE = 'REST-RHYTHM';
const REST_RHYTHM_TITLE = 'Een rustdag die bij je past?';

export interface RhythmAdviceInput {
  // The setting to propose a rest day from your rhythm. Absent means on.
  on?: boolean;
  today: string;
  restDay: number;
  logs: readonly SessionLog[];
  sessions: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  leave?: LeavePeriod[];
  illnessEpisodes?: IllnessEpisode[];
  weekendBlock: boolean;
  // A calmer return runs today.
  quiet?: boolean;
  // Whether the advice with this id was answered.
  responded: (id: string) => boolean;
  plan: (restDay: number) => RhythmPlan;
}

// Weeks with a holiday, a trek, an illness or a taper do not count.
function excludedDaysOf(input: RhythmAdviceInput, templateById: Map<string, SessionTemplate>): Set<string> {
  const rules = dayRules({ today: input.today, leave: input.leave, illness: input.illnessEpisodes, races: raceDatesOf([...input.sessions], templateById) });
  const days = new Set<string>();
  for (let d = addDays(input.today, -(RHYTHM_WEEKS + 1) * 7); d < input.today; d = addDays(d, 1)) {
    if (rules.leaveDay(d) || rules.ill(d) || rules.taperDone(d)) days.add(d);
  }
  return days;
}

/** The rest day changes only with Akkoord, also with Alles automatisch. */
export function restDayRhythmAdvice(input: RhythmAdviceInput): Advice[] {
  if (input.on === false) return [];
  const templateById = new Map(input.templates.map((t) => [t.id, t]));
  const offer = restDayRhythmOffer({
    today: input.today,
    restDay: input.restDay,
    logs: input.logs,
    planned: input.sessions,
    excludedDays: excludedDaysOf(input, templateById),
    weekendHeavy: input.weekendBlock,
    quiet: input.quiet,
    sessions: input.sessions,
    isRestTemplate: (id) => templateById.get(id)?.type === 'recovery',
    plan: input.plan,
  });
  if (!offer) return [];
  const id = rhythmAdviceId(offer.restDay, input.today);
  if (input.responded(id)) return [];
  const to = dayName(offer.restDay);
  const from = dayName(offer.from);
  const proposal: PlanChangeProposal = { ...offer.plan.proposal, id: makeId('planchange'), issue: REST_RHYTHM_TITLE };
  return [{
    id,
    trigger: 'plan_update',
    ruleId: REST_RHYTHM_RULE,
    title: REST_RHYTHM_TITLE,
    lead: offer.line,
    brief: offer.line,
    effect: `${proposal.consequences} Met Liever niet blijft je rustdag ${from} en komt dit de komende acht weken niet terug.`,
    why: `ASCEND keek acht weken terug naar de dagen waarop je trainde. Op ${from} trainde je vaak, op ${to} bijna nooit, en ${to} beschermt je zware weekend. Je rustdag verandert nooit ongemerkt: je ziet eerst wat er verschuift, en wat je zelf vastzette blijft staan. Met Ongedaan maken staat alles weer zoals het was. Uit te zetten bij Instellingen, Laat zien en vraagt, Rustdag voorstellen uit je ritme.`,
    priority: 1,
    proposal,
    restDayRhythm: { restDay: offer.restDay },
  }];
}
