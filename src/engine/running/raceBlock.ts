// A running race before the main goal gets an eight week block: tempo runs, test runs, a taper in race
// week (volume down, intensity kept; Bosquet et al. 2007) and a short day after. With three runs a week
// only one quality session (KEY_BY_BLOCK_WEEK). Outside a block the main plan stays, so moving or
// removing the goal undoes it. A tempo run or test keeps its distance from heavy leg strength. Pure.

import { goalFollowed } from './fixedRaceRows';
import { isSteadyKind } from '../week/kindChoice';
import type { PlanChangeProposal } from '../../models/planChange';
import type { TrainingGoal, GoalPriority } from '../../models/goals';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { addDays, daysBetween, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';
import { PHASE_BASE, PHASE_BUILD, PHASE_MAINTENANCE, waveWeek } from '../planning/programLayout';
import { oneTestPerWeek } from './testSlot';
import { templateSport } from '../history/sports';
import { idHasRole } from '../planning/templateRoles';
import { isLegHeavyTemplate } from '../planning/scheduler';
import { cappedMinutes } from '../planning/sessionCap';
import { effectivePriority, isPlanned, goalDetailsOf, goalKindOf, goalRecoveryDays, goalTaperDays, goalPlanRole, isRaceGoal, type GoalPlanRole } from '../goals/goalLabels';
import { calmLongRunCap, calmTemplateFor, calmWeekOf, currentCalmStart, currentRaceLadder, LADDER_SATURDAY, raceLadderRamp, raceLadderTemplate, raceLadderWeekOn } from '../today/calmStart';
import { isOtherRace, otherRacesFrom, raceMinutesOf } from './ladderRaces';
import { plannedRaceMinutes } from './raceMinutes';
import type { AfterGoalWindow, BlockSettings } from './afterGoalWindows';
import { easeLegsBeforeTop } from './topTaperLegs';
import { walkBeforeTrek } from './walkBeforeTrek';
import { cameWithPeriod, caughtUp } from '../planning/rowMarks';
import { makeShort } from '../week/madeShort';
import { plannedTreks, trekEnd, trekPhasesOn, type DatedGoal } from '../planning/trekPhases';
import { isHike, ladderHikeSlot } from './ladderHikes';
import { easeAroundRaces, free, inEasyDays, RACE_TEMPLATE_ID, withoutEase } from './ladderRaceDays';
import { applyRacePrep } from './racePrep';
import { raceBuildUpOn, racePause, raceRecoveryDays, raceTestWeeks, topTaper, type RaceDays } from './raceBuildUp';
import { shortenRecovery } from './recoveryShort';
import { calmGoalDaysOn } from './calmGoalDays';
import { easeGoalDays } from './easeGoalDays';
import { restoreLegSwaps, swapLegsBeforeHardRuns } from './legSwaps';
import { EASY_TEMPLATE_ID, HILLS_DESCENT_TEMPLATE_ID, HILLS_TEMPLATE_ID, INTERVALS_TEMPLATE_ID, QUIET_TEMPLATE_ID, SATURDAY_FAMILY, TEMPO_TEMPLATE_ID, TEST_TEMPLATE_ID } from './runKinds';
import { RACE_LEAD_IN_MIN_RUNS, currentRaceLeadIn, leadInKindOn, type LeadInKind } from './raceLeadIn';

export { EASY_TEMPLATE_ID, goalPlanRole, isRaceGoal, RACE_TEMPLATE_ID, TEST_TEMPLATE_ID, type GoalPlanRole };

export const RACE_BLOCK_WEEKS = 8;
/** Weeks before race week with a 5 km test: just before the block and halfway. A first test 20 weeks out,
 * so the pace is known long before the block. */
export const TEST_WEEKS_BEFORE_RACE = [20, RACE_BLOCK_WEEKS + 1, 4];
const DESCENT_PHASES = [PHASE_BASE, PHASE_BUILD, PHASE_MAINTENANCE];
const DESCENT_BLOCK_WEEK = 3;
// From this many runs in a week both quality sessions stay. With three, next to a long run and heavy leg
// strength, a second hard session buys less than one more easy run.
const TWO_QUALITY_MIN_RUNS = 4;
const QUALITY_TEMPLATES = new Set([TEMPO_TEMPLATE_ID, TEST_TEMPLATE_ID, INTERVALS_TEMPLATE_ID, HILLS_TEMPLATE_ID, HILLS_DESCENT_TEMPLATE_ID]);
// Which slot gets the one quality session, by block week (1 to 8). Threshold first and last, the hills with
// descending in week 3 (protects the legs), long intervals in the middle. Week 5 is the test.
const KEY_BY_BLOCK_WEEK: ('run' | 'saturday')[] = ['run', 'run', 'saturday', 'saturday', 'run', 'saturday', 'run', 'run'];

export interface RaceBlock {
  goalId: string;
  name: string;
  raceDate: string;
  blockStart: string; // Monday.
  raceWeek: string; // Monday of race week.
  distanceKm?: number;
  targetMinutes?: number;
  /** What the label of the goal does with this block (2026-10-26-planning-with-labels.md): top: the full taper of
   * the kind; voortop: the short taper of the kind; verkenning: no block, only the race. Absent: voortop. */
  priority?: GoalPriority;
  /** First day of the short versions. */
  taperStart?: string;
  /** Top only: from here to `taperStart` the long run and heavy leg strength take less, the rest stays. */
  easeFrom?: string;
  /** The rules of raceBuildUp.ts hold, with your Akkoord. */
  careful?: true;
  /** The rules of easeGoalDays.ts hold, with your Akkoord. For a goal you follow only (Verkenning) just hikes, descents and long runs go. */
  calmDays?: 'all' | 'long';
  /** Only the day itself and calm days around it, no training toward it: a trail run or triathlon of a beginner. */
  dayOnly?: true;
  /** The last day of a trek. It has no session of its own, and on its days nothing else stands either. */
  until?: string;
  /** Days after the race without hard training or heavy leg strength (rule AFTER-GOAL in weekValidator.ts). */
  recoveryDays?: number;
}

// A verkenning has no block, and neither has a trek.
const hasBlock = (b: RaceBlock) => b.priority !== 'verkenning' && !b.dayOnly && !b.until;
/** Every day of it. */
export const blockDays = (b: RaceBlock): string[] => Array.from({ length: b.until ? daysBetween(b.raceDate, b.until) + 1 : 1 }, (_, i) => addDays(b.raceDate, i));
const LABELS = ['top', 'voortop', 'verkenning'];
// Two races on one day share its row: the highest label gives it its length, then the longest, then a fixed order.
const leadingRace = (b: RaceBlock, blocks: readonly RaceBlock[]): RaceBlock => blocks.filter((o) => !o.until && o.raceDate === b.raceDate)
  .sort((x, y) => LABELS.indexOf(x.priority ?? 'voortop') - LABELS.indexOf(y.priority ?? 'voortop') || (y.distanceKm ?? 0) - (x.distanceKm ?? 0) || x.goalId.localeCompare(y.goalId))[0] ?? b;
const trainingBlocks = (blocks: RaceBlock[]) => (blocks.every(hasBlock) ? blocks : blocks.filter(hasBlock));

/** Every running race before the anchor follows its label. Recovery follows kind and distance
 * (recoveryDaysFor), never the label. With `settings` also what only a planning run needs: the days of a trek, and
 * the trail run or triathlon of a beginner. Without them a race has the rules from before raceBuildUp.ts. */
export function raceBlocks(goals: TrainingGoal[], mainGoalId: string | undefined, anchor: string | undefined, today: string, settings?: BlockSettings): RaceBlock[] {
  return [...runningBlocks(goals, mainGoalId, anchor, today, raceBuildUpOn(settings), calmGoalDaysOn(settings)), ...dayBlocks(goals, mainGoalId, anchor, today, settings)];
}

const calmDaysFor = (priority: RaceBlock['priority']) => (priority === 'verkenning' ? 'long' as const : 'all' as const);

function dayBlocks(goals: TrainingGoal[], mainGoalId: string | undefined, anchor: string | undefined, today: string, settings: BlockSettings | undefined): RaceBlock[] {
  const from = otherRacesFrom(settings);
  const block = (g: DatedGoal): RaceBlock => {
    const raceWeek = mondayOfWeek(g.targetDate);
    return { goalId: g.id, name: g.name, raceDate: g.targetDate, raceWeek, blockStart: raceWeek, priority: effectivePriority(g, mainGoalId), taperStart: g.targetDate, recoveryDays: goalRecoveryDays(g), ...(calmGoalDaysOn(settings) ? { calmDays: calmDaysFor(effectivePriority(g, mainGoalId)) } : {}) };
  };
  const dated = goals.filter((g): g is DatedGoal => g.status === 'active' && !!g.targetDate && (!anchor || g.targetDate < anchor) && g.id !== mainGoalId);
  return [
    ...(from ? dated.filter((g) => isOtherRace(g) && isPlanned(g, mainGoalId) && g.targetDate >= today && g.targetDate >= from) : [])
      .map((g): RaceBlock => ({ ...block(g), targetMinutes: raceMinutesOf(g), dayOnly: true })),
    ...(trekPhasesOn(settings) ? plannedTreks(dated, mainGoalId).filter((g) => trekEnd(g) >= today) : [])
      .map((g): RaceBlock => ({ ...block(g), until: trekEnd(g) })),
  ];
}

function runningBlocks(goals: TrainingGoal[], mainGoalId: string | undefined, anchor: string | undefined, today: string, careful: boolean, calm: boolean): RaceBlock[] {
  return goals
    .filter((g): g is TrainingGoal & { targetDate: string } => g.status === 'active' && !!g.targetDate && g.targetDate >= today && (!anchor || g.targetDate < anchor))
    .filter((g) => isRaceGoal(g) && g.id !== mainGoalId && goalPlanRole(g, mainGoalId) !== 'main')
    .filter((g) => isPlanned(g, mainGoalId))
    .map((g) => {
      const details = goalDetailsOf(g);
      const priority = effectivePriority(g, mainGoalId);
      const raceWeek = mondayOfWeek(g.targetDate);
      // Top without the consent keeps the race week as its taper; voortop starts its short taper that many days before the race.
      const taper = priority === 'voortop' && goalKindOf(g) ? goalTaperDays(g, 'voortop') : undefined;
      const full = careful && priority === 'top' ? topTaper(g) : undefined;
      const taperStart = full ? full.shortFrom : priority === 'verkenning' ? g.targetDate : taper !== undefined ? addDays(g.targetDate, -taper) : raceWeek;
      return {
        goalId: g.id, name: g.name, raceDate: g.targetDate, raceWeek,
        blockStart: priority === 'verkenning' ? raceWeek : addDays(raceWeek, -7 * RACE_BLOCK_WEEKS),
        distanceKm: details.distanceKm, targetMinutes: details.targetMinutes,
        priority, taperStart, recoveryDays: raceRecoveryDays(g, careful),
        ...(full ? { easeFrom: full.easeFrom } : {}), ...(careful ? { careful: true as const } : {}),
        ...(calm ? { calmDays: calmDaysFor(priority) } : {}),
      };
    });
}

// The runs of a week (all, without skipped) and whether a quality session is already fixed.
export interface WeekQuality {
  runs: number;
  ownRuns?: number; // Without those a period brought here, which give an easy run no reason to be hard.
  fixed: boolean;
}

// Both slots from four runs; with fewer only the key one, and none when a fixed quality session is in the
// week. Without week information: both.
function qualitySlots(date: string, blocks: RaceBlock[], quality?: WeekQuality): { run: boolean; saturday: boolean } {
  const block = blocks.find((b) => date >= b.blockStart && date < b.raceWeek);
  if (!block || !quality || quality.runs >= TWO_QUALITY_MIN_RUNS) return { run: true, saturday: true };
  if (quality.fixed) return { run: false, saturday: false };
  const blockWeek = Math.floor(daysBetween(block.blockStart, mondayOfWeek(date)) / 7);
  const key = KEY_BY_BLOCK_WEEK[blockWeek] ?? 'run';
  return { run: key === 'run', saturday: key === 'saturday' };
}

// What kind of week this is before the block (raceLeadIn.ts), only with your Akkoord and enough runs.
function leadInWeek(date: string, blocks: RaceBlock[], quality?: WeekQuality): LeadInKind | undefined {
  if (quality && quality.runs < RACE_LEAD_IN_MIN_RUNS) return undefined;
  return leadInKindOn(date, blocks);
}

// The races whose days another race leaves alone: those ahead, and those behind you that you still recover from.
const raceDaysOf = (blocks: readonly RaceBlock[], after: readonly AfterGoalWindow[]): RaceDays[] => [
  ...blocks.filter((b) => b.careful && !b.until && !b.dayOnly).map((b) => ({ date: b.raceDate, recoveryDays: b.recoveryDays ?? 0 })),
  ...after.filter((w) => w.careful).map((w) => ({ date: w.date, recoveryDays: w.days })),
];

/** The Mondays with a 5 km test. Without the consent every race has its own, whatever stands beside them. */
export function testWeeksOf(allBlocks: readonly RaceBlock[], after: readonly AfterGoalWindow[] = []): Set<string> {
  const blocks = allBlocks.filter(hasBlock);
  if (blocks.some((b) => b.careful)) return raceTestWeeks(blocks, TEST_WEEKS_BEFORE_RACE, raceDaysOf(allBlocks, after));
  return new Set(blocks.flatMap((b) => TEST_WEEKS_BEFORE_RACE.map((n) => addDays(b.raceWeek, -7 * n))));
}

/** The easy run becomes a tempo run inside a block, and back outside. A test week stays a test week. `after`: the races
 * behind you. */
export function templateForRaceBlock(templateId: string, date: string, allBlocks: RaceBlock[], program?: Program | null, quality?: WeekQuality, after: readonly AfterGoalWindow[] = []): string {
  // Around a race the block of another one waits: nothing hard in the week of that race or while you recover from it.
  const races = raceDaysOf(allBlocks, after);
  const pause = races.length > 0 ? racePause(date, races) : undefined;
  if (pause === 'recovery') {
    if (SATURDAY_FAMILY.includes(templateId)) return quality ? QUIET_TEMPLATE_ID : HILLS_TEMPLATE_ID;
    if ([TEMPO_TEMPLATE_ID, TEST_TEMPLATE_ID].includes(templateId)) return EASY_TEMPLATE_ID;
  }
  const inRaceWeek = pause === 'race' && allBlocks.some((b) => b.careful && hasBlock(b) && b.raceWeek === mondayOfWeek(date));
  const blocks = trainingBlocks(allBlocks).filter((b) => !inRaceWeek || b.raceWeek <= mondayOfWeek(date));
  // A week past the end of a rolling plan has no phase yet, so nothing says that its descending goes.
  if (templateId === HILLS_DESCENT_TEMPLATE_ID && program && !resolveProgramWeek(program, date) && saturdayTemplate(date, blocks, program, quality) === HILLS_TEMPLATE_ID) return templateId;
  if (SATURDAY_FAMILY.includes(templateId)) return saturdayTemplate(date, blocks, program, quality);
  if (![EASY_TEMPLATE_ID, TEMPO_TEMPLATE_ID, TEST_TEMPLATE_ID].includes(templateId)) return templateId;
  if (pause === 'recovery') return templateId;
  if (testWeeksOf(allBlocks, after).has(mondayOfWeek(date))) return TEST_TEMPLATE_ID;
  if (!blocks.some((b) => date >= b.blockStart && date < b.raceWeek)) {
    // Lead-in: two weeks of threshold work in the one quality slot; a fixed session stays.
    return leadInWeek(date, blocks, quality) === 'drempel' && !quality?.fixed ? TEMPO_TEMPLATE_ID : EASY_TEMPLATE_ID;
  }
  return qualitySlots(date, blocks, quality).run ? TEMPO_TEMPLATE_ID : EASY_TEMPLATE_ID;
}

/** The Saturday quality session: intervals in a block, otherwise hills, with descending in weeks 2 and 4 of
 * the wave in base and build: hills and controlled descending alternate, so the legs never go long without
 * a descent stimulus. A quiet run with strides where Saturday is not the one quality slot. */
export function saturdayTemplate(date: string, allBlocks: RaceBlock[], program?: Program | null, quality?: WeekQuality): string {
  const blocks = trainingBlocks(allBlocks);
  const week = mondayOfWeek(date);
  const block = blocks.find((b) => date >= b.blockStart && date < b.raceWeek);
  if (block) {
    if (!qualitySlots(date, blocks, quality).saturday) return QUIET_TEMPLATE_ID;
    return Math.floor(daysBetween(block.blockStart, week) / 7) + 1 === DESCENT_BLOCK_WEEK ? HILLS_DESCENT_TEMPLATE_ID : INTERVALS_TEMPLATE_ID;
  }
  // The lead-in has one quality session a week: the Saturday is hills in the hills week, else a quiet run.
  const lead = leadInWeek(date, blocks, quality);
  if (lead && (lead !== 'heuvels' || quality?.fixed)) return QUIET_TEMPLATE_ID;
  const position = program ? resolveProgramWeek(program, date) : null;
  if (position && DESCENT_PHASES.includes(position.phase.id) && waveWeek(position) % 2 === 0) return HILLS_DESCENT_TEMPLATE_ID;
  return HILLS_TEMPLATE_ID;
}

/** Test runs that the weekly prescription removed go back to planned once, while ahead and unlogged. A test
 * you skipped yourself carries your lock and stays skipped. A race is added fresh by applyRaceBlocks. */
export function revivePrescriptionRemovedTests(sessions: PlannedSession[], proposals: PlanChangeProposal[], logged: Set<string | undefined>, today: string): PlannedSession[] {
  const removed = new Set(
    proposals
      .filter((p) => p.resolution === 'accepted')
      .flatMap((p) => p.changes)
      .filter((c) => c.action === 'remove' && c.plannedSessionId && (c.generatedBy ?? []).some((g) => g.includes('weeklyPrescriptionEngine')))
      .map((c) => c.plannedSessionId),
  );
  return sessions
    .filter((s) => s.templateId === TEST_TEMPLATE_ID && s.status === 'skipped' && !s.lock && s.scheduledDate >= today && !logged.has(s.id) && removed.has(s.id))
    .map((s) => ({ ...s, status: 'planned' as const }));
}

export interface RaceBlockChanges {
  update: PlannedSession[];
  add: PlannedSession[];
  remove: PlannedSession[];
}

/** Applies to the open planned sessions (from today, not logged, not skipped). Idempotent. */
export function applyRaceBlocks(
  open: PlannedSession[],
  blocks: RaceBlock[],
  templates: SessionTemplate[],
  newId: () => string,
  program?: Program | null,
  // Every planned session, past and skipped too: the runs of a week are counted over all. Default `open`.
  all?: PlannedSession[],
  // Recovery after goals (afterGoalWindows).
  after?: readonly AfterGoalWindow[],
  today?: string,
  // What the user let lapse in a week with only what matters most. The days named there stay, so such a hard run still
  // holds the leg day that made room for it.
  lapsed?: ReadonlySet<string>,
  // Rows a proposal moved, with their old day. Akkoord fixes them on the new one, so they keep their kind.
  kept?: ReadonlyMap<string, string>,
  // The trainings you did.
  done?: ReadonlySet<string | undefined>,
): RaceBlockChanges {
  const known = new Set(templates.map((t) => t.id));
  const plain = open.map((s) => withoutEase(s, known));
  const changes = raceBlockChanges(plain, blocks, templates, newId, program, all ?? open, after, today, lapsed, kept, done);
  const update = new Map(changes.update.map((u) => [u.id, u]));
  const gone = new Set(changes.remove.map((r) => r.id));
  open.forEach((s, i) => {
    if (!s.raceEase || gone.has(s.id)) return;
    const now = update.get(s.id) ?? plain[i];
    if (JSON.stringify(now) === JSON.stringify(s)) update.delete(s.id);
    else update.set(s.id, now);
  });
  return { ...changes, update: [...update.values()] };
}

function raceBlockChanges(
  open: PlannedSession[],
  blocks: RaceBlock[],
  templates: SessionTemplate[],
  newId: () => string,
  program: Program | null | undefined,
  everything: PlannedSession[],
  after?: readonly AfterGoalWindow[],
  today?: string,
  lapsed?: ReadonlySet<string>, kept?: ReadonlyMap<string, string>, done?: ReadonlySet<string | undefined>,
): RaceBlockChanges {
  const byId = new Map(templates.map((t) => [t.id, t]));
  if (!byId.has(TEMPO_TEMPLATE_ID) || !byId.has(RACE_TEMPLATE_ID) || !byId.has(TEST_TEMPLATE_ID)) return { update: [], add: [], remove: [] };
  const known = (id: string) => byId.has(id) || !SATURDAY_FAMILY.includes(id);
  // A run that a period put on the plan stands in for the hard one and stays that. Else the two take turns.
  const decides = (s: PlannedSession) => free(s) && s.leave?.role !== 'placed' && !kept?.has(s.id);
  const decidable = new Set(open.filter(decides).map((s) => s.id));
  const qualityCache = new Map<string, WeekQuality>();
  const qualityOf = (date: string): WeekQuality => {
    const monday = mondayOfWeek(date);
    let q = qualityCache.get(monday);
    if (!q) {
      const week = everything.filter((s) => mondayOfWeek(s.scheduledDate) === monday && s.status !== 'skipped');
      const isRun = (s: PlannedSession) => { const t = byId.get(s.templateId); return !!t && t.type !== 'strength' && t.type !== 'recovery' && templateSport(t) === 'running'; };
      // A heavy kind you chose ("Andere soort", kindChoice.ts) counts as the quality session of the week.
      q = { runs: week.filter(isRun).length, ownRuns: week.filter((s) => isRun(s) && !cameWithPeriod(s, kept?.get(s.id)) && !caughtUp(s)).length, fixed: week.some((s) => (QUALITY_TEMPLATES.has(s.templateId) || (!!s.kindFrom && isSteadyKind(s.templateId))) && !decidable.has(s.id)) };
      qualityCache.set(monday, q);
    }
    return q;
  };
  // Lead-in: the threshold run goes on the earliest run slot of the week that is free to change.
  const leadInSlot = new Map<string, string>();
  for (const s of [...open].filter(decides).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order)) {
    if (![EASY_TEMPLATE_ID, TEMPO_TEMPLATE_ID].includes(s.templateId)) continue;
    const monday = mondayOfWeek(s.scheduledDate);
    if (!leadInSlot.has(monday)) leadInSlot.set(monday, s.id);
  }
  const update = new Map<string, PlannedSession>();
  const remove: PlannedSession[] = [];
  const add: PlannedSession[] = [];
  const raceDates = new Set(blocks.filter((b) => !b.until).map((b) => b.raceDate));
  const calmStart = currentCalmStart();
  const ladderRaces = currentRaceLadder()?.races ?? [];
  const trekDays = currentRaceLadder()?.hikes?.trekDays ?? [];

  const waits = (date: string) => !!after?.some((w) => w.blockWaits && date > w.date && date <= addDays(w.date, w.days));
  const testWeeks = testWeeksOf(blocks, after);
  const isLegStrength = (s: PlannedSession) => { const t = byId.get(s.templateId); return t?.type === 'strength' && isLegHeavyTemplate(t); };
  const near = (date: string, pick: (s: PlannedSession, daysBefore: number) => boolean) => everything.some((s) => s.status !== 'skipped' && pick(s, daysBetween(s.scheduledDate, date)));
  const testSlot = oneTestPerWeek(everything, decidable, TEST_TEMPLATE_ID, [EASY_TEMPLATE_ID, TEMPO_TEMPLATE_ID], (date) => !waits(date) && !inEasyDays(date, ladderRaces), {
    isHard: (s) => SATURDAY_FAMILY.includes(s.templateId) || (s.templateId === QUIET_TEMPLATE_ID && !!s.blockQuiet),
    tired: (date) => near(date, (s, before) => (before === 1 || before === 2) && idHasRole(s.templateId, 'long', byId) || before === 1 && QUALITY_TEMPLATES.has(s.templateId)),
    clear: (date) => !near(date, (s, before) => before === -1 && idHasRole(s.templateId, 'long', byId) || Math.abs(before) < 2 && isLegStrength(s)),
  });

  for (const s of open) {
    // A race whose goal moved or went leaves the plan. One you fixed stays until you say that it may go.
    if (s.templateId === RACE_TEMPLATE_ID && !raceDates.has(s.scheduledDate)) {
      if (free(s)) remove.push(s);
      continue;
    }
    if (!decides(s)) continue;
    // A quiet Saturday run is judged as the Saturday session, so it goes back when the week has room again or
    // the block is gone.
    const asSaturday = (s.templateId === QUIET_TEMPLATE_ID || s.templateId === LADDER_SATURDAY || s.templateId === TEST_TEMPLATE_ID) && s.blockQuiet;
    // The ladder toward a race (calmStart.ts), and the days after that race: nothing hard. The lengths of the ladder
    // are derived (substitutions.ts), so nothing is stored on the row.
    const ladderWeek = raceLadderWeekOn(s.scheduledDate);
    const ramp = raceLadderRamp(s.scheduledDate);
    // A beginner with a trek: hikes come earlier and later than the phases put them.
    const slot = ladderHikeSlot(asSaturday ? HILLS_TEMPLATE_ID : s.templateId, s.scheduledDate, program, inEasyDays(s.scheduledDate, ladderRaces));
    if (isHike(slot)) {
      if (slot !== s.templateId && byId.has(slot)) {
        const { blockQuiet: _quiet, ...rest } = s;
        void _quiet;
        update.set(s.id, { ...rest, templateId: slot });
      }
      continue;
    }
    if (ladderWeek !== undefined || ramp === 'quiet' || inEasyDays(s.scheduledDate, ladderRaces)) {
      const calm = calmTemplateFor(slot);
      const to = ladderWeek !== undefined ? raceLadderTemplate(slot, ladderWeek) : SATURDAY_FAMILY.includes(slot) ? LADDER_SATURDAY : calm;
      if (to !== s.templateId && byId.has(to)) {
        const { blockQuiet: _quiet, ...rest } = s;
        void _quiet;
        update.set(s.id, to === LADDER_SATURDAY ? { ...rest, templateId: to, blockQuiet: true } : { ...rest, templateId: to });
      }
      continue;
    }
    // The calm start with a goal (calmStart.ts): first two weeks nothing hard, long run capped.
    const calmWeek = calmWeekOf(calmStart, s.scheduledDate);
    if (calmWeek !== undefined) {
      const calm = calmTemplateFor(asSaturday ? HILLS_TEMPLATE_ID : s.templateId);
      const to = calm !== s.templateId && byId.has(calm) ? calm : s.templateId;
      const cap = calmLongRunCap(to, calmWeek);
      const minutes = cap !== undefined ? Math.min(s.plannedMinutes ?? cap, cap) : s.plannedMinutes;
      if (to !== s.templateId || minutes !== s.plannedMinutes) {
        const { blockQuiet: _quiet, plannedMinutes: _minutes, ...rest } = s;
        void _quiet; void _minutes;
        update.set(s.id, { ...rest, templateId: to, ...(minutes !== undefined ? { plannedMinutes: minutes } : {}) });
      }
      continue;
    }
    const quality = byId.has(QUIET_TEMPLATE_ID) ? qualityOf(s.scheduledDate) : undefined;
    let target = templateForRaceBlock(asSaturday ? HILLS_TEMPLATE_ID : s.templateId, s.scheduledDate, waits(s.scheduledDate) ? [] : blocks, program, quality && !QUALITY_TEMPLATES.has(s.templateId) ? { ...quality, runs: quality.ownRuns ?? quality.runs } : quality, after);
    // In the lead-in only one run of the week carries the threshold work.
    if (target === TEMPO_TEMPLATE_ID && currentRaceLeadIn() && leadInKindOn(s.scheduledDate, blocks) && leadInSlot.get(mondayOfWeek(s.scheduledDate)) !== s.id) target = EASY_TEMPLATE_ID;
    if (target === TEST_TEMPLATE_ID && testSlot(s.scheduledDate) !== s.id) target = EASY_TEMPLATE_ID;
    // The hard run of the week takes the test when the easy run stands right after the long one.
    const hardAsTest = (asSaturday || SATURDAY_FAMILY.includes(s.templateId)) && !waits(s.scheduledDate) && testWeeks.has(mondayOfWeek(s.scheduledDate)) && testSlot(s.scheduledDate) === s.id;
    if (hardAsTest) target = TEST_TEMPLATE_ID;
    // The weeks after the ladder: one short hard session at most, on the place of the easy run, and no test yet.
    if (ramp === 'one') target = asSaturday || SATURDAY_FAMILY.includes(s.templateId) ? QUIET_TEMPLATE_ID : target === TEST_TEMPLATE_ID ? EASY_TEMPLATE_ID : target;
    if (target !== s.templateId && known(target)) {
      const { blockQuiet: _quiet, ...rest } = s;
      void _quiet;
      update.set(s.id, target === QUIET_TEMPLATE_ID || hardAsTest ? { ...rest, templateId: target, blockQuiet: true } : { ...rest, templateId: target });
    }
  }

  // By day, so a training between two races is short for the first of them.
  for (const b of [...blocks].sort((x, y) => x.raceDate.localeCompare(y.raceDate))) {
    const raceMinutes = plannedRaceMinutes(leadingRace(b, blocks));
    // A skipped or logged race counts as there and does not come back, and so does one you moved to another day.
    const days = new Set(blockDays(b));
    if (!b.until && ![...everything, ...add].some((s) => s.templateId === RACE_TEMPLATE_ID && (s.scheduledDate === b.raceDate || (s.movedFromDate === b.raceDate && !goalFollowed(s, blocks, everything))))) {
      add.push({ id: newId(), templateId: RACE_TEMPLATE_ID, scheduledDate: b.raceDate, weekStartDate: b.raceWeek, status: 'planned', order: 0, plannedMinutes: raceMinutes });
    }
    // Another distance or target time gives the race another length.
    for (const s of open) if (!b.until && s.templateId === RACE_TEMPLATE_ID && s.scheduledDate === b.raceDate && free(s) && s.plannedMinutes !== raceMinutes) update.set(s.id, { ...s, plannedMinutes: raceMinutes });
    // Verkenning: race on its day, nothing heavy for the legs the day before, no taper, no short day after.
    const outDays = b.priority === 'verkenning' ? 1 : 2;
    const taperFrom = b.taperStart ?? b.raceWeek;
    // With the ladder what is too heavy becomes a walk that can come back (easeAroundRaces).
    const eased = ladderRaces.some((r) => r.taper && r.date === b.raceDate) || (!!b.until && trekDays.includes(b.raceDate));
    for (const s of open) {
      if (!free(s) || s.templateId === RACE_TEMPLATE_ID) continue;
      const t = byId.get(s.templateId);
      if (!t || (t.type === 'recovery' && !(b.until && days.has(s.scheduledDate)))) continue;
      const current = update.get(s.id) ?? s;
      const before = s.scheduledDate < b.raceDate && s.scheduledDate >= addDays(b.raceDate, -outDays);
      // Race day: only the race. On the days of a trek nothing. Nothing heavy for the legs two days before (Verkenning: one).
      if (days.has(s.scheduledDate) || (before && !eased && idHasRole(current.templateId, 'before_race_out', byId))) {
        update.delete(s.id);
        remove.push(s);
        continue;
      }
      if (!hasBlock(b)) continue;
      // Taper before the race: the short version, not above that week of the calm start or your limit per training. A row that has it already stays.
      const now = byId.get(current.templateId);
      const calmWeek = calmWeekOf(calmStart, s.scheduledDate);
      const calmCap = calmWeek !== undefined ? calmLongRunCap(current.templateId, calmWeek) : undefined;
      const plain = now?.durationVariants.short && Math.min(now.durationVariants.short, calmCap ?? Infinity);
      const short = now && plain && current.plannedMinutes !== plain ? cappedMinutes(plain, now) : undefined;
      if (s.scheduledDate >= taperFrom && s.scheduledDate < b.raceDate && short && current.plannedMinutes !== short) {
        update.set(s.id, makeShort(current, short, b.raceDate));
        continue;
      }
      // The day after: the long training short.
      if (s.scheduledDate === addDays(b.raceDate, 1) && idHasRole(current.templateId, 'long', byId) && short && current.plannedMinutes !== short) update.set(s.id, makeShort(current, short, b.raceDate));
    }
  }
  easeAroundRaces(open, ladderRaces, update, remove, byId, trekDays, program);
  applyRacePrep({ open, everything: [...everything, ...add], update, remove, byId });
  shortenRecovery(open, after ?? [], update, remove, byId);
  easeLegsBeforeTop(open, blocks, update, remove, byId);
  walkBeforeTrek(open, blocks, program, update, remove, byId);
  easeGoalDays({ open, blocks, mainDay: program?.calmBefore, program, after: after ?? [], update, stored: new Map(everything.map((s) => [s.id, s])), remove, byId });
  const gone = new Set(remove.map((r) => r.id));
  // A hard run that is done or past still holds the leg day that made room for it: otherwise that goes back to a day
  // that is over, and today's training is gone.
  const openIds = new Set(open.map((s) => s.id));
  const past = everything.filter((s) => !openIds.has(s.id));
  restoreLegSwaps(open, update, byId, gone, new Set(trainingBlocks(blocks).map((b) => b.raceWeek)), past, today, lapsed);
  swapLegsBeforeHardRuns(open, update, byId, gone, past, today, done);
  return { update: [...update.values()], add, remove };
}
