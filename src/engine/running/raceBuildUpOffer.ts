// What the rules of raceBuildUp.ts change in a plan, in plain lines: for the offer on Vandaag to a plan from before them
// and for the proposal of a goal. Only what really differs between the two plans. Pure.

import type { GoalMilestone, TrainingGoal } from '../../models/goals';
import type { Program } from '../../models/program';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import { racePrepText } from '../../text/racePrep';
import { addDays, daysBetween, formatWeekdayDayMonthNL, mondayOfWeek } from '../../utils/dates';
import { raceDurationScope } from '../history/durationScope';
import { goalKindOf, goalRecoveryDays } from '../goals/goalLabels';
import { mainGoal } from '../goals/mainGoal';
import { hasRole } from '../planning/templateRoles';
import { planEndDay } from '../planning/programLayout';
import { isHardRun as isHardRunTemplate, isLegHeavyTemplate } from '../planning/scheduler';
import { plannedMinutesOf, withDurationScope, withFixedMinutesOf, type DurationScope } from '../planning/substitutions';
import { currentRaceLadder, raceLadderTempoFrom } from '../today/calmStart';
import { raceBuildUpConsent, raceBuildUpOn, raceRecoveryDays } from './raceBuildUp';
import { raceBlocks, TEST_TEMPLATE_ID, testWeeksOf } from './raceBlock';
import { programRunBuild } from './runGrowth';
import { easeLegsBeforeTop } from './topTaperLegs';
import { free } from './ladderRaceDays';

/** One side of a comparison: the plan as it stands, or as it becomes. */
export interface RacePlan {
  settings: Parameters<typeof raceBlocks>[4] & Parameters<typeof planEndDay>[4] & { afterMainGoal?: 'stop' | 'maintain'; longRunGrowth?: unknown; raceBuildUp?: unknown; sessionDurationEstimates?: Record<string, number> };
  goals: readonly TrainingGoal[];
  milestones: readonly GoalMilestone[];
  today: string;
  program?: Program | null;
  templates: readonly SessionTemplate[];
  sessions?: readonly PlannedSession[];
  logs?: readonly SessionLog[];
  /** A race whose quiet week after it the proposal already names, by goal. */
  quietToldFor?: string;
  /** The other duration registers of this side. Absent: those of now. */
  scope?: DurationScope;
}

const LONG_RUN = 'tpl_long_run';
// Below this a training is as good as the same.
const SMALLEST_STEP = 5;
// Three weeks before race week.
const TAPER_DAYS = 21;
// More than this without a row is no planned week.
const GAP_DAYS = 14;
// The long runs of the weeks in which the steps after a race count.
const RETURN_RUNS = 6;

const mainIdOf = ({ goals, milestones }: RacePlan) => mainGoal(goals, new Set(milestones.map((m) => m.goalId)))?.id;
function blocksOf(plan: RacePlan, consent = raceBuildUpOn(plan.settings)) {
  const { goals, milestones, today, settings } = plan;
  const anchor = planEndDay([...goals], [...milestones], today, settings.afterMainGoal, settings);
  return raceBlocks([...goals], mainIdOf(plan), anchor, today, { ...settings, raceBuildUp: consent ? 'agreed' : undefined }).filter((b) => !b.until && !b.dayOnly);
}
const recoveryEnd = (race: string, days: number) => addDays(mondayOfWeek(addDays(race, days)), 6);

/** The running races these rules are about. */
export const racesAhead = ({ goals, today }: Pick<RacePlan, 'goals' | 'today'>): (TrainingGoal & { targetDate: string })[] => goals
  .filter((g): g is TrainingGoal & { targetDate: string } => g.status === 'active' && !!g.targetDate && g.targetDate >= today && goalKindOf(g) === 'run_race')
  .sort((a, b) => a.targetDate.localeCompare(b.targetDate));

/** Whether one of these goals is a running race that is new, or that changes in what the build-up reads. */
export function raceChanges(changed: readonly TrainingGoal[], stored: readonly TrainingGoal[], today: string): boolean {
  const key = (g: TrainingGoal | undefined) => JSON.stringify([g?.targetDate, g?.status, g?.kind, g?.priority, g?.details, g?.requirements]);
  return racesAhead({ goals: changed, today }).some((g) => key(g) !== key(stored.find((s) => s.id === g.id)));
}

// The minutes of one side as Week shows them: with its own registers and its own fixed lengths, also those that are not
// stored yet, because the taper of the long run builds on them.
const onSide = <T,>({ sessions = [], scope }: Pick<RacePlan, 'sessions' | 'scope'>, fn: () => T): T => withFixedMinutesOf(sessions, () => withDurationScope(scope, fn));

interface Row { id: string; date: string; template: SessionTemplate; minutes: number; own: boolean }

function rowsOf({ sessions = [], templates, program, today, scope }: RacePlan): Row[] {
  const byId = new Map(templates.map((t) => [t.id, t]));
  return onSide({ sessions, scope }, () => sessions.flatMap((s) => {
    const template = byId.get(s.templateId);
    if (!template || template.type === 'recovery' || s.status !== 'planned' || s.scheduledDate < today) return [];
    return [{ id: s.id, date: s.scheduledDate, template, minutes: plannedMinutesOf(s, template, program), own: s.plannedMinutes !== undefined }];
  })).sort((a, b) => a.date.localeCompare(b.date));
}

// The last day of the planned weeks. A race stands in the plan months ahead, with the quiet days around it, so the first
// gap ends it.
function lastDay({ sessions = [], today }: RacePlan): string {
  const days = sessions.map((s) => s.scheduledDate).filter((d) => d >= today).sort();
  const gap = days.findIndex((d, i) => daysBetween(i > 0 ? days[i - 1] : today, d) > GAP_DAYS);
  return (gap < 0 ? days.at(-1) : days[gap - 1]) ?? '';
}

// Running races behind you whose recovery is longer in the new plan and still runs.
const longerBehind = (was: RacePlan, now: RacePlan) => now.goals.flatMap((g) => {
  if (!g.targetDate || g.targetDate >= now.today || goalKindOf(g) !== 'run_race') return [];
  const [old, days] = [was, now].map((p) => raceRecoveryDays(g, raceBuildUpOn(p.settings)));
  return days > old && recoveryEnd(g.targetDate, days) >= now.today ? [{ name: g.name, date: g.targetDate, days, old }] : [];
});

/** What the new plan changes in the old one around races, for a proposal. */
export function raceBuildUpLines(oldPlan: RacePlan, newPlan: RacePlan): string[] {
  const { measured, weeks, later } = compare(oldPlan, newPlan);
  return [...measured, ...weeks, ...later];
}

// `measured`: on the trainings of both plans, and past the planned weeks on the length of the long run and the weeks of the
// tests. `weeks`: only the week after a race. `later`: what the rules bring past the planned weeks, which nothing measures yet.
function compare(oldPlan: RacePlan, newPlan: RacePlan): { measured: string[]; weeks: string[]; later: string[] } {
  const [oldScope, newScope] = [oldPlan, newPlan].map((p) => raceDurationScope(p.settings, p.logs ?? [], p.templates, p.today, p.goals));
  const [was, now] = [{ ...oldPlan, scope: { ...oldPlan.scope, ...oldScope } }, { ...newPlan, scope: { ...newPlan.scope, ...newScope } }];
  const races = racesAhead(now);
  const long = now.templates.find((t) => t.id === LONG_RUN);
  if (races.length === 0 || !long || !was.program || !now.program) return { measured: [], weeks: [], later: [] };
  const { today } = now;
  const text = racePrepText.buildUp;
  const [lines, weeks, later]: string[][] = [[], [], []];
  const [before, after] = [rowsOf(was), rowsOf(now)];
  const known = [lastDay(was), lastDay(now)].reduce((a, b) => (a > b ? a : b));
  const [oldBlocks, blocks] = [blocksOf(was), blocksOf(now)];
  // On the ladder of a beginner most weeks hold another training, so past the rows nothing is said about them.
  const ladder = currentRaceLadder();
  const laddered = (day: string) => !!ladder && day < raceLadderTempoFrom(ladder);
  const guessed = (day: string) => day > known && day >= today && !laddered(day);

  const kept = testWeeksOf(blocks);
  const testIn = (rows: Row[], week: string) => rows.some((r) => r.template.id === TEST_TEMPLATE_ID && mondayOfWeek(r.date) === week);
  // The weeks where only another race is the reason.
  const paused = [...testWeeksOf(blocksOf(now, false))].filter((w) => !kept.has(w));
  if (paused.some((w) => (guessed(w) ? testWeeksOf(oldBlocks).has(w) : testIn(before, w) && !testIn(after, w)))) lines.push(text.apart);

  // Every long run ahead, week by week: how long it is, and how long it becomes.
  const isLong = (r: Row) => r.template.id === LONG_RUN;
  const usual = after.filter(isLong).at(-1)?.date;
  const longRuns = after.filter(isLong).flatMap((r) => {
    const old = before.find((o) => isLong(o) && mondayOfWeek(o.date) === mondayOfWeek(r.date));
    return old ? [{ date: r.date, old: old.minutes, next: r.minutes }] : [];
  });
  const minutesOn = (plan: RacePlan, scheduledDate: string, scope = plan.scope) => onSide({ sessions: plan.sessions, scope }, () => plannedMinutesOf({ scheduledDate }, long, plan.program));
  const end = races[races.length - 1].targetDate;
  for (let day = addDays(mondayOfWeek(known > today ? known : today), 7 + (usual ? daysBetween(mondayOfWeek(usual), usual) : 6)); day < end; day = addDays(day, 7)) {
    if (guessed(day)) longRuns.push({ date: day, old: minutesOn(was, day), next: minutesOn(now, day) });
  }
  const shorter = longRuns.filter((d) => d.old - d.next >= SMALLEST_STEP);

  // The weeks after a race you ran: the steps back instead of the 110% limit.
  const last = [...newScope.raceReturns].sort((a, b) => b.date.localeCompare(a.date))[0];
  const ran = oldScope.raceReturns.length === 0 && now.goals.find((g) => g.targetDate === last?.date);
  const backAgain = !!ran && longRuns.slice(0, RETURN_RUNS).some((d) => d.old !== d.next && Math.abs(minutesOn(now, d.date, { ...now.scope, raceReturns: [] }) - minutesOn(now, d.date)) >= SMALLEST_STEP);
  if (ran && backAgain) lines.push(text.back(ran.name));

  const lead = races.find((g) => g.targetDate === now.program?.runBuild?.raceDate);
  const oldLead = was.program.runBuild?.raceDate;
  // By its goal and not by its date, because the shorter race may be what moves. A race that moves alone is no second one.
  const shorterFirst = !!lead && !!oldLead && was.goals.some((o) => o.id !== lead.id && o.targetDate === oldLead && races.some((g) => g.id === o.id && g.targetDate < lead.targetDate));
  const longer = longRuns.filter((d) => d.next - d.old >= SMALLEST_STEP);
  // Growing on toward the race is only true when the longest run before it does not get shorter.
  const toLead = lead ? longRuns.filter((d) => d.date < lead.targetDate) : [];
  const growsOn = longer.some((d) => toLead.includes(d)) && Math.max(...toLead.map((d) => d.next)) >= Math.max(...toLead.map((d) => d.old));
  if (lead && shorterFirst && growsOn) lines.push(text.grows(lead.name));
  // The steps back only explain the first weeks after the race.
  else if (longer.some((d) => !backAgain || longRuns.indexOf(d) >= RETURN_RUNS)) lines.push(text.longer);

  const changesAfter = (race: string, oldDays: number, days: number) => {
    const inside = (rows: Row[]) => rows.filter((r) => r.date > addDays(race, oldDays) && r.date <= recoveryEnd(race, days)).map((r) => `${r.date} ${r.template.id} ${r.minutes}`).join();
    return inside(before) !== inside(after);
  };
  for (const r of longerBehind(was, now)) if (changesAfter(r.date, r.old, r.days)) lines.push(text.recovery(r.name, r.days, r.old));
  const legsLeft = after.some((r) => r.template.type === 'strength' && isLegHeavyTemplate(r.template));
  const taperFrom = (day: string) => (day < today ? undefined : formatWeekdayDayMonthNL(day));
  for (const g of races) {
    const b = blocks.find((x) => x.goalId === g.id);
    const old = oldBlocks.find((x) => x.goalId === g.id);
    const raceWeek = mondayOfWeek(g.targetDate);
    const { easeFrom, taperStart } = b ?? {};
    const eased = easeFrom && taperStart && easeFrom < (old?.taperStart ?? raceWeek) ? easeFrom : undefined;
    const inEase = (day: string) => !!eased && day >= eased && day < g.targetDate;
    const run = shorter.some((d) => inEase(d.date));
    const legs = before.some((r) => {
      const next = inEase(r.date) && r.template.type === 'strength' && isLegHeavyTemplate(r.template) ? after.find((a) => a.id === r.id) : undefined;
      return !!next && mondayOfWeek(next.date) === mondayOfWeek(r.date) && next.template.id === r.template.id && r.minutes - next.minutes >= SMALLEST_STEP;
    });
    if (eased && eased > known) {
      // Short leg training only with leg training in the plan, and where the easy part is long enough to hold one.
      if (guessed(eased) && old?.easeFrom !== eased) (run ? lines : later).push(text.ease(g.name, taperFrom(eased), legsLeft && daysBetween(eased, taperStart ?? raceWeek) >= 7 ? 'both' : 'run'));
    } else if (eased && (run || legs)) lines.push(text.ease(g.name, taperFrom(eased), run && legs ? 'both' : run ? 'run' : 'legs'));
    if (!run) {
      const taper = longRuns.filter((d) => d.date < raceWeek && d.date >= addDays(raceWeek, -TAPER_DAYS));
      const final = taper.at(-1);
      if (final && shorter.includes(final)) lines.push(text.last(g.name, final.next, final.old));
      // Right after another race it is short for that race, and not for this one.
      else if (taper.some((d) => shorter.includes(d) && !races.some((o) => o.targetDate < d.date && d.date <= addDays(o.targetDate, TAPER_DAYS + goalRecoveryDays(o))))) lines.push(text.shorter(g.name));
    }
    const [days, oldDays] = [b?.recoveryDays ?? 0, old?.recoveryDays ?? 0];
    if (!old || days === 0) continue;
    if (addDays(g.targetDate, oldDays) > known) {
      if (days > oldDays && !laddered(g.targetDate)) later.push(text.recovery(g.name, days, oldDays));
    } else if (changesAfter(g.targetDate, oldDays, days)) {
      if (days > oldDays) lines.push(text.recovery(g.name, days, oldDays));
      else if (g.id !== now.quietToldFor) weeks.push(text.week(g.name));
    }
  }

  if (after.some((r) => r.template.type === 'strength' && !r.own && before.some((o) => o.id === r.id && Math.abs(o.minutes - r.minutes) >= SMALLEST_STEP) && oldScope.learnedDurations[r.template.id] !== newScope.learnedDurations[r.template.id])) lines.push(text.strength);
  return { measured: lines, weeks, later };
}

/** The plan as the consent would make it, near enough to know whether there is something to offer. The proposal itself
 * is measured on the plan that the planning really makes. */
function withConsent(plan: RacePlan): RacePlan {
  const { goals, templates, today, sessions = [] } = plan;
  const settings = { ...plan.settings, ...raceBuildUpConsent };
  const next: RacePlan = {
    ...plan, settings,
    program: plan.program && { ...plan.program, runBuild: programRunBuild([...goals], mainIdOf(plan), today, settings.longRunGrowth, true) },
  };
  const [oldBlocks, blocks] = [blocksOf(plan), blocksOf(next)];
  const kept = testWeeksOf(blocks);
  const byId = new Map(templates.map((t) => [t.id, t]));
  const eased = new Map<string, PlannedSession>();
  easeLegsBeforeTop(sessions.filter((s) => s.status === 'planned' && s.scheduledDate >= today), blocks, eased, [], byId);
  const behind = longerBehind(plan, next).map((r) => ({ from: addDays(r.date, r.old), rested: addDays(r.date, r.days), until: recoveryEnd(r.date, r.days) }));
  const longer = [...behind, ...blocks.flatMap((b) => {
    const old = oldBlocks.find((o) => o.goalId === b.goalId)?.recoveryDays ?? 0;
    return (b.recoveryDays ?? 0) > old ? [{ from: addDays(b.raceDate, old), rested: addDays(b.raceDate, b.recoveryDays ?? 0), until: recoveryEnd(b.raceDate, b.recoveryDays ?? 0) }] : [];
  })];
  return {
    ...next,
    sessions: sessions.flatMap((s) => {
      const t = byId.get(s.templateId);
      if (!t || !free(s) || hasRole(t, 'race')) return [s];
      if (t.id === TEST_TEMPLATE_ID && !kept.has(mondayOfWeek(s.scheduledDate))) return [];
      if (!longer.some((w) => s.scheduledDate > w.from && s.scheduledDate <= w.until)) return [eased.get(s.id) ?? s];
      if (t.type !== 'strength' && (isHardRunTemplate(t) || isLegHeavyTemplate(t)) && t.id !== LONG_RUN) return [];
      // The rest of the last week only stays free of hard runs.
      const short = longer.some((w) => s.scheduledDate > w.from && s.scheduledDate <= w.rested) ? t.durationVariants.short : undefined;
      return [short && (t.id === LONG_RUN || isLegHeavyTemplate(t)) && short < plannedMinutesOf(s, t, plan.program) ? { ...s, plannedMinutes: short } : eased.get(s.id) ?? s];
    }),
  };
}

/** What the consent would change in a plan from before it. Empty when there is nothing to offer. */
export function raceBuildUpOffer(plan: RacePlan): string[] {
  if (raceBuildUpOn(plan.settings)) return [];
  const program = plan.program && { ...plan.program, runBuild: programRunBuild([...plan.goals], mainIdOf(plan), plan.today, plan.settings.longRunGrowth, false) };
  // The week after a race gets shorter anyway once you log the race, and what nothing measures yet can wait, so those alone
  // are no reason to ask.
  const { measured, weeks, later } = compare({ ...plan, program }, withConsent({ ...plan, program }));
  return measured.length > 0 ? [...measured, ...weeks, ...later] : [];
}

/** One week of the long run toward your races: its minutes now and after Akkoord. No minutes is a week without one. */
export interface LongRunWeek { week: string; was?: number; now?: number; race?: true }
type RunSide = Pick<RacePlan, 'sessions' | 'templates' | 'program' | 'scope'>;

/** The long run week by week until the week after your last race, as far as the weeks are planned. Empty when no week
 * really changes, because then there is nothing to see. */
export function longRunWeeks(before: RunSide, after: RunSide, goals: readonly TrainingGoal[], today: string): LongRunWeek[] {
  const races = racesAhead({ goals, today });
  const last = races.at(-1)?.targetDate;
  if (!last) return [];
  const minutesOf = (side: RunSide) => {
    const long = side.templates.find((t) => t.id === LONG_RUN);
    const weeks = new Map<string, number>();
    if (long) onSide(side, () => {
      for (const s of side.sessions ?? []) {
        if (s.templateId !== LONG_RUN || s.status === 'skipped' || s.scheduledDate < today) continue;
        const week = mondayOfWeek(s.scheduledDate);
        weeks.set(week, Math.max(weeks.get(week) ?? 0, plannedMinutesOf(s, long, side.program)));
      }
    });
    return weeks;
  };
  const [was, now] = [minutesOf(before), minutesOf(after)];
  const known = [before, after].map((side) => lastDay({ sessions: side.sessions, today } as RacePlan)).reduce((a, b) => (a > b ? a : b));
  const end = [mondayOfWeek(addDays(last, 7)), known].reduce((a, b) => (a < b ? a : b));
  const raceWeeks = new Set(races.map((r) => mondayOfWeek(r.targetDate)));
  const weeks: LongRunWeek[] = [];
  for (let week = mondayOfWeek(today); week <= end; week = addDays(week, 7)) {
    weeks.push({ week, was: was.get(week), now: now.get(week), ...(raceWeeks.has(week) ? { race: true as const } : {}) });
  }
  // Weeks before the first long run, such as those of a beginner on the ladder, have nothing to show.
  const first = weeks.findIndex((w) => w.race || w.was !== undefined || w.now !== undefined);
  return weeks.some(longRunChanges) ? weeks.slice(first) : [];
}

export const longRunChanges = (w: LongRunWeek): boolean => Math.abs((w.now ?? 0) - (w.was ?? 0)) >= SMALLEST_STEP;
