// A goal waits for closing when it is active, its last day has passed and it has no closing yet: derived, never a
// flag. The app never closes a goal by itself; closing goes as a proposal with Akkoord. The result is a field on the
// goal, and the log stays as it is (`logId` only points at it). All texts of the row, the sheet and "Eerdere doelen"
// stand in GOAL_CLOSING_TEXT; the components only show them.

import { plural } from '../../text/plural';
import type { GoalClosing, GoalClosingNext, GoalClosingOutcome, GoalDetails, TrainingGoal } from '../../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { GOAL_KINDS, recoveryDaysFor } from '../../data/goalKinds';
import { addDays, daysBetween, formatDateNL, mondayOfWeek, weekdayLongNL } from '../../utils/dates';
import { goalDetailsOf, goalKindOf } from './goalLabels';
import { goalTiming, weeksUntil } from './goalRoute';
import { OUTCOMES, awaitsClosing, eventDays, goalEndDay, isTrekClosing, readGoalClosing } from './goalClosingState';
import { raceLogFor, raceTimeOf, type RaceTime } from './raceDay';
import { recoveryRestAllows } from '../week/dayRules';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { formatRaceTime } from '../running/racePrediction';
import type { Advice } from '../today/adviceEngine';
import { recoveryTotalDays } from './raceWindow';
import { PROPOSAL_LINE } from '../../data/proposalLine';

export { readGoalClosing, isClosable, goalEndDay, awaitsClosing } from './goalClosingState';

/**
 * The goal that waits for closing, the most recent one first. `_ladder` changes nothing here; it keeps the signature
 * equal to that of the other readers of the goal list.
 */
export function openClosing(goals: readonly TrainingGoal[], _ladder: ReadonlySet<string>, today: string): TrainingGoal | undefined {
  return goals
    .filter((g) => awaitsClosing(g, today))
    .sort((a, b) => (goalEndDay(b) ?? '').localeCompare(goalEndDay(a) ?? ''))[0];
}

export interface RecoveryPlan {
  // Rest: days 1 and 2.
  restDays: number;
  // Easy: up to and including the days that belong to the kind.
  noHardDays: number;
  // The whole period.
  totalDays: number;
  from: string;
  noHardUntil: string;
  until: string;
  source: string;
}

export { recoveryTotalDays };

/**
 * The recovery after this goal, or nothing for Niet gestart. A shortened trek counts the days you walked. Stopping
 * during a race gives the full recovery of the kind, because the app does not know how far you came.
 */
export function recoveryPlanFor(goal: TrainingGoal, outcome: GoalClosingOutcome, daysDone?: number): RecoveryPlan | undefined {
  if (outcome === 'not_started') return undefined;
  const end = goalEndDay(goal);
  if (!end) return undefined;
  const kind = goalKindOf(goal);
  const details: GoalDetails = { ...goalDetailsOf(goal) };
  if (outcome === 'cut_short' && isTrekClosing(goal) && typeof daysDone === 'number' && daysDone >= 1) details.days = daysDone;
  else if (details.days === undefined && eventDays(goal) > 1) details.days = eventDays(goal);
  const sourced = kind ? recoveryDaysFor(kind, details) : undefined;
  const kindDays = Math.max(2, sourced?.value ?? 0);
  const totalDays = recoveryTotalDays(kindDays);
  const from = addDays(end, 1);
  return {
    restDays: 2,
    noHardDays: kindDays,
    totalDays,
    from,
    noHardUntil: addDays(from, kindDays - 1),
    until: addDays(from, totalDays - 1),
    source: sourced?.source ?? '',
  };
}

/** Only when it is not over yet: who closes late gets no recovery any more. */
export function recoveryToStore(plan: RecoveryPlan | undefined, today: string): GoalClosing['recovery'] {
  if (!plan || plan.until < today) return undefined;
  return { from: plan.from, noHardUntil: plan.noHardUntil, until: plan.until };
}

export interface ClosingResult {
  log?: SessionLog;
  time?: RaceTime;
  /** The distance of the log, or else that of the goal. */
  km?: number;
}

function goalKm(goal: TrainingGoal): number | undefined {
  const km = goalDetailsOf(goal).distanceKm;
  return km && km > 0 ? km : undefined;
}

/** The suggested result, from the log of race day. A trek has no time. */
export function closingResult(goal: TrainingGoal, logs: readonly SessionLog[], planned: readonly PlannedSession[], templates: readonly SessionTemplate[]): ClosingResult {
  if (!goal.targetDate || isTrekClosing(goal)) return {};
  const log = raceLogFor(logs, planned, goal.targetDate, templates);
  if (!log) return {};
  const km = log.cardioData?.distanceKm ?? log.outdoorData?.distanceKm ?? goalKm(goal);
  const time = raceTimeOf(log, goalKm(goal) ?? km ?? 0);
  return { log, time, km };
}

// Minutes with the seconds as a fraction, like targetMinutes.
const minutesOf = (time: RaceTime): number => time.seconds / 60;

export type ClosingChoices =
  | { kind: 'onward'; goalName: string; weeks: number }
  | { kind: 'choose'; options: readonly ClosingPick[]; preset: ClosingPick; advice: ClosingPick };

/**
 * `direction` is "Fit blijven" in waves from the Monday after the recovery. `stop` ends the plan on the last day of
 * the recovery. A stored closing can still hold the old value 'later', which is never offered again.
 */
export type ClosingPick = 'goal' | 'direction' | 'stop';

/**
 * Only decides what Daarna has selected beforehand: "Fit blijven", the advice, unless you set "Na je hoofddoel" to
 * Stoppen.
 */
export interface ClosingSettings { afterMainGoal?: 'stop' | 'maintain' }

/** With another goal still ahead there is nothing to choose, only one line. */
export function closingChoices(goals: readonly TrainingGoal[], goal: TrainingGoal, today: string, settings?: ClosingSettings): ClosingChoices {
  const ahead = goals
    .filter((g) => g.id !== goal.id && g.status === 'active' && goalTiming(g, today).state === 'ahead')
    .sort((a, b) => (a.targetDate ?? '').localeCompare(b.targetDate ?? ''))[0];
  if (ahead?.targetDate) return { kind: 'onward', goalName: ahead.name || 'je volgende doel', weeks: weeksUntil(today, ahead.targetDate) };
  return { kind: 'choose', options: ['goal', 'direction', 'stop'], preset: settings?.afterMainGoal === 'stop' ? 'stop' : 'direction', advice: 'direction' };
}

/**
 * The Monday on which a direction starts: the first one after the recovery, or the next one without recovery, and
 * never a Monday that has passed.
 */
export function directionStartAfter(recovery: GoalClosing['recovery'], today: string): string {
  const next = (d: string) => mondayOfWeek(addDays(d, 7));
  const start = recovery ? next(recovery.until) : mondayOfWeek(today) === today ? today : next(today);
  return start < today ? next(today) : start;
}

/** The closing as it is stored on the goal after Akkoord. */
export function buildClosing(input: {
  goal: TrainingGoal;
  outcome: GoalClosingOutcome;
  minutes?: number;
  logId?: string;
  daysDone?: number;
  next: GoalClosingNext;
  today: string;
  now: string;
}): GoalClosing {
  const recovery = recoveryToStore(recoveryPlanFor(input.goal, input.outcome, input.daysDone), input.today);
  return {
    outcome: input.outcome,
    ...(input.outcome === 'done' && input.minutes && input.minutes > 0 ? { minutes: input.minutes } : {}),
    ...(input.outcome === 'done' && input.logId ? { logId: input.logId } : {}),
    ...(input.outcome === 'cut_short' && typeof input.daysDone === 'number' ? { daysDone: input.daysDone } : {}),
    closedAt: input.now,
    next: input.next,
    ...(recovery ? { recovery } : {}),
  };
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dayMonth = (iso: string) => formatDateNL(iso).replace(/ \d{4}$/, '');
// "zondag 13 december"
const closingDayText = (iso: string): string => `${weekdayLongNL(iso)} ${dayMonth(iso)}`;
const kmOne = (km: number) => (Math.round(km * 10) / 10).toFixed(1).replace('.', ',');
const exactPace = (seconds: number, km: number) => {
  const s = Math.round(seconds / km);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const GOAL_CLOSING_TEXT = {
  // The row on Vandaag.
  rowEyebrow: 'Voorbij',
  rowFill: 'Vul je uitslag in.',
  // On the row and the card: what happens while the goal waits. It names no trainings, because what is planned depends
  // on the goals that are left and on "Na je hoofddoel".
  waitLine: 'Tot je afsluit blijft je plan zoals het is.',
  // The card on Ascend.
  cardState: 'Voorbij, nog niet afgesloten',
  cardButton: 'Afsluiten',
  recoveryUntil: (until: string) => `Herstel tot en met ${closingDayText(until)}.`,
  // The sheet.
  sheetEyebrow: 'Afsluiten',
  resultLabel: 'Uitslag',
  recoveryLabel: 'Herstel',
  nextLabel: 'Daarna',
  ran: (km: number | undefined, time: string, pace: string | undefined) => (km && pace ? `Je liep ${kmOne(km)} km in ${time}, ${pace}.` : `Je liep ${time}.`),
  targetWas: (target: string) => `Je doeltijd was ${target}.`,
  changeTime: 'Klopt niet? Tijd wijzigen',
  raceOutcomes: { done: 'Gelopen', cut_short: 'Uitgestapt', not_started: 'Niet gestart' } as Record<GoalClosingOutcome, string>,
  trekOutcomes: { done: 'Gelopen', cut_short: 'Ingekort', not_started: 'Niet gegaan' } as Record<GoalClosingOutcome, string>,
  timeField: 'Je tijd',
  timeHint: 'Mag leeg blijven.',
  daysField: 'Dagen gelopen',
  moved: 'Verzet? Wijzig de datum.',
  recoveryLine: (days: number, until: string) => `${days} dagen herstel, tot en met ${closingDayText(until)}.`,
  noRecovery: 'Geen herstel nodig.',
  nextOptions: { goal: 'Nieuw doel', direction: 'Fit blijven', stop: 'Niets plannen' } as Record<ClosingPick, string>,
  adviceWord: 'Advies',
  dayLess: 'Een dag minder',
  dayMore: 'Een dag meer',
  onward: (name: string, weeks: number) => `Daarna verder naar ${name}, over ${weeks} ${weeks === 1 ? 'week' : 'weken'}.`,
  accept: 'Akkoord',
  decline: 'Liever niet',
  // Behind the i.
  infoRecoveryRace: 'Twee dagen rust, daarna rustig en korter. Niets hards tot het herstel voorbij is. De dagen komen uit coachpraktijk per afstand, het zijn geen gemeten waarden.',
  infoRecoveryTrek: 'Twee dagen alleen rustig bewegen, kracht vanaf dag 4. Het herstel is ongeveer de helft van je tochtdagen. Dit is een vuistregel: herstel na een meerdaagse tocht is niet onderzocht.',
  pain: 'Pijn die na een week niet minder wordt is geen spierpijn meer. Laat ernaar kijken.',
  infoNext: 'Fit blijven plant je weken in golven: een paar weken opbouwen, dan een lichtere. Een nieuw doel kan altijd later.',
  // The lines of the proposal: only those that apply, at most four, with "Wat je deed blijft staan." last.
  proposalRest: (days: string) => `${days} staat er niets.`,
  proposalDropped: (n: number) => `${n} ${n === 1 ? 'training vervalt' : 'trainingen vervallen'}.`,
  proposalCalm: (n: number) => `${n} ${n === 1 ? 'training wordt' : 'trainingen worden'} rustig en korter.`,
  proposalDirection: (monday: string) => `Vanaf maandag ${dayMonth(monday)}: Fit blijven, in golven.`,
  proposalStop: 'Na je herstel staat er niets tot je kiest.',
  proposalResult: 'Je uitslag komt bij je doel te staan.',
  proposalKept: 'Wat je deed blijft staan.',
  proposalExplanation: `Je sluit je doel af met je uitslag. ${PROPOSAL_LINE}`,
  proposalWhy: 'Je doel is voorbij.',
  // For the sheet "Eerdere doelen".
  changeResult: 'Uitslag wijzigen',
  takeFromLog: 'Tijd uit je log overnemen',
  declined: 'Je doel blijft open. Afsluiten kan later op Ascend.',
  saved: 'Je uitslag staat bij je doel.',
  // "Uitslag wijzigen": only the result, so no proposal.
  save: 'Bewaren',
  cancel: 'Annuleren',
  infoRecoveryLabel: 'Meer over herstel',
  infoNextLabel: 'Meer over daarna',
} as const;

/** An empty name, or the name of the kind, says nothing; then it is "Je 5 km" or "Je tocht". */
export function closingName(goal: TrainingGoal): string {
  const own = goal.name.trim();
  const kind = goalKindOf(goal);
  if (own && (!kind || own !== GOAL_KINDS[kind].label)) return own;
  const km = goalKm(goal);
  if (kind === 'run_race' && km) return `Je ${String(Math.round(km * 10) / 10).replace('.', ',')} km`;
  return isTrekClosing(goal) ? 'Je tocht' : 'Je doel';
}

function timeText(time: RaceTime): string {
  return time.exact ? formatRaceTime(time.seconds / 60) : `${Math.round(time.seconds / 60)} minuten`;
}

function ago(days: number): string {
  if (days <= 0) return 'Vandaag';
  if (days === 1) return 'Gisteren';
  return `${days} dagen geleden`;
}

// After a marathon, an ultra or a trek of seven days or more the line about pain stands on the sheet itself.
function closingNeedsPainLine(goal: TrainingGoal, outcome: GoalClosingOutcome, daysDone?: number): boolean {
  if (outcome === 'not_started') return false;
  const d = goalDetailsOf(goal);
  if (isTrekClosing(goal)) return (outcome === 'cut_short' && typeof daysDone === 'number' ? daysDone : eventDays(goal)) >= 7;
  return d.variant === 'marathon' || d.variant === 'ultra' || (d.distanceKm ?? 0) > 40;
}

/** The row on Vandaag. */
export function closingRow(goal: TrainingGoal, result: ClosingResult, today: string): { eyebrow: string; title: string; line: string } {
  const end = goalEndDay(goal) ?? today;
  const days = daysBetween(end, today);
  const t = GOAL_CLOSING_TEXT;
  let state: string;
  if (days >= 2) state = `${ago(days)}.`;
  else if (result.time) state = `${ago(days)}, ${timeText(result.time)}.`;
  else state = `${ago(days)}. ${t.rowFill}`;
  return { eyebrow: t.rowEyebrow, title: closingName(goal), line: `${state} ${t.waitLine}` };
}

/** Visible until you close the goal, at most until the recovery period ends, and never again after "Liever niet". */
export function closingVisibleOnToday(goal: TrainingGoal, today: string, declined = false): boolean {
  if (declined || !awaitsClosing(goal, today)) return false;
  // Deliberately 'done': the result is not chosen yet, so the row stays as long as the recovery after a finished goal
  // would last. 'not_started' would make it disappear too early.
  const plan = recoveryPlanFor(goal, 'done');
  return !!plan && today <= plan.until;
}

/** "Liever niet" on Vandaag is stored as an answer between the other advices, so that the row does not come back. */
export function closingAdviceId(goalId: string): string {
  return `goal-closing-${goalId}`;
}
export function closingAdvice(goal: TrainingGoal): Advice {
  return {
    id: closingAdviceId(goal.id),
    trigger: 'plan_update',
    ruleId: 'GOAL-CLOSING',
    title: `${closingName(goal)} afsluiten`,
    effect: GOAL_CLOSING_TEXT.declined,
    why: GOAL_CLOSING_TEXT.proposalWhy,
    priority: 3,
  };
}

/**
 * Silent while the recovery period of a waiting goal runs, and during the recovery after a closed goal, so that one
 * voice speaks. After that NO-GOAL-WAVES speaks again, with its own text for an open goal and never with "Je hebt nu
 * geen doel".
 */
export function closingSilencesWaves(goals: readonly TrainingGoal[], ladder: ReadonlySet<string>, today: string): boolean {
  const open = openClosing(goals, ladder, today);
  if (open && closingVisibleOnToday(open, today)) return true;
  return goals.some((g) => {
    const c = readGoalClosing(g.closing);
    return !!c?.recovery && today >= c.recovery.from && today <= c.recovery.until;
  });
}

/** For NO-GOAL-WAVES after the recovery period. */
export function openGoalName(goals: readonly TrainingGoal[], ladder: ReadonlySet<string>, today: string): string | undefined {
  const open = openClosing(goals, ladder, today);
  return open ? closingName(open) : undefined;
}

export interface ClosingSheetView {
  eyebrow: string;
  title: string;
  line: string;
  trek: boolean;
  /** The result from the log, when there is one. */
  fromLog?: { lines: string[]; minutes: number; logId: string };
  outcomes: { id: GoalClosingOutcome; label: string }[];
  /** Only for a trek of several days: the field Dagen gelopen at Ingekort. */
  tripDays?: number;
  /** Nothing when the recovery is already over; then that part of the sheet is left out. */
  recovery?: { line: string; info: string; pain?: string };
  next: ClosingChoices;
  proposalLines: string[];
}

/** The sheet for the chosen result and the choice of Daarna. */
export function closingView(input: {
  goal: TrainingGoal;
  goals: readonly TrainingGoal[];
  result: ClosingResult;
  outcome: GoalClosingOutcome;
  daysDone?: number;
  next?: ClosingPick;
  today: string;
  /** For the lines of the proposal: what is planned now, and what Daarna selects beforehand. */
  planned?: readonly PlannedSession[];
  templates?: readonly SessionTemplate[];
  settings?: ClosingSettings;
}): ClosingSheetView {
  const { goal, result, outcome, today } = input;
  const t = GOAL_CLOSING_TEXT;
  const trek = isTrekClosing(goal);
  const d = goalDetailsOf(goal);
  const target = d.targetMinutes && d.targetMinutes > 0 ? d.targetMinutes : undefined;
  let fromLog: ClosingSheetView['fromLog'];
  if (result.log && result.time) {
    const pace = result.km && result.km > 0 ? `${result.time.exact ? exactPace(result.time.seconds, result.km) : `ongeveer ${exactPace(result.time.seconds, result.km)}`} per km` : undefined;
    const lines = [t.ran(result.km, timeText(result.time), pace)];
    if (target) lines.push(t.targetWas(formatRaceTime(target)));
    fromLog = { lines, minutes: minutesOf(result.time), logId: result.log.id };
  }
  const labels = trek ? t.trekOutcomes : t.raceOutcomes;
  const plan = recoveryPlanFor(goal, outcome, input.daysDone);
  const stored = recoveryToStore(plan, today);
  let recovery: ClosingSheetView['recovery'];
  if (outcome === 'not_started') recovery = { line: t.noRecovery, info: trek ? t.infoRecoveryTrek : t.infoRecoveryRace };
  else if (plan && stored) {
    recovery = {
      line: t.recoveryLine(plan.totalDays, plan.until),
      info: trek ? t.infoRecoveryTrek : t.infoRecoveryRace,
      ...(closingNeedsPainLine(goal, outcome, input.daysDone) ? { pain: t.pain } : {}),
    };
  }
  const next = closingChoices(input.goals, goal, today, input.settings);
  const pick = next.kind === 'choose' ? input.next ?? next.preset : undefined;
  const proposalLines = closingProposalLines({ stored, pick, today, planned: input.planned ?? [], templates: input.templates ?? [] });
  const days = eventDays(goal);
  // A trek of several days shows its range, from the first day to the last.
  const end = goalEndDay(goal);
  const start = goal.targetDate ?? today;
  const line = trek && end && end > start ? `${capital(closingDayText(start))} tot en met ${closingDayText(end)}` : capital(closingDayText(start));
  return {
    eyebrow: t.sheetEyebrow,
    title: closingName(goal),
    line,
    trek,
    ...(fromLog ? { fromLog } : {}),
    outcomes: OUTCOMES.map((id) => ({ id, label: labels[id] })),
    ...(trek && days > 1 ? { tripDays: days } : {}),
    ...(recovery ? { recovery } : {}),
    next,
    proposalLines,
  };
}

// At most four lines, from what is planned. A line only appears when it says something about a real training.
function closingProposalLines(input: { stored: GoalClosing['recovery']; pick?: ClosingPick; today: string; planned: readonly PlannedSession[]; templates: readonly SessionTemplate[] }): string[] {
  const t = GOAL_CLOSING_TEXT;
  const { stored, pick, today } = input;
  const lines: string[] = [];
  if (stored) {
    const byId = new Map(input.templates.map((x) => [x.id, x]));
    const open = input.planned.filter((s) => s.status === 'planned' && s.scheduledDate >= today && s.scheduledDate <= stored.until && !s.lock && byId.has(s.templateId));
    const restEnd = addDays(stored.from, 1);
    // The same rule as the planner: on days 1 and 2 only what dayRules#recoveryRestAllows lets through stays, and
    // heavy leg strength goes for the whole recovery. So the proposal counts the same as the card after Akkoord.
    const rest = open.filter((s) => s.scheduledDate <= restEnd && !recoveryRestAllows(byId.get(s.templateId)));
    const legs = open.filter((s) => s.scheduledDate > restEnd && byId.get(s.templateId)!.type === 'strength' && isLegHeavyTemplate(byId.get(s.templateId)!));
    const restDays = [...new Set(rest.map((s) => s.scheduledDate))].sort();
    const dropped = rest.length + legs.length;
    if (dropped > 0) lines.push([t.proposalDropped(dropped), ...(restDays.length > 0 ? [t.proposalRest(capital(restDays.map((d) => relativeDay(d, today)).join(' en ')))] : [])].join(' '));
    const calm = open.filter((s) => {
      if (s.scheduledDate <= restEnd || legs.includes(s)) return false;
      const tpl = byId.get(s.templateId)!;
      const short = tpl.durationVariants.short;
      return tpl.type !== 'recovery' && !!short && (s.plannedMinutes ?? tpl.durationVariants.full) > short;
    });
    if (calm.length > 0) lines.push(t.proposalCalm(calm.length));
  }
  if (pick === 'direction') lines.push(t.proposalDirection(directionStartAfter(stored, today)));
  if (pick === 'stop') lines.push(t.proposalStop);
  lines.push(t.proposalResult);
  return [...lines.slice(0, 3), t.proposalKept];
}

// "vandaag", "morgen", "overmorgen", otherwise "dinsdag 8 december".
function relativeDay(date: string, today: string): string {
  const d = daysBetween(today, date);
  return d === 0 ? 'vandaag' : d === 1 ? 'morgen' : d === 2 ? 'overmorgen' : closingDayText(date);
}

/**
 * What the sheet starts with. Closing starts at Gelopen, with the time from the log when there is one; Dagen gelopen
 * starts one day below the plan. "Uitslag wijzigen" starts with what is stored.
 */
export interface ClosingFormStart {
  outcome: GoalClosingOutcome;
  minutes?: number;
  fromLog: boolean;
  daysDone?: number;
}
export function closingFormStart(goal: TrainingGoal, result: ClosingResult, mode: 'close' | 'result'): ClosingFormStart {
  const days = eventDays(goal);
  const shortDays = days > 1 ? days - 1 : undefined;
  const stored = readGoalClosing(goal.closing);
  if (mode === 'result' && stored) return { outcome: stored.outcome, minutes: stored.minutes, fromLog: false, daysDone: stored.daysDone ?? shortDays };
  return { outcome: 'done', minutes: result.time ? minutesOf(result.time) : undefined, fromLog: !!result.time, daysDone: shortDays };
}

/** On to the next goal, or your own choice, or else what was selected beforehand. */
export function closingNextOf(view: Pick<ClosingSheetView, 'next'>, chosen?: ClosingPick): GoalClosingNext {
  return view.next.kind === 'onward' ? 'onward' : chosen ?? view.next.preset;
}

/** "Gelopen, 27:41", "Gelopen", "Ingekort, 4 van 6 dagen", "Niet gestart" */
export function closingResultLine(goal: TrainingGoal): string | undefined {
  const c = readGoalClosing(goal.closing);
  if (!c) return undefined;
  const trek = isTrekClosing(goal);
  const label = (trek ? GOAL_CLOSING_TEXT.trekOutcomes : GOAL_CLOSING_TEXT.raceOutcomes)[c.outcome];
  // The same form as the sheet: a time in whole minutes (from SessionLog.durationMinutes) is "49 minuten", never
  // 49:00.
  if (c.outcome === 'done' && c.minutes && !trek) return `${label}, ${Number.isInteger(c.minutes) ? `${c.minutes} minuten` : formatRaceTime(c.minutes)}`;
  if (c.outcome === 'cut_short' && trek && typeof c.daysDone === 'number') return `${label}, ${c.daysDone} van ${eventDays(goal)} ${plural(eventDays(goal), 'dag', 'dagen')}`;
  return label;
}

/** "Herstel tot en met zondag 13 december.", for as long as the recovery runs. */
export function closingRecoveryLine(goal: TrainingGoal, today: string): string | undefined {
  const c = readGoalClosing(goal.closing);
  if (!c?.recovery || today > c.recovery.until) return undefined;
  return GOAL_CLOSING_TEXT.recoveryUntil(c.recovery.until);
}

/** For a goal that was closed without a time while the log came in later: the time of that log, to take over. */
export function closingLogOffer(goal: TrainingGoal, logs: readonly SessionLog[], planned: readonly PlannedSession[], templates: readonly SessionTemplate[]): { minutes: number; logId: string } | undefined {
  const c = readGoalClosing(goal.closing);
  if (!c || c.outcome !== 'done' || c.minutes) return undefined;
  const r = closingResult(goal, logs, planned, templates);
  return r.log && r.time ? { minutes: minutesOf(r.time), logId: r.log.id } : undefined;
}

/** Changes only the result. The recovery and the choice of Daarna stay, so the planning does not change. */
export function withResult(closing: GoalClosing, result: { outcome: GoalClosingOutcome; minutes?: number; logId?: string; daysDone?: number }): GoalClosing {
  const { minutes: _m, logId: _l, daysDone: _d, ...rest } = closing;
  return {
    ...rest,
    outcome: result.outcome,
    ...(result.outcome === 'done' && result.minutes && result.minutes > 0 ? { minutes: result.minutes } : {}),
    ...(result.outcome === 'done' && result.logId ? { logId: result.logId } : {}),
    ...(result.outcome === 'cut_short' && typeof result.daysDone === 'number' ? { daysDone: result.daysDone } : {}),
  };
}
