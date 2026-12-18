// ASCEND — a running race as a tussendoel (secondary goal) inside the plan
// toward the main goal (production feedback: "dit is leuk om voor te
// trainen en draagt ook gewoon bij aan de GR5").
//
// The main goal (the one with the ascent ladder, engine/programLayout.ts)
// keeps deciding the phases. A race before it, with role 'secondary' (the
// default for a running goal with a distance or target time), gets a block
// of RACE_BLOCK_WEEKS weeks:
// - in those weeks the easy run becomes a tempo run (threshold blocks),
//   except in race week itself;
// - a 5 km test run in the week before the block and four weeks before the
//   race, in the easy/tempo run's place: an easy run says nothing about
//   race pace, a test does (and ASCEND asks for it, so you don't have to);
// - the race is put in the plan on its date;
// - on race day nothing else, and no hill intervals or heavy leg strength
//   in the two days before it;
// - race week is a short taper: the trainings before the race in that week
//   are their short version (volume down, intensity and frequency kept;
//   Bosquet et al. 2007; for 5-10 km a taper of about 1 to 2 weeks with the
//   hardest session 5 to 10 days before the race, which is the last tempo
//   run on the Thursday of the week before);
// - the day after, the long run (or mountain hike) is the short version;
// - the Saturday hill intervals become long intervals (4 x 4 min) in the
//   block, except block week 3, which keeps the hills with descending;
// - but a week with only three runs gets ONE quality session, the one that
//   matters most for that phase of the block (KEY_BY_BLOCK_WEEK); the other
//   becomes an easy run (Thursday) or a quiet run with strides (Saturday).
//   Two quality sessions only from four runs a week (the owner's decision,
//   docs/visie/Trainingswetenschap.md, knelpunt 9 and idea 11: with three
//   runs, a long run and heavy leg strength next to it, a second hard session
//   buys less than one more easy run). A session that is yours, logged or
//   past counts: it is the week's quality session and nothing is added to it;
// - a tempo run may not sit within 48 hours after heavy leg strength: the
//   leg day swaps with an upper body day earlier in the week. A test keeps
//   the rest of the setting "Rust voor een test" (72 hours, or 48): the leg
//   day swaps earlier only when that gives the full rest, otherwise it goes
//   to after the test (the Saturday of that week a quiet run when it would
//   otherwise follow the legs), and only when neither fits it stays close in
//   its short version (docs/beslissingen/2026-11-02-rust-voor-een-test.md).
//
// Outside a block the Saturday alternates too: every second week of the
// four-week wave "Heuvelsprints en afdalen" (hills, then controlled descending) in
// the basis and Opbouw, so the legs never go long without a descent
// stimulus (docs/onderzoek/Trainingsvormen en varianten.md). From
// Bergcapaciteit the Sunday mountain hike does the descending.
// Everything else of the main plan stays as it is. Outside a block a tempo
// run goes back to an easy run, so moving or removing the goal undoes it.
//
// Pure: no React, no IndexedDB.

import { isSteadyKind } from './kindChoice';
import type { PlanChangeProposal } from '../models/planChange';
import type { TrainingGoal } from '../models/goals';
import type { PlannedSession, SessionTemplate } from '../models/training';
import type { Program } from '../models/program';
import { addDays, daysBetween, mondayOfWeek, resolveProgramWeek } from '../utils/dates';
import { PHASE_BASIS, PHASE_OPBOUW, PHASE_ONDERHOUD, waveWeek } from './programLayout';
import { isHardRun as isHardRunTemplate, isLegHeavyTemplate, testRestHours } from './scheduler';
import { templateSport } from './sports';
import { idHasRole } from './templateRoles';
import { effectivePriority, isPlanned, goalDetailsOf, goalKindOf, goalRecoveryDays, goalTaperDays, goalPlanRole, isRaceGoal, type GoalPlanRole } from './goalLabels';
import type { GoalPriority } from '../models/goals';
import { closingRecoveryOf, isTrekClosing, recoversAfterClosing } from './goalClosingState';
import { RECOVERY_REST_DAYS } from './raceWindow';
import { calmLongRunCap, calmTemplateFor, calmWeekOf, currentCalmStart } from './calmStart';
import { RACE_LEAD_IN_MIN_RUNS, currentRaceLeadIn, leadInKindOn, type LeadInKind } from './raceLeadIn';

// Waar het label van een doel en de oude rol gelezen worden staat in goalLabels.ts.
export { goalPlanRole, isRaceGoal };
export type { GoalPlanRole };

export const RACE_BLOCK_WEEKS = 8;
const TEMPO_TEMPLATE_ID = 'tpl_tempo_run';
export const RACE_TEMPLATE_ID = 'tpl_race';
export const TEST_TEMPLATE_ID = 'tpl_test_run';
// Weeks before race week with a 5 km test: just before the block starts,
// and halfway, four weeks before the race.
// Plus a first test 20 weeks out, at the start of Opbouw in your plan, so ASCEND knows your pace (and
// what to train) long before the block.
export const TEST_WEEKS_BEFORE_RACE = [20, RACE_BLOCK_WEEKS + 1, 4];
const INTERVALS_TEMPLATE_ID = 'tpl_intervals';
const HILLS_TEMPLATE_ID = 'tpl_hill_intervals';
const HILLS_DESCENT_TEMPLATE_ID = 'tpl_hills_descent';
const SATURDAY_FAMILY = [HILLS_TEMPLATE_ID, INTERVALS_TEMPLATE_ID, HILLS_DESCENT_TEMPLATE_ID];
const DESCENT_PHASES = [PHASE_BASIS, PHASE_OPBOUW, PHASE_ONDERHOUD];
const DESCENT_BLOCK_WEEK = 3;
const EASY_TEMPLATE_ID = 'tpl_easy_run';
// The quiet run a Saturday becomes in a week with one quality session only.
const QUIET_TEMPLATE_ID = 'tpl_strides_run';
// From this many runs in a week both quality sessions stay.
const TWO_QUALITY_MIN_RUNS = 4;
const QUALITY_TEMPLATES = new Set([TEMPO_TEMPLATE_ID, TEST_TEMPLATE_ID, INTERVALS_TEMPLATE_ID, HILLS_TEMPLATE_ID, HILLS_DESCENT_TEMPLATE_ID]);
// Which slot carries the week when there is room for one quality session, by
// block week (1 to 8). Threshold work first and last (the tempo run: the
// closest to race pace for a 10 km, and the hardest session 5 to 10 days
// before the race is the Thursday of block week 8); week 3 keeps the hills
// with descending (protects the legs against muscle damage); the long
// intervals sharpen in the middle; block week 5 is the test (four weeks
// before the race), which sits on the run slot.
const KEY_BY_BLOCK_WEEK: ('run' | 'saturday')[] = ['run', 'run', 'saturday', 'saturday', 'run', 'saturday', 'run', 'run'];

export interface RaceBlock {
  goalId: string;
  name: string;
  raceDate: string;
  blockStart: string; // Monday
  raceWeek: string; // Monday of race week
  distanceKm?: number;
  targetMinutes?: number;
  // Ronde 2b (docs/beslissingen/2026-10-26-planning-met-labels.md): wat het label van het doel
  // met dit blok doet. Zonder (blokken van voor deze ronde, tests): voortop zoals altijd.
  // top: de afbouw is de wedstrijdweek. voortop: de korte afbouw van de soort (`taperStart`).
  // verkenning: geen blok en geen afbouw, alleen de wedstrijd op zijn dag.
  priority?: GoalPriority;
  // De eerste dag van de afbouw: vanaf hier tot de wedstrijd de korte versies.
  taperStart?: string;
  // Het aantal dagen na de wedstrijd zonder harde training en zonder zware beenkracht
  // (herstel van de soort, regel AFTER-GOAL in engine/weekValidator.ts).
  recoveryDays?: number;
}

// Een verkenning heeft geen blok: geen tempoloop, geen testloop, geen afbouw.
const hasBlock = (b: RaceBlock) => b.priority !== 'verkenning';
const trainingBlocks = (blocks: RaceBlock[]) => (blocks.every(hasBlock) ? blocks : blocks.filter(hasBlock));

// Every running race before the anchor gets a block that follows its label: a Top gets the
// full race week as taper, a Voortop the short taper of its kind (data/goalKinds.ts#taperDaysFor),
// a Verkenning nothing but the race on its day. The recovery after it follows the kind and the
// distance (recoveryDaysFor), never the label.
export function raceBlocks(goals: TrainingGoal[], mainGoalId: string | undefined, anchor: string | undefined, today: string): RaceBlock[] {
  return goals
    .filter((g): g is TrainingGoal & { targetDate: string } => g.status === 'active' && !!g.targetDate && g.targetDate >= today && (!anchor || g.targetDate < anchor))
    .filter((g) => isRaceGoal(g) && g.id !== mainGoalId && goalPlanRole(g, mainGoalId) !== 'main')
    .filter((g) => isPlanned(g, mainGoalId))
    .map((g) => {
      const details = goalDetailsOf(g);
      const priority = effectivePriority(g, mainGoalId);
      const raceWeek = mondayOfWeek(g.targetDate);
      // Top keeps the race week as its taper (the phase taper of the plan toward it is the program's);
      // Voortop starts its short taper that many days before the race.
      const taper = priority === 'voortop' && goalKindOf(g) ? goalTaperDays(g, 'voortop') : undefined;
      const taperStart = priority === 'verkenning' ? g.targetDate : taper !== undefined ? addDays(g.targetDate, -taper) : raceWeek;
      return {
        goalId: g.id, name: g.name, raceDate: g.targetDate, raceWeek,
        blockStart: priority === 'verkenning' ? raceWeek : addDays(raceWeek, -7 * RACE_BLOCK_WEEKS),
        distanceKm: details.distanceKm, targetMinutes: details.targetMinutes,
        priority, taperStart, recoveryDays: goalRecoveryDays(g),
      };
    });
}

// The recovery after a goal, for the week check (rule AFTER-GOAL) and the short versions below. `days` days after
// `date` without a hard training and without heavy leg strength. After a closing (Doel afsluiten, fase 2) it runs to
// the end of the recovery (`until`), with `restDays` of rest first and the noun of the goal for the message.
export interface AfterGoalWindow {
  date: string;
  days: number;
  // Rust: dag 1 tot en met deze dag alleen een hersteltraining of wandelen (engine/dayRules.ts, oorzaak recovery).
  restDays?: number;
  // Rustig: tot en met deze dag ook geen korte beenkracht (4.4 stuk 2); daarna het stuk Terug, waar die wel mag.
  calmDays?: number;
  // Wedstrijd, tocht of doel, voor de melding.
  noun?: 'wedstrijd' | 'tocht' | 'doel';
}

// The recovery after a race (rule AFTER-GOAL in engine/weekValidator.ts), kept apart from the blocks:
// a block stops existing the day after its race, but the recovery runs on for the days of its kind.
// Only goals that really were in the plan count (a Top, a Voortop, or a Verkenning you chose yourself),
// until the last recovery day has passed. A goal you closed (Doel afsluiten) with a recovery on its closing
// (goalClosingState.ts#closingRecoveryOf) gets the whole period, also the main goal and also a tocht: rest, calm and
// back until `until`. Without a closing the window stays exactly what it was.
export function afterGoalWindows(goals: TrainingGoal[], mainGoalId: string | undefined, anchor: string | undefined, today: string): AfterGoalWindow[] {
  const out: AfterGoalWindow[] = [];
  for (const g of goals) {
    const closed = closingRecoveryOf(g);
    if (closed) {
      const date = addDays(closed.from, -1);
      // Tot en met de zondag van die week: een richting of nieuw doel begint de maandag erna (directionStartAfter),
      // dus de dagen tussen until en die maandag horen bij het stuk Terug (Warden, fase 2), anders staat daar een
      // gewone lange loop zonder kap.
      const end = addDays(mondayOfWeek(closed.until), 6);
      if (end < today) continue;
      out.push({ date, days: daysBetween(date, end), restDays: RECOVERY_REST_DAYS, calmDays: daysBetween(date, closed.noHardUntil), noun: isTrekClosing(g) ? 'tocht' : isRaceGoal(g) ? 'wedstrijd' : 'doel' });
      continue;
    }
    if (!recoversAfterClosing(g) || !g.targetDate || !isRaceGoal(g) || g.id === mainGoalId || goalPlanRole(g, mainGoalId) === 'main') continue;
    if (anchor && g.targetDate >= anchor) continue;
    if (!isPlanned(g, mainGoalId)) continue;
    const days = goalRecoveryDays(g);
    if (days > 0 && g.targetDate >= addDays(today, -days)) out.push({ date: g.targetDate, days });
  }
  return out;
}

// The short versions after a closing (Doel afsluiten 4.4, rustig en terug): from the day after the rest to the end of
// the recovery every training of the system in its short version, the same way as the taper before a race below
// (`taperStart`). The rest days themselves are the week check's (rule AFTER-GOAL, dayRules cause recovery).
function recoveryShort(s: PlannedSession, current: PlannedSession, windows: readonly AfterGoalWindow[]): boolean {
  return windows.some((w) => {
    if (w.restDays === undefined) return false;
    const d = daysBetween(w.date, s.scheduledDate);
    return d > w.restDays && d <= w.days;
  }) && current.status === 'planned';
}

// What a week looks like for the quality rule: how many runs it has (all of
// them: logged, past, skipped ones left out) and whether a quality session of
// it is already beyond the block's reach (logged, past, or yours).
export interface WeekQuality {
  runs: number;
  fixed: boolean;
}

// Which of the two quality slots of a block week keeps its quality session:
// both from four runs; with fewer, only the key one, and none when a fixed
// quality session already stands in the week. Without week information (or
// outside a block) the old behaviour: both.
function qualitySlots(date: string, blocks: RaceBlock[], quality?: WeekQuality): { run: boolean; saturday: boolean } {
  const block = blocks.find((b) => date >= b.blockStart && date < b.raceWeek);
  if (!block || !quality || quality.runs >= TWO_QUALITY_MIN_RUNS) return { run: true, saturday: true };
  if (quality.fixed) return { run: false, saturday: false };
  const blockWeek = Math.floor(daysBetween(block.blockStart, mondayOfWeek(date)) / 7);
  const key = KEY_BY_BLOCK_WEEK[blockWeek] ?? 'run';
  return { run: key === 'run', saturday: key === 'saturday' };
}

// The aanloop (engine/raceLeadIn.ts): what kind of week this is before the block, only with your Akkoord (the register)
// and only in a week with enough runs. Outside it nothing changes.
function leadInWeek(date: string, blocks: RaceBlock[], quality?: WeekQuality): LeadInKind | undefined {
  if (quality && quality.runs < RACE_LEAD_IN_MIN_RUNS) return undefined;
  return leadInKindOn(date, blocks);
}

// Which template a planned session should be on this date: the easy run
// becomes a tempo run inside a block (not in race week, and in a week with
// three runs only when it is the key session), and back outside. A test week
// stays a test week: the test is the measuring point, never traded away.
export function templateForRaceBlock(templateId: string, date: string, allBlocks: RaceBlock[], program?: Program | null, quality?: WeekQuality): string {
  const blocks = trainingBlocks(allBlocks);
  if (SATURDAY_FAMILY.includes(templateId)) return saturdayTemplate(date, blocks, program, quality);
  if (![EASY_TEMPLATE_ID, TEMPO_TEMPLATE_ID, TEST_TEMPLATE_ID].includes(templateId)) return templateId;
  const week = mondayOfWeek(date);
  if (blocks.some((b) => TEST_WEEKS_BEFORE_RACE.some((n) => week === addDays(b.raceWeek, -7 * n)))) return TEST_TEMPLATE_ID;
  if (!blocks.some((b) => date >= b.blockStart && date < b.raceWeek)) {
    // The aanloop: two weeks of threshold work in the one quality slot of the week; yours stays the week's quality session.
    return leadInWeek(date, blocks, quality) === 'drempel' && !quality?.fixed ? TEMPO_TEMPLATE_ID : EASY_TEMPLATE_ID;
  }
  return qualitySlots(date, blocks, quality).run ? TEMPO_TEMPLATE_ID : EASY_TEMPLATE_ID;
}

// The Saturday quality session: intervals in a race block (hills with
// descending in its third week), otherwise hills, with descending in weeks
// 2 and 4 of the wave in the basis and Opbouw. In a block week that has room
// for one quality session only and where Saturday is not the key one: a quiet
// run with strides.
export function saturdayTemplate(date: string, allBlocks: RaceBlock[], program?: Program | null, quality?: WeekQuality): string {
  const blocks = trainingBlocks(allBlocks);
  const week = mondayOfWeek(date);
  const block = blocks.find((b) => date >= b.blockStart && date < b.raceWeek);
  if (block) {
    if (!qualitySlots(date, blocks, quality).saturday) return QUIET_TEMPLATE_ID;
    return Math.floor(daysBetween(block.blockStart, week) / 7) + 1 === DESCENT_BLOCK_WEEK ? HILLS_DESCENT_TEMPLATE_ID : INTERVALS_TEMPLATE_ID;
  }
  // The aanloop has one quality session a week: the Saturday is the hills in the hills week, otherwise a quiet run.
  const lead = leadInWeek(date, blocks, quality);
  if (lead && (lead !== 'heuvels' || quality?.fixed)) return QUIET_TEMPLATE_ID;
  const position = program ? resolveProgramWeek(program, date) : null;
  if (position && DESCENT_PHASES.includes(position.phase.id) && waveWeek(position) % 2 === 0) return HILLS_DESCENT_TEMPLATE_ID;
  return HILLS_TEMPLATE_ID;
}

// Test runs the weekly prescription took out (it used to count them as
// "not part of the composition of this week": production feedback, the 5 km
// test of 29 October and both later tests were skipped without anyone asking).
// They go back to planned, once, as long as they are still ahead and
// unlogged. A test you skipped yourself afterwards carries your lock and
// stays skipped. A race is not revived: applyRaceBlocks adds a fresh one itself.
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

// What the race block may move, swap, shorten or retemplate: a session the
// system planned and nobody fixed in place. Not one you moved, and not one an
// accepted proposal moved or showed (PlannedSession.lock).
const free = (s: PlannedSession) => s.status === 'planned' && !s.lock;
// A tempo run or test that still happens, wherever it is now: the legs keep
// their distance from it, also when you moved it.
const isHardRun = (s: PlannedSession) => s.status !== 'skipped' && (s.templateId === TEMPO_TEMPLATE_ID || s.templateId === TEST_TEMPLATE_ID);

export interface RaceBlockChanges {
  update: PlannedSession[];
  add: PlannedSession[];
  remove: PlannedSession[];
}

// Applied to the planned sessions that are still open (from today on, not
// logged, not skipped). Idempotent: a second run changes nothing.
export function applyRaceBlocks(
  open: PlannedSession[],
  blocks: RaceBlock[],
  templates: SessionTemplate[],
  newId: () => string,
  program?: Program | null,
  // Every planned session, also the logged, past and skipped ones: the runs
  // of a week are counted over all of them. Without it, over `open`.
  all?: PlannedSession[],
  // The recovery after goals (afterGoalWindows): after a closing the short versions until its end.
  after?: readonly AfterGoalWindow[],
): RaceBlockChanges {
  const byId = new Map(templates.map((t) => [t.id, t]));
  if (!byId.has(TEMPO_TEMPLATE_ID) || !byId.has(RACE_TEMPLATE_ID) || !byId.has(TEST_TEMPLATE_ID)) return { update: [], add: [], remove: [] };
  const known = (id: string) => byId.has(id) || !SATURDAY_FAMILY.includes(id);
  const everything = all ?? open;
  const decidable = new Set(open.filter(free).map((s) => s.id));
  const qualityCache = new Map<string, WeekQuality>();
  const qualityOf = (date: string): WeekQuality => {
    const monday = mondayOfWeek(date);
    let q = qualityCache.get(monday);
    if (!q) {
      const week = everything.filter((s) => mondayOfWeek(s.scheduledDate) === monday && s.status !== 'skipped');
      const isRun = (s: PlannedSession) => { const t = byId.get(s.templateId); return !!t && t.type !== 'strength' && t.type !== 'recovery' && templateSport(t) === 'running'; };
      // Een stevige soort die jij koos (Andere soort, engine/kindChoice.ts) telt als de stevige training van de week,
      // ook een Fartlek of Progressieve duurloop: het blok zet er geen tweede naast.
      q = { runs: week.filter(isRun).length, fixed: week.some((s) => (QUALITY_TEMPLATES.has(s.templateId) || (!!s.kindFrom && isSteadyKind(s.templateId))) && !decidable.has(s.id)) };
      qualityCache.set(monday, q);
    }
    return q;
  };
  // The aanloop has one threshold run a week: the earliest run slot of the week that is free to change.
  const leadInSlot = new Map<string, string>();
  for (const s of [...open].filter(free).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.order - b.order)) {
    if (![EASY_TEMPLATE_ID, TEMPO_TEMPLATE_ID].includes(s.templateId)) continue;
    const monday = mondayOfWeek(s.scheduledDate);
    if (!leadInSlot.has(monday)) leadInSlot.set(monday, s.id);
  }
  const update = new Map<string, PlannedSession>();
  const remove: PlannedSession[] = [];
  const add: PlannedSession[] = [];
  const raceDates = new Set(blocks.map((b) => b.raceDate));
  const calmStart = currentCalmStart();

  for (const s of open) {
    // A race whose goal moved or went: out of the plan.
    if (s.templateId === RACE_TEMPLATE_ID && !raceDates.has(s.scheduledDate)) {
      remove.push(s);
      continue;
    }
    if (!free(s)) continue;
    // A quiet Saturday run stands in for the Saturday session: it is judged as
    // that one, so it goes back to hills, intervals or hills with descending
    // when the week has room again or the block is gone.
    const asSaturday = s.templateId === QUIET_TEMPLATE_ID && s.blockQuiet;
    // De rustige instap met een doel (engine/calmStart.ts): de eerste twee weken niets hards, de lange duurloop begrensd.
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
    let target = templateForRaceBlock(asSaturday ? HILLS_TEMPLATE_ID : s.templateId, s.scheduledDate, blocks, program, byId.has(QUIET_TEMPLATE_ID) ? qualityOf(s.scheduledDate) : undefined);
    // In the aanloop only one run of the week carries the threshold work.
    if (target === TEMPO_TEMPLATE_ID && currentRaceLeadIn() && leadInKindOn(s.scheduledDate, blocks) && leadInSlot.get(mondayOfWeek(s.scheduledDate)) !== s.id) target = EASY_TEMPLATE_ID;
    if (target !== s.templateId && known(target)) {
      const { blockQuiet: _quiet, ...rest } = s;
      void _quiet;
      update.set(s.id, target === QUIET_TEMPLATE_ID ? { ...rest, templateId: target, blockQuiet: true } : { ...rest, templateId: target });
    }
  }

  for (const b of blocks) {
    const raceMinutes = b.targetMinutes ?? (b.distanceKm ? Math.round(b.distanceKm * 6) : 60);
    // Also a skipped race (you let it go) or a logged one counts as there: it does not come back.
    if (!everything.some((s) => s.templateId === RACE_TEMPLATE_ID && s.scheduledDate === b.raceDate)) {
      add.push({ id: newId(), templateId: RACE_TEMPLATE_ID, scheduledDate: b.raceDate, weekStartDate: b.raceWeek, status: 'planned', order: 0, plannedMinutes: raceMinutes });
    }
    // A Verkenning (take part as a training): the race on its day, the day before nothing heavy for
    // the legs, no taper and no short day after (the recovery rule of the week check covers that).
    const exploring = b.priority === 'verkenning';
    const outDays = exploring ? 1 : 2;
    const taperFrom = b.taperStart ?? b.raceWeek;
    for (const s of open) {
      if (!free(s) || s.templateId === RACE_TEMPLATE_ID) continue;
      const t = byId.get(s.templateId);
      if (!t || t.type === 'recovery') continue;
      const current = update.get(s.id) ?? s;
      const before = s.scheduledDate < b.raceDate && s.scheduledDate >= addDays(b.raceDate, -outDays);
      // Race day itself: only the race. Two days before (a Verkenning: the day before): nothing heavy for the legs.
      if (s.scheduledDate === b.raceDate || (before && idHasRole(current.templateId, 'before_race_out', byId))) {
        update.delete(s.id);
        remove.push(s);
        continue;
      }
      if (exploring) continue;
      // The taper before the race (race week for a Top, the short taper of its kind for a Voortop): the short version.
      // In de rustige instap nooit boven de grens van die week (I-242, Warden M3).
      const plainShort = byId.get(current.templateId)?.durationVariants.short;
      const calmWeek = calmWeekOf(calmStart, s.scheduledDate);
      const calmCap = calmWeek !== undefined ? calmLongRunCap(current.templateId, calmWeek) : undefined;
      const short = plainShort !== undefined && calmCap !== undefined ? Math.min(plainShort, calmCap) : plainShort;
      if (s.scheduledDate >= taperFrom && s.scheduledDate < b.raceDate && short && current.plannedMinutes !== short) {
        update.set(s.id, { ...current, plannedMinutes: short });
        continue;
      }
      // The day after: the long training short.
      if (s.scheduledDate === addDays(b.raceDate, 1) && idHasRole(current.templateId, 'long', byId) && short && current.plannedMinutes !== short) {
        update.set(s.id, { ...current, plannedMinutes: short });
      }
    }
  }
  const closings = (after ?? []).filter((w) => w.restDays !== undefined);
  if (closings.length > 0) {
    const removed = new Set(remove.map((r) => r.id));
    for (const s of open) {
      if (!free(s) || removed.has(s.id) || s.templateId === RACE_TEMPLATE_ID) continue;
      const current = update.get(s.id) ?? s;
      const t = byId.get(current.templateId);
      const short = t?.durationVariants.short;
      if (!t || t.type === 'recovery' || !short || !recoveryShort(s, current, closings)) continue;
      if (current.plannedMinutes === undefined || current.plannedMinutes > short) update.set(s.id, { ...current, plannedMinutes: short });
    }
  }
  const gone = new Set(remove.map((r) => r.id));
  restoreLegSwaps(open, update, byId, gone, new Set(trainingBlocks(blocks).map((b) => b.raceWeek)));
  swapLegsBeforeHardRuns(open, update, byId, gone);
  return { update: [...update.values()], add, remove };
}

// A tempo run or test too soon after heavy leg strength: the leg day swaps
// with an upper body day earlier in the same week, far enough before the
// run. In a test week the leg day is also the short version (72 hours is
// rarely possible in a full week). Applied to the sessions as they will be.
// A swap made for a run that has since moved or gone: back to the day it had.
// Only while the session is still where the swap put it and you did not move
// it yourself. When you or an accepted proposal fixed either one in place,
// the week is yours: nothing goes back, the markers go.
function restoreLegSwaps(open: PlannedSession[], update: Map<string, PlannedSession>, byId: Map<string, SessionTemplate>, removed: Set<string>, raceWeeks: Set<string>): void {
  const now = () => open.filter((s) => !removed.has(s.id)).map((s) => update.get(s.id) ?? s);
  const sessions = now();
  const runs = sessions.filter(isHardRun);
  const marked = sessions.filter((s) => s.raceBlock);

  // Swaps made before sessions carried a marker: leg strength in its short
  // version, a day before the upper body day of the same week, in a week
  // with nothing for it to keep its distance from, goes back.
  const isStrength = (s: PlannedSession, legs: boolean) => { const t = byId.get(s.templateId); return !!t && t.type === 'strength' && isLegHeavyTemplate(t) === legs; };
  // (Not one a tocht shortened: that carries the tocht's mark with `shortened`,
  // engine/weekValidator.ts. A session a holiday only moved takes part.)
  for (const legs of sessions.filter((s) => !s.raceBlock && !s.leave?.shortened && free(s) && isStrength(s, true))) {
    const short = byId.get(legs.templateId)?.durationVariants.short;
    // Race week has short versions of its own (the taper).
    if (!short || legs.plannedMinutes !== short || raceWeeks.has(legs.weekStartDate)) continue;
    const partner = sessions
      .filter((s) => !s.raceBlock && free(s) && s.weekStartDate === legs.weekStartDate && s.scheduledDate > legs.scheduledDate && isStrength(s, false))
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
    if (!partner) continue;
    const needed = runs.some((r) => { const d = daysBetween(partner.scheduledDate, r.scheduledDate); return d >= 0 && d < needFor(r); });
    if (needed) continue;
    // In the week before a test or race the week check makes the leg day short for fresh legs (rule TEST-FRESH);
    // that looks the same as an old swap. Putting it back full and later would undo that, and the week check would
    // make it short again: the two took turns on every run (backlog, 5 November). There it stays as it is.
    if (beforeTestOrRace(legs, partner, sessions, byId)) continue;
    const { plannedMinutes: _short, ...rest } = legs;
    void _short;
    update.set(legs.id, { ...rest, scheduledDate: partner.scheduledDate, weekStartDate: mondayOfWeek(partner.scheduledDate) });
    update.set(partner.id, { ...partner, scheduledDate: legs.scheduledDate, weekStartDate: mondayOfWeek(legs.scheduledDate) });
  }
  for (const legs of marked.filter((s) => s.raceBlock!.pair === s.id)) {
    const members = marked.filter((s) => s.raceBlock!.pair === legs.id);
    if (members.some((m) => m.lock)) {
      for (const m of members) {
        const { raceBlock: _drop, ...rest } = m;
        void _drop;
        update.set(m.id, rest);
      }
      continue;
    }
    const from = legs.raceBlock!.from;
    const needed = runs.some((r) => {
      const d = daysBetween(from, r.scheduledDate);
      return d >= 0 && d < needFor(r);
    });
    if (needed) continue;
    for (const m of marked.filter((s) => s.raceBlock!.pair === legs.id)) {
      const mark = m.raceBlock!;
      const { raceBlock: _drop, ...rest } = m;
      void _drop;
      const restored: PlannedSession = m.status === 'planned' && m.scheduledDate === mark.to
        ? { ...rest, scheduledDate: mark.from, weekStartDate: mondayOfWeek(mark.from) }
        : rest;
      if (mark.short && restored.plannedMinutes !== undefined && m.status === 'planned' && m.scheduledDate === mark.to) delete restored.plannedMinutes;
      update.set(m.id, restored);
    }
  }
}

// How far before a test or race a leg day counts for its fresh legs: the same 7 days as
// engine/scheduler.ts#findHeavyConflicts looks back for TEST-FRESH.
const FRESH_LEGS_DAYS = 7;
// A test or race (by role) after the leg day and at most FRESH_LEGS_DAYS after the day it would go back to.
function beforeTestOrRace(legs: PlannedSession, backTo: PlannedSession, sessions: PlannedSession[], byId: Map<string, SessionTemplate>): boolean {
  return sessions.some((s) => {
    if (s.status === 'skipped' || !(idHasRole(s.templateId, 'test', byId) || idHasRole(s.templateId, 'race', byId))) return false;
    return daysBetween(legs.scheduledDate, s.scheduledDate) >= 1 && daysBetween(backTo.scheduledDate, s.scheduledDate) <= FRESH_LEGS_DAYS;
  });
}

// The days a hard run keeps from heavy leg strength before it: 2 for a tempo run (48 hours), and for a test the rest
// of the setting "Rust voor een test" (3 days for 72 hours, 2 for 48).
const needFor = (run: PlannedSession) => (run.templateId === TEST_TEMPLATE_ID ? testRestHours() / 24 : 2);

function swapLegsBeforeHardRuns(open: PlannedSession[], update: Map<string, PlannedSession>, byId: Map<string, SessionTemplate>, removed: Set<string>): void {
  const now = () => open.filter((s) => !removed.has(s.id) && free(s)).map((s) => update.get(s.id) ?? s);
  const all = () => open.filter((s) => !removed.has(s.id)).map((s) => update.get(s.id) ?? s);
  const runs = all().filter(isHardRun);
  const isLegs = (s: PlannedSession) => { const t = byId.get(s.templateId); return !!t && t.type === 'strength' && isLegHeavyTemplate(t); };
  const isUpper = (s: PlannedSession) => byId.get(s.templateId)?.type === 'strength' && !isLegs(s);
  // Heavy for the legs or a hard run (hills, intervals, tempo, the long run, a hike): what leg strength keeps 48 hours from.
  const heavyNeighbour = (s: PlannedSession) => { const t = byId.get(s.templateId); return !!t && t.type !== 'strength' && t.type !== 'recovery' && (isLegHeavyTemplate(t) || isHardRunTemplate(t)); };
  for (const run of runs) {
    const need = needFor(run);
    const isTest = run.templateId === TEST_TEMPLATE_ID;
    for (const legs of now().filter((s) => isLegs(s) && daysBetween(s.scheduledDate, run.scheduledDate) >= 0 && daysBetween(s.scheduledDate, run.scheduledDate) < need)) {
      const partner = now()
        .filter((s) => s.weekStartDate === legs.weekStartDate && s.scheduledDate < legs.scheduledDate && isUpper(s))
        .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
      const pair = legs.raceBlock?.pair ?? legs.id;
      const from = legs.raceBlock?.from ?? legs.scheduledDate;
      // A test: the swap earlier only when it gives the full rest; otherwise first a day after the test.
      if (isTest && !(partner && daysBetween(partner.scheduledDate, run.scheduledDate) >= need) && placeAfterTest(legs, run, pair, from)) continue;
      let moved = legs;
      if (partner) {
        moved = { ...legs, scheduledDate: partner.scheduledDate, raceBlock: { pair, from, to: partner.scheduledDate, short: legs.raceBlock?.short } };
        update.set(partner.id, { ...partner, scheduledDate: legs.scheduledDate, raceBlock: { pair, from: partner.raceBlock?.from ?? partner.scheduledDate, to: legs.scheduledDate } });
        update.set(legs.id, moved);
      }
      const short = byId.get(legs.templateId)?.durationVariants.short;
      if (daysBetween(moved.scheduledDate, run.scheduledDate) < need && short && moved.plannedMinutes !== short) {
        update.set(legs.id, { ...moved, plannedMinutes: short, raceBlock: moved.raceBlock ? { ...moved.raceBlock, short: true } : { pair: legs.id, from: legs.scheduledDate, to: legs.scheduledDate, short: true } });
      }
    }
  }

  // A leg day that already went to after a test keeps its quiet Saturday on every run (the first loop of
  // applyRaceBlocks puts the Saturday back first), so a second run changes nothing.
  for (const legs of now().filter((s) => isLegs(s) && s.raceBlock && s.raceBlock.to > s.raceBlock.from && runs.some((r) => r.templateId === TEST_TEMPLATE_ID && r.weekStartDate === s.weekStartDate && r.scheduledDate < s.scheduledDate))) {
    const next = now().find((o) => o.scheduledDate === addDays(legs.scheduledDate, 1) && SATURDAY_FAMILY.includes(o.templateId));
    if (!next || !byId.has(QUIET_TEMPLATE_ID)) continue;
    const stored = open.find((o) => o.id === next.id);
    if (stored?.templateId === QUIET_TEMPLATE_ID && stored.blockQuiet) { update.delete(next.id); continue; }
    const { blockQuiet: _q, ...rest } = next;
    void _q;
    update.set(next.id, { ...rest, templateId: QUIET_TEMPLATE_ID, blockQuiet: true });
  }

  // Leg strength to a day after the test in the same week: a free day or one with an upper body day of the race
  // block's own (they swap). Never the day of the test (only with "Zware dingen op één dag", not decided here),
  // never next to another heavy day or hard run; a Saturday session of the system right after it becomes the quiet
  // run (blockQuiet, so it comes back when the test or the block goes). A day that needs no such change goes first.
  function placeAfterTest(legs: PlannedSession, test: PlannedSession, pair: string, from: string): boolean {
    const week = all().filter((s) => s.id !== legs.id && s.weekStartDate === legs.weekStartDate && s.status !== 'skipped');
    const sunday = addDays(legs.weekStartDate, 6);
    const options: { day: string; partner?: PlannedSession; quiet?: PlannedSession }[] = [];
    for (let d = addDays(test.scheduledDate, 1); d <= sunday; d = addDays(d, 1)) {
      const there = week.filter((s) => s.scheduledDate === d && byId.get(s.templateId)?.type !== 'recovery');
      if (there.length > 1 || (there.length === 1 && !(isUpper(there[0]) && free(there[0])))) continue;
      const near = (day: string) => all().filter((s) => s.id !== legs.id && s.status !== 'skipped' && s.scheduledDate === day);
      if (near(addDays(d, -1)).some((s) => s.id !== test.id && (heavyNeighbour(s) || isLegs(s)))) continue;
      const after = near(addDays(d, 1)).filter((s) => heavyNeighbour(s) || isLegs(s));
      if (after.length === 0) { options.push({ day: d, partner: there[0] }); continue; }
      const quietable = after.length === 1 && free(after[0]) && SATURDAY_FAMILY.includes(after[0].templateId) && byId.has(QUIET_TEMPLATE_ID);
      if (quietable) options.push({ day: d, partner: there[0], quiet: after[0] });
    }
    const pick = options.find((o) => !o.quiet) ?? options[0];
    if (!pick) return false;
    if (pick.partner) update.set(pick.partner.id, { ...pick.partner, scheduledDate: legs.scheduledDate, raceBlock: { pair, from: pick.partner.raceBlock?.from ?? pick.partner.scheduledDate, to: legs.scheduledDate } });
    const { plannedMinutes: _short, ...whole } = legs;
    void _short;
    const keep = legs.raceBlock?.short ? whole : legs;
    update.set(legs.id, { ...keep, scheduledDate: pick.day, raceBlock: { pair, from, to: pick.day } });
    if (pick.quiet) {
      const { blockQuiet: _q, ...rest } = pick.quiet;
      void _q;
      update.set(pick.quiet.id, { ...rest, templateId: QUIET_TEMPLATE_ID, blockQuiet: true });
    }
    return true;
  }
}
