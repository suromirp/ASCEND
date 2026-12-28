// The runs of a race preparation better over the week: no run on the day after the long run, and the last run close to
// the race. It only moves rows of the plan with your Akkoord on the preparation (raceLeadInOffer.ts); which run is then
// the hard one follows from the new days (racePrep.ts). Decision 2026-12-27-runs-over-the-week-before-a-race.md. Pure.

import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { DailyTimeBudget, GoalEngineConfig, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import type { AdviceRule } from '../../data/scheduleRules';
import { racePrepText } from '../../text/racePrep';
import { inDutch } from '../../text/language';
import { addDays, daysBetween, formatWeekdayDayMonthNL, isoWeekday, mondayOfWeek } from '../../utils/dates';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import { idHasRole } from '../planning/templateRoles';
import { effectiveTimeBudget } from '../week/timeBudget';
import { dayRules } from '../week/dayRules';
import { lockLevel } from '../week/weekValidator';
import { isRunTemplate, type RaceLeadIn } from './raceLeadIn';
import { PREP_LAST_DAYS } from './racePrep';
import { EASY_TEMPLATE_ID, HILLS_DESCENT_TEMPLATE_ID, HILLS_TEMPLATE_ID, INTERVALS_TEMPLATE_ID, QUIET_TEMPLATE_ID, TEMPO_TEMPLATE_ID, TEST_TEMPLATE_ID } from './runKinds';

// Two runs with a day in between, and a day between a run and heavy legs.
const APART = 2;
// The last run stands two days before the race, or three when that day is taken. From four on it is far away.
const LAST_RUN = [2, 3];
// Without a hard run for more days than this is worth naming.
const LONG_WITHOUT = 14;
const HARD: ReadonlySet<string> = new Set([TEMPO_TEMPLATE_ID, INTERVALS_TEMPLATE_ID, HILLS_TEMPLATE_ID, HILLS_DESCENT_TEMPLATE_ID]);
// A test keeps its day, and the long run is what the others make room for.
const MOVES: ReadonlySet<string> = new Set([EASY_TEMPLATE_ID, QUIET_TEMPLATE_ID, ...HARD]);

export interface SteadyFacts {
  planned: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  today: string;
  logs?: readonly Pick<SessionLog, 'plannedSessionId'>[];
  leave?: readonly LeavePeriod[];
  illness?: readonly IllnessEpisode[];
  restDay?: number;
  /** The time you have per day (scheduleProposals.ts). */
  program?: Program | null;
  timeBudget?: Partial<Record<Weekday, DailyTimeBudget>>;
  pairing?: TrainingStrategyProfile['sameDayPairingPreference'];
}

/** The facts of steadyMoves from what is stored. */
export const steadyDays = ({ settings, logs, program, config }: { settings: { leavePeriods?: LeavePeriod[]; illnessEpisodes?: IllnessEpisode[]; restDay?: Parameters<typeof effectiveTimeBudget>[1] }; logs: SteadyFacts['logs']; program: Program | null | undefined; config: Pick<GoalEngineConfig, 'availability' | 'strategy'> | null | undefined }): Omit<SteadyFacts, 'planned' | 'templates' | 'today'> => ({
  logs, program, leave: settings.leavePeriods, illness: settings.illnessEpisodes, restDay: settings.restDay,
  ...(config ? { timeBudget: effectiveTimeBudget(config.availability, settings.restDay), pairing: config.strategy.sameDayPairingPreference } : {}),
});

/** What a preparation changes with the mark and the source of the rule behind it. */
export interface ProposalPoint { rule: AdviceRule; text: string }

/** The runs that go to another day of their own week, from the first week of the preparation that is still to come. A week
 * without a day that gives more room stays as it is, and so does a row you fixed or did. Without a lock, so the
 * preparation still decides what kind of run it is. */
export function steadyMoves(entry: Pick<RaceLeadIn, 'from' | 'raceDate'>, facts: SteadyFacts): PlanChangeItem[] {
  const { templates, today, restDay } = facts;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const rules = dayRules({ today, leave: facts.leave, illness: facts.illness });
  const logged = new Set((facts.logs ?? []).map((l) => l.plannedSessionId));
  const raceWeek = mondayOfWeek(entry.raceDate);
  const nextWeek = addDays(mondayOfWeek(today), 7);
  let rows = facts.planned.filter((s) => s.status !== 'skipped');
  const isLegs = (s: PlannedSession) => { const t = byId.get(s.templateId); return t?.type === 'strength' && isLegHeavyTemplate(t); };
  const items: PlanChangeItem[] = [];

  const roomOn = (date: string, run: PlannedSession): number => Math.min(...rows.filter((s) => s.id !== run.id && isRunTemplate(byId.get(s.templateId))).map((s) => Math.abs(daysBetween(s.scheduledDate, date))));
  // The run can become the hard one there, so the day has time for both.
  const hasTime = (date: string, run: PlannedSession) => [run.templateId, TEMPO_TEMPLATE_ID].every((id) => {
    const t = byId.get(id);
    return !t || dayHasRoomFor(date, t, rows.filter((s) => s.id !== run.id), byId, facts.program, facts.timeBudget, facts.pairing, today);
  });
  const takes = (date: string, run: PlannedSession) => isoWeekday(date) !== restDay
    && !rows.some((s) => s.id !== run.id && s.scheduledDate === date)
    && !rows.some((s) => isLegs(s) && Math.abs(daysBetween(s.scheduledDate, date)) < APART)
    && !rules.holds(date, 'off', 'trek', 'light', 'nogym') && !rules.ill(date) && hasTime(date, run)
    && roomOn(date, run) >= APART;

  for (let monday = entry.from > nextWeek ? entry.from : nextWeek; monday <= raceWeek; monday = addDays(monday, 7)) {
    const mine = rows.filter((s) => mondayOfWeek(s.scheduledDate) === monday && MOVES.has(s.templateId) && s.status === 'planned' && !s.leave && !s.kindFrom && lockLevel(s, logged, today) === 3)
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    // With another day for the easy run the test would take that place, and the leg day would make room for it.
    if (rows.some((s) => mondayOfWeek(s.scheduledDate) === monday && (s.templateId === TEST_TEMPLATE_ID || s.raceEase?.templateId === TEST_TEMPLATE_ID))) continue;
    let run: PlannedSession | undefined;
    let day: string | undefined;
    if (monday === raceWeek) {
      run = rows.filter((s) => s.scheduledDate < entry.raceDate && s.scheduledDate >= monday && isRunTemplate(byId.get(s.templateId))).sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
      if (!run || !mine.includes(run) || daysBetween(run.scheduledDate, entry.raceDate) <= Math.max(...LAST_RUN)) continue;
      const last = run;
      day = LAST_RUN.map((n) => addDays(entry.raceDate, -n)).find((d) => d >= monday && takes(d, last));
    } else {
      run = mine.find((s) => rows.some((o) => idHasRole(o.templateId, 'long', byId) && daysBetween(o.scheduledDate, s.scheduledDate) === 1));
      if (!run) continue;
      const tired = run;
      // In the last days before the race nothing is hard, so there the week would lose its hard run.
      day = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => daysBetween(d, entry.raceDate) > PREP_LAST_DAYS && takes(d, tired))
        .sort((a, b) => roomOn(b, tired) - roomOn(a, tired) || a.localeCompare(b))[0];
    }
    if (!run || !day) continue;
    // Never further from the race: a run in the race week may be the one of the Sunday before it.
    const lastWith = (list: readonly PlannedSession[]) => list.filter((s) => s.scheduledDate < entry.raceDate && isRunTemplate(byId.get(s.templateId))).map((s) => s.scheduledDate).sort().at(-1) ?? '';
    const movedRows = rows.map((s) => (s.id === run.id ? { ...s, scheduledDate: day } : s));
    if (lastWith(movedRows) < lastWith(rows)) continue;
    const { id, scheduledDate: fromDate, plannedMinutes, madeShort } = run;
    items.push({
      action: 'move', restore: true, plannedSessionId: id, fromDate, toDate: day, ...(plannedMinutes !== undefined ? { plannedMinutes } : {}), ...(madeShort ? { madeShort } : {}),
      reason: inDutch(() => racePrepText.steady.reason), generatedBy: ['engine/running/steadyRuns.ts'],
    });
    rows = movedRows;
  }
  return items;
}

/** What the runs do in a plan, to compare it before and after. `blocks` are those of the threshold runs, by date. */
export interface SteadyPlan { sessions: readonly PlannedSession[]; blocks: readonly number[] }

// `from`: the first of these runs. The ones you did had their own number.
const blocksLine = (blocks: readonly number[], from: string): string => {
  const [first, last] = [blocks[0], blocks[blocks.length - 1]];
  const text = racePrepText.steady.blocks;
  if (blocks.length === 1) return text.one(formatWeekdayDayMonthNL(from), first);
  if (blocks.every((n) => n === first)) return text.same(formatWeekdayDayMonthNL(from), first);
  return blocks.every((n, i) => i === 0 || n >= blocks[i - 1]) ? text.more(first, last) : text.other;
};

/** What changes, each with the rule behind it, and only what really differs. What fits the research comes first. */
export function steadyPoints(entry: Pick<RaceLeadIn, 'from' | 'raceDate' | 'steady'>, name: string, before: SteadyPlan, after: SteadyPlan, templates: readonly SessionTemplate[]): ProposalPoint[] {
  const text = racePrepText.steady;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const runsOf = (plan: SteadyPlan) => plan.sessions.filter((s) => s.status !== 'skipped' && s.scheduledDate >= entry.from && s.scheduledDate < entry.raceDate && isRunTemplate(byId.get(s.templateId)));
  const [was, now] = [runsOf(before), runsOf(after)];
  const last = (runs: readonly PlannedSession[]) => runs.map((s) => s.scheduledDate).sort().at(-1);
  const without = (runs: readonly PlannedSession[]) => {
    const hard = runs.filter((s) => HARD.has(s.templateId)).map((s) => s.scheduledDate).sort();
    return Math.max(0, ...hard.slice(1).map((d, i) => daysBetween(hard[i], d)));
  };
  // The long run of the week before can stand just before the preparation starts.
  const tired = (plan: SteadyPlan, runs: readonly PlannedSession[]) => {
    const long = new Set(plan.sessions.filter((s) => s.status !== 'skipped' && idHasRole(s.templateId, 'long', byId)).map((s) => addDays(s.scheduledDate, 1)));
    return runs.filter((s) => long.has(s.scheduledDate)).length;
  };
  const points: ProposalPoint[] = [];
  const [lastWas, lastNow] = [last(was), last(now)];
  if (lastWas && lastNow && lastNow > lastWas) points.push({ rule: 'lastRun', text: text.lastRun(name, formatWeekdayDayMonthNL(lastNow), formatWeekdayDayMonthNL(lastWas)) });
  const [longWas, longNow] = [without(was), without(now)];
  const rested = tired(before, was) - tired(after, now);
  if (rested > 0) points.push({ rule: 'spread', text: text.spread(rested) });
  if (longWas > LONG_WITHOUT && longNow > 0 && longNow < longWas) points.push({ rule: 'keepHard', text: text.keepHard(longNow, longWas) });
  if (after.blocks.length > 0 && after.blocks.join() !== before.blocks.join()) points.push({ rule: 'moreBlocks', text: blocksLine(after.blocks, now.filter((s) => s.templateId === TEMPO_TEMPLATE_ID && s.scheduledDate >= (entry.steady ?? entry.from)).map((s) => s.scheduledDate).sort()[0] ?? entry.from) });
  return points;
}

/** The lines on the card: what the moves themselves say, before the plan is worked out. */
export function steadyCardLine(entry: Pick<RaceLeadIn, 'raceDate'>, name: string, moves: readonly PlanChangeItem[], { planned, templates }: Pick<SteadyFacts, 'planned' | 'templates'>): { line: string; rested: number } {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const afterLong = new Set(planned.filter((s) => s.status !== 'skipped' && idHasRole(s.templateId, 'long', byId)).map((s) => addDays(s.scheduledDate, 1)));
  const last = moves.find((m) => mondayOfWeek(m.toDate ?? '') === mondayOfWeek(entry.raceDate));
  const rested = moves.filter((m) => afterLong.has(m.fromDate ?? '')).length;
  const text = racePrepText.steady;
  return {
    rested,
    line: [
      ...(rested > 0 ? [text.spread(rested)] : []),
      ...(last?.toDate && last.fromDate ? [text.lastRun(name, formatWeekdayDayMonthNL(last.toDate), formatWeekdayDayMonthNL(last.fromDate))] : []),
    ].join(' '),
  };
}
