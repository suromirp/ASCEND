// The proposal for the preparation of a race (racePrep.ts). Dates and lengths come from the same calculation as the
// planning round, so the text never promises what the plan cannot. Pure.

import type { Advice } from '../today/adviceShared';
import type { StoredResponse } from '../planning/learning';
import { currentRaceLadder } from '../today/calmStart';
import type { AfterGoalWindow } from './afterGoalWindows';
import { applyRaceBlocks, type RaceBlock } from './raceBlock';
import { steadyCardLine, steadyMoves, type SteadyFacts } from './steadyRuns';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { isRunTemplate, RACE_LEAD_IN_MIN_RUNS, withRaceLeadIn, type RaceLeadIn, type RaceLeadInMode } from './raceLeadIn';
import { calmGoalDaysConsent } from './calmGoalDays';
import { GOAL_DAYS_ID } from './calmGoalDaysOffer';
import { raceBuildUpConsent } from './raceBuildUp';
import { PREP_DAYS_AFTER, PREP_DAYS_BEFORE } from './racePrep';
import { idHasRole } from '../planning/templateRoles';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, formatWeekdayDayMonthNL, mondayOfWeek } from '../../utils/dates';
import { PROPOSAL_LINE } from '../../data/proposalLine';
import { inDutch } from '../../text/language';
import { racePrepText } from '../../text/racePrep';

// With less time to race week nothing is left to build.
const MIN_DAYS_BEFORE_RACE_WEEK = 14;
export const RACE_LEAD_IN_RULE = 'RACE-LEAD-IN';
export const raceLeadInOfferId = (goalId: string, raceDate: string): string => `opbouw:${goalId}:${raceDate}`;
/** The question for a preparation you accepted before the rules of steadyRuns.ts. */
export const steadyOfferId = (goalId: string, raceDate: string): string => `opbouw-verdeeld:${goalId}:${raceDate}`;
export const raceLeadInExplanation = (): string => inDutch(() => racePrepText.explanation(PROPOSAL_LINE));

const HARD: ReadonlySet<string> = new Set(['tpl_tempo_run', 'tpl_intervals', 'tpl_hill_intervals', 'tpl_hills_descent', 'tpl_test_run']);
const TEMPO = 'tpl_tempo_run';
const upcoming = (s: PlannedSession) => s.status === 'planned' || s.status === 'moved';

function afterRound(entry: RaceLeadIn, blocks: readonly RaceBlock[], planned: readonly PlannedSession[], templates: readonly SessionTemplate[], today: string, windows?: readonly AfterGoalWindow[]): PlannedSession[] {
  return withRaceLeadIn(entry, () => {
    let n = 0;
    let current = [...planned];
    for (let round = 0; round < 4; round++) {
      const open = current.filter((s) => s.scheduledDate >= today && s.status !== 'skipped');
      const c = applyRaceBlocks(open, [...blocks], [...templates], () => `sim${++n}`, null, current, windows, today);
      if (c.update.length + c.add.length + c.remove.length === 0) break;
      const upd = new Map(c.update.map((u) => [u.id, u]));
      const gone = new Set(c.remove.map((r) => r.id));
      current = [...current.filter((s) => !gone.has(s.id)).map((s) => upd.get(s.id) ?? s), ...c.add];
    }
    return current;
  });
}

/** The first tempo run from this day on, before the race. */
const firstTempo = (rows: readonly PlannedSession[], from: string, raceDate: string) => rows
  .filter((s) => upcoming(s) && s.templateId === TEMPO && s.scheduledDate >= from && s.scheduledDate < raceDate)
  .map((s) => s.scheduledDate).sort()[0];

/** The hard runs that stand on the day after a long run. */
const tiredDays = (rows: readonly PlannedSession[], byId: Map<string, SessionTemplate>, from: string, raceDate: string) => {
  const long = new Set(rows.filter((s) => s.status !== 'skipped' && idHasRole(s.templateId, 'long', byId)).map((s) => addDays(s.scheduledDate, 1)));
  return rows.filter((s) => upcoming(s) && HARD.has(s.templateId) && s.scheduledDate >= from && s.scheduledDate < raceDate && long.has(s.scheduledDate)).length;
};

const changedRows = (before: readonly PlannedSession[], after: readonly PlannedSession[]) => {
  const old = new Map(before.map((s) => [s.id, s]));
  return after.filter((s) => { const o = old.get(s.id); return o && (o.templateId !== s.templateId || o.plannedMinutes !== s.plannedMinutes); });
};
/** Whether the preparation says that the week after the race is quiet. */
export const namesQuietWeek = (raceDate: string, before: readonly PlannedSession[], after: readonly PlannedSession[]): boolean => changedRows(before, after).some((s) => s.scheduledDate > raceDate);

/** What the preparation changes, only what really differs between the two plans. `longest` is the longest run before the
 * race in both, in minutes. `spreadTold`: the points above already say that no run follows the long one. The race has its name, because another one can stand beside it. */
export function racePrepLines(entry: Pick<RaceLeadIn, 'from' | 'raceDate'>, name: string, before: readonly PlannedSession[], after: readonly PlannedSession[], templates: readonly SessionTemplate[], longest?: { was: number; now: number }, spreadTold = false): string[] {
  const { from, raceDate } = entry;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const lines: string[] = [];
  const [was, now] = [firstTempo(before, from, raceDate), firstTempo(after, from, raceDate)];
  if (now && now !== was) lines.push(racePrepText.firstTempo(formatWeekdayDayMonthNL(now), was ? formatWeekdayDayMonthNL(was) : undefined));
  const tired = tiredDays(before, byId, from, raceDate) - tiredDays(after, byId, from, raceDate);
  if (tired > 0 && !spreadTold) lines.push(racePrepText.fresh(tired));
  if (longest && longest.now < longest.was) lines.push(racePrepText.longest(name, longest.now, longest.was));
  const old = new Map(before.map((s) => [s.id, s]));
  const lastWeek = changedRows(before, after).filter((s) => s.scheduledDate < raceDate && s.scheduledDate >= addDays(raceDate, -PREP_DAYS_BEFORE));
  if (lastWeek.some((s) => byId.get(old.get(s.id)!.templateId)?.type === 'strength')) lines.push(racePrepText.noLegs(name));
  if (lastWeek.some((s) => s.templateId === 'tpl_strides_run')) lines.push(racePrepText.strides(name));
  if (namesQuietWeek(raceDate, before, after)) lines.push(racePrepText.weekAfter(name));
  return lines;
}

/** How many runs a normal week from the next one to race week holds: a holiday or a test week does not decide. */
export function runsInUsualWeek(planned: readonly PlannedSession[], templates: readonly SessionTemplate[], raceWeek: string, today: string): number {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const runsIn = (week: string) => planned.filter((s) => s.status !== 'skipped' && mondayOfWeek(s.scheduledDate) === week && isRunTemplate(byId.get(s.templateId))).length;
  const monday = mondayOfWeek(today);
  const counts: number[] = [];
  for (let week = addDays(monday, 7); week < raceWeek; week = addDays(week, 7)) counts.push(runsIn(week));
  const known = counts.filter((n) => n > 0).sort((a, b) => a - b);
  return known.length > 0 ? known[Math.floor(known.length / 2)] : runsIn(monday);
}

// It starts in the first week that is still whole and, before the block, has room for a hard run: otherwise the weeks
// of threshold work pass in a holiday. A week in which a new hard run is still short (thirdRun.ts) waits too.
function startOf(block: RaceBlock, planned: readonly PlannedSession[], templates: readonly SessionTemplate[], today: string): string {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const monday = mondayOfWeek(today);
  const first = monday === today ? monday : addDays(monday, 7);
  for (let week = first; week < block.blockStart; week = addDays(week, 7)) {
    const runs = planned.filter((s) => s.status !== 'skipped' && mondayOfWeek(s.scheduledDate) === week && isRunTemplate(byId.get(s.templateId)));
    const starting = runs.some((s) => HARD.has(s.templateId) && s.plannedMinutes !== undefined && s.plannedMinutes <= (byId.get(s.templateId)?.durationVariants.short ?? 0));
    if (runs.length >= RACE_LEAD_IN_MIN_RUNS && !starting) return week;
  }
  return first > block.blockStart ? first : block.blockStart;
}

// The answer to the build-up around races (planUpdateOffer.ts) counts for every race ahead.
export const RACE_BUILD_UP_ID = 'race-build-up';

/** The other questions that the answer to this advice settles. The calm days around a race ride along with both the
 * build-up and the preparation, so one race asks one question. */
export const alsoAnswered = (advice: Pick<Advice, 'raceBuildUpToo' | 'raceLeadIn' | 'raceSpread' | 'planUpdate'>): string[] => [
  ...(advice.raceBuildUpToo ? [RACE_BUILD_UP_ID] : []), ...((advice.raceLeadIn && !advice.raceSpread) || advice.planUpdate === 'races' ? [GOAL_DAYS_ID] : []),
];

/** The stored answers with this one, under every question it settles. Only its own kind of advice learns from it. */
export const withAnswer = <T extends StoredResponse>(stored: Record<string, T>, advice: Pick<Advice, 'id' | 'raceBuildUpToo' | 'raceLeadIn' | 'raceSpread' | 'planUpdate'>, answer: T): Record<string, T | StoredResponse> => ({
  ...stored, [advice.id]: answer, ...Object.fromEntries(alsoAnswered(advice).map((id) => [id, { response: answer.response, at: answer.at, with: advice.id }])),
});

/** The preparation with the build-up around your races in the same question. */
export function withRaceBuildUp(leadIn: Advice, races: number): Advice {
  return inDutch(() => {
    const text = racePrepText.both;
    return { ...leadIn, title: text.title(races), effect: text.effect(leadIn.brief ?? '', races), why: `${text.why} ${racePrepText.keeps}`, raceBuildUpToo: true };
  });
}

/** What Akkoord on the preparation asks of the planning run, with the consent for the build-up when it rides along. */
export const raceAdviceChange = (advice: Pick<Advice, 'raceBuildUpToo' | 'raceSpread' | 'raceMoves'>, leadIn: RaceLeadIn) => ({
  // Better days for a preparation you have already ask nothing else.
  settings: { raceLeadIn: leadIn, ...(advice.raceSpread ? {} : calmGoalDaysConsent), ...(advice.raceBuildUpToo ? raceBuildUpConsent : {}) }, leadIn,
  ...(advice.raceMoves?.length ? { startItems: advice.raceMoves } : {}),
});

/** One question per race on Vandaag: the build-up around your races goes into the preparation when both are open. While
 * you are ill the build-up waits like the preparation, or it would ask alone what is one question once you are better. */
export function oneRaceQuestion(input: { updates: Advice[]; leadIn: Advice[]; buildUp: () => Advice | undefined; races: number; ill: boolean }): { updates: Advice[]; leadIn: Advice[] } {
  const { updates, leadIn, races, ill } = input;
  // Better days for a preparation you have already settle no other question, so they wait for the others.
  if (leadIn.some((a) => a.raceSpread)) return { updates, leadIn: ill || updates.length > 0 ? [] : leadIn };
  const without = updates.filter((a) => a.planUpdate !== 'races' && a.planUpdate !== 'goalDays');
  if (ill) return { updates: without, leadIn };
  if (leadIn.length === 0) return { updates, leadIn };
  if (!input.buildUp()) return { updates: without, leadIn };
  return { updates: without, leadIn: leadIn.map((a) => withRaceBuildUp(a, races)) };
}

/** The proposal on Vandaag. `anchor` is the day of the steering goal: for a trek this does not come.
 * `responded`: ids with an answer do not return. */
export function raceLeadInAdvice(input: {
  blocks: readonly RaceBlock[];
  anchor?: string;
  today: string;
  mode: RaceLeadInMode;
  register: RaceLeadIn | undefined;
  planned: readonly PlannedSession[];
  templates: readonly SessionTemplate[];
  responded?: (id: string) => boolean;
  /** The recovery after your races (afterGoalWindows.ts), as the planning round has it. */
  after?: readonly AfterGoalWindow[];
  /** What can stand in the way of another day for a run. */
  days?: Omit<SteadyFacts, 'planned' | 'templates' | 'today'>;
}): Advice[] {
  if (input.mode === 'plan' || input.anchor || currentRaceLadder()) return [];
  const block = input.blocks
    .filter((b) => b.priority !== 'verkenning' && !b.dayOnly && !b.until && b.targetMinutes !== undefined && b.raceWeek >= addDays(input.today, MIN_DAYS_BEFORE_RACE_WEEK))
    .sort((a, b) => a.raceDate.localeCompare(b.raceDate))[0];
  if (!block) return [];
  const { register } = input;
  const movesFor = (entry: RaceLeadIn) => steadyMoves(entry, { ...input.days, planned: input.planned, templates: input.templates, today: input.today });
  if (register?.choice === 'opbouw' && register.goalId === block.goalId && register.raceDate === block.raceDate && register.km === block.distanceKm) {
    const id = steadyOfferId(block.goalId, block.raceDate);
    if (register.steady || input.responded?.(id)) return [];
    // The week you are in stays as it is.
    const next = addDays(mondayOfWeek(input.today), 7);
    // Never its own first week, which marks a new preparation (racePrep.ts).
    const entry: RaceLeadIn = { ...register, steady: register.from >= next ? addDays(register.from, -7) : next };
    const raceMoves = movesFor(entry);
    if (raceMoves.length === 0) return [];
    return inDutch(() => {
      const text = racePrepText.steady;
      const { line, rested } = steadyCardLine(entry, block.name, raceMoves, input);
      return [{ id, trigger: 'plan_update', ruleId: RACE_LEAD_IN_RULE, title: text.title, brief: line, effect: line, why: text.why(rested > 0), priority: 2, raceLeadIn: entry, raceMoves, raceSpread: true }];
    });
  }
  // One preparation at a time: the taper of an earlier race and the week after it come first.
  if (register?.choice === 'opbouw' && register.raceDate < block.raceDate && input.today <= addDays(register.raceDate, PREP_DAYS_AFTER)) return [];
  // And accepting an earlier race would take the preparation off the later one.
  if (register?.choice === 'opbouw' && input.blocks.some((b) => b.goalId === register.goalId && b.raceDate === register.raceDate && b.raceDate > block.raceDate)) return [];
  const id = raceLeadInOfferId(block.goalId, block.raceDate);
  if (input.responded?.(id)) return [];
  const from = startOf(block, input.planned, input.templates, input.today);
  const entry: RaceLeadIn = {
    goalId: block.goalId, raceDate: block.raceDate, from, choice: 'opbouw', steady: from,
    ...(block.distanceKm !== undefined ? { km: block.distanceKm } : {}),
  };
  const raceMoves = movesFor(entry);
  const start = applyPlanChangeItems(raceMoves, [...input.planned], undefined, { by: 'proposal', at: '' }).sessions;
  const after = afterRound(entry, input.blocks, start, input.templates, input.today, input.after);
  // A proposal is Dutch in the English app too, so it never holds two languages.
  const lines = inDutch(() => racePrepLines(entry, block.name, input.planned, after, input.templates));
  if (lines.length === 0) return [];
  return inDutch(() => [{
    id,
    trigger: 'plan_update',
    ruleId: RACE_LEAD_IN_RULE,
    title: racePrepText.title,
    brief: lines[0],
    effect: `${lines.join(' ')} ${racePrepText.keeps}`,
    why: racePrepText.why,
    priority: 2,
    raceLeadIn: entry,
    ...(raceMoves.length > 0 ? { raceMoves } : {}),
  }]);
}
