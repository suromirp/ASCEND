import { withFreshnessProgram, withHardSameDay, withLegFactor, withLongRunThenLegs, withTestRestHours, withWeekendBlock } from '../../engine/planning/scheduler';
import type { Program, TrekDay } from '../../models/program';
import type { SessionTemplate, PlannedSession, SessionLog } from '../../models/training';
import type { TrainingGoal, GoalMilestone } from '../../models/goals';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { repairAuditItems } from '../../engine/forge/program/repairAudit';
import { addDays, daysBetween, formatDateNL, isoWeekday, mondayOfWeek, resolveProgramWeek, todayISO, weekdayInTextNL } from '../../utils/dates';
import { activeSwaps, directionSwaps, layoutPhases, patternForWeek, patternSlotOf, PHASE_WAVE, planEndDay, programEndDate, templateForPhase, type PatternSwap, type PhaseLengthOverrides } from '../../engine/planning/programLayout';
import { phaseDay, phaseTrek, phaseTrekPack } from '../../engine/planning/trekPhases';
import { routeOfPlan } from '../../engine/planning/trekRoute';
import { planDirection } from '../../engine/goals/direction';
import { wavesConsentSpent } from '../../engine/goals/noGoalWaves';
import { withCountingSports } from '../../engine/history/sportTemplate';
import { parseKindAmounts } from '../../engine/history/kindAmount';
import { programDirection } from '../../engine/goals/directionPlan';
import { BEGINNER_WEEKS, isBeginnerStart, resolveBeginnerBuild } from '../../engine/planning/beginnerStart';
import { resolveWaveSettings } from '../../engine/planning/waves';
import { countOptions } from '../../engine/week/yourWeek';
import { DEFAULT_ENABLED_SPORTS, isSportEnabled, isTemplatePlannable, parseWeekShape, weeklyPatternTemplates } from '../../engine/history/sports';
import { arrangeWeekForRestDay } from '../../engine/week/restDay';
import { lockLevel, type Finding } from '../../engine/week/weekValidator';
import { describeRepair, visibleRepair } from '../../engine/week/weekRepair';
import { patternDays, planPass } from '../../engine/planning/planPass';
import { weeksYouLeft } from '../../engine/planning/yourMoves';
import { resolveVariantDuration, withDurationScope, withFixedMinutesOf, type DurationScope } from '../../engine/planning/substitutions';
import { fixedRaceDays } from '../../engine/running/fixedRaceRows';
import { EASY_TEMPLATE_ID, RACE_TEMPLATE_ID, raceBlocks, blockDays, revivePrescriptionRemovedTests } from '../../engine/running/raceBlock';
import { aroundGoalLines } from '../../engine/running/aroundGoalLines';
import { afterGoalWindows } from '../../engine/running/afterGoalWindows';
import { dayRules } from '../../engine/week/dayRules';
import { withoutEase } from '../../engine/running/ladderRaceDays';
import { strayTrekRows } from '../../engine/week/leaveStrays';
import { rollingCutoff, rowsPastRollingEnd } from '../../engine/planning/rollingEnd';
import { REPLACED_ROWS_ARCHIVE_KEY, readReplacedArchive, replacedByPlanRows, replacedNoticeLine, withArchived } from '../../engine/forge/program/replacedRows';
import { openDraftId } from '../../engine/history/sessionStatus';
import { readSession } from '../../utils/forgeSessionStore';
import { relayoutForRestDay } from '../../engine/week/restDayProposal';
import { programPackTarget } from '../../engine/goals/gr5Profile';
import { makeId } from '../../utils/id';
import { goalsAsStored } from '../../engine/goals/goalsAfter';
import { mainGoal } from '../../engine/goals/mainGoal';
import { idHasRole, isGymStrengthTemplate } from '../../engine/planning/templateRoles';
import { withQuietDays } from '../../engine/running/calmBeforeMain';
import { agreedRunBuild } from '../../engine/running/runGrowth';
import { plansHikes } from '../../engine/forge/muscles/mountainMuscles';
import { pinGoalWithoutDate } from '../../engine/goals/wishGoal';
import { SettingsRepo, type AppSettings } from '../settings/databaseSettings';
import { TrainingGoalsRepo, GoalMilestonesRepo, SessionLogsRepo, ProgramsRepo, PlannedSessionsRepo, SessionTemplatesRepo, PlanChangeProposalsRepo, MetaRepo, GoalEngineConfigRepo, replacePlannedSessions, withDerivedWeek } from './databaseRepos';
import { effectiveTimeBudget } from '../../engine/week/timeBudget';
import { openDaysWith, withOpenDays, type OpenDays } from '../../engine/week/openDays';
import { syncPackMilestone } from './packMilestoneSync';
import { withoutEmptyMove } from '../../engine/planning/emptyMove';
import { madeOnOpenDays } from '../../engine/planning/adaptiveReplanner';
import { placementStartDate, resolveEveningBefore } from '../../engine/today/eveningBefore';

interface PatternContext {
  pattern: SessionTemplate[];
  swaps: PatternSwap[];
  // The end of the plan: nothing is planned on or after it.
  anchor: string | undefined;
  // The day the phases are counted back to. The end after a closed goal is no goal, so this can differ from `anchor`.
  layoutAnchor: string | undefined;
  // The plan runs on after that day: a trek that is not the main goal.
  runsOn: boolean;
  overrides: PhaseLengthOverrides | undefined;
  // In kg, the target of the main goal.
  packTarget: number | undefined;
  // The next running race of a goal with priority `top` or `voortop`.
  runBuild: Program['runBuild'];
  // What the route of your trek asks of the hikes, with your Akkoord.
  trekDay: TrekDay | undefined;
  // No goal: neutral waves, and the direction when you chose one.
  free: boolean;
  waveStart: string | undefined;
  beginnerWeeks: number;
  wave: { length: number; light: boolean } | undefined;
  direction: Program['direction'];
}

// As long as the build-up of a beginner looks back: every long training grows from the ones before it, so a trek that
// was forgotten sooner would lengthen the plan by itself.
const TREK_DAYS_KEPT = 400;

// The hikes read their pack ladder from the program, so the target of the main goal travels with it. Without a target
// the field goes.
export function withPackTarget(program: Program, kg: number | undefined, runBuild?: Program['runBuild'], direction?: Program['direction'], trekDays?: string[], planEnd?: string, trekDay?: TrekDay): Program {
  const { packTargetKg: _old, runBuild: _oldBuild, direction: _oldDirection, trekDays: _oldDays, planEnd: _oldEnd, trekDay: _oldDay, ...rest } = program;
  void _old;
  void _oldBuild;
  void _oldDirection;
  void _oldDays;
  void _oldEnd;
  void _oldDay;
  return { ...rest, ...(kg === undefined ? {} : { packTargetKg: kg }), ...(runBuild ? { runBuild } : {}), ...(direction ? { direction } : {}), ...(trekDays?.length ? { trekDays } : {}), ...(planEnd ? { planEnd } : {}), ...(trekDay ? { trekDay } : {}) };
}

export async function patternContext(
  templates: SessionTemplate[],
  selectPattern?: (templates: SessionTemplate[]) => SessionTemplate[],
  given?: { settings: AppSettings; goals: TrainingGoal[]; milestones: GoalMilestone[]; logs?: SessionLog[] },
  // The plan as it is now: one that does not run in waves yet stays that way until "Akkoord".
  current?: Pick<Program, 'phases'> | null,
): Promise<PatternContext> {
  const [settings, goals, milestones] = given ? [given.settings, given.goals, given.milestones] : await Promise.all([SettingsRepo.get(), TrainingGoalsRepo.getAll(), GoalMilestonesRepo.getAll()]);
  const enabledSports = { ...DEFAULT_ENABLED_SPORTS, ...settings.enabledSports };
  const pattern = arrangeWeekForRestDay(selectPattern ? selectPattern(templates) : weeklyPatternTemplates(templates, { ...settings, enabledSports }), templates, settings.restDay, parseWeekShape(settings.weekShape)?.allowed);
  // The plan ends on the day of the main goal, also when that day is here or past.
  const anchor = planEndDay(goals, milestones, todayISO(), settings.afterMainGoal, settings);
  const layout = phaseDay(goals, milestones, todayISO(), settings);
  const layoutAnchor = layout?.day;
  // Without a goal the waves are neutral: no mountain hike, no walking day, no pack.
  const plan = planDirection(settings, goals, new Set(milestones.map((m) => m.goalId)), todayISO(), layoutAnchor, current);
  const byId = new Map(templates.map((t) => [t.id, t]));
  const logs = plan.direction ? (given?.logs ?? await SessionLogsRepo.getAll()) : [];
  // A beginner gets weeks without hard training from the start of the direction.
  const beginner = !!plan.direction && isBeginnerStart(settings.beginnerStart, logs, plan.waveStart);
  // Walking and jogging only in the lightest build: without "Akkoord" a start that is under way stays as it was.
  const freeSwaps = directionSwaps(plan.direction, beginner, resolveBeginnerBuild(settings.beginnerBuild) === 'licht').filter((s) => { const to = byId.get(s.to); return !!to && isTemplatePlannable(to, enabledSports); });
  // The minutes of the direction spread over the week, counted with the swaps of that direction in the pattern.
  const direction = plan.direction
    ? programDirection({
        id: plan.direction.id, settings, logs, today: todayISO(),
        pattern: patternForWeek(pattern, templates, freeSwaps, PHASE_WAVE).map((s) => s.template),
        countOptions: countOptions(settings, templates, undefined),
      })
    : undefined;
  const route = routeOfPlan(goals, milestones, settings);
  return {
    pattern,
    // A hike only replaces a session when the pattern of the caller would plan it too. Hike templates have no weekday
    // of their own, so the probe gives them one.
    swaps: plan.free
      ? freeSwaps
      : activeSwaps(templates, { longSundaySession: settings.longSundaySession, hikeGoal: plansHikes(goals, milestones, settings), trekDays: route.trekDay?.days }, (t) => isTemplatePlannable(t, enabledSports) && (!selectPattern || selectPattern([{ ...t, defaultDayOfWeek: 7 }]).length > 0)),
    anchor,
    layoutAnchor,
    runsOn: layout?.runsOn ?? false,
    free: plan.free,
    waveStart: plan.waveStart,
    beginnerWeeks: beginner ? BEGINNER_WEEKS : 0,
    // The direction `easy` has no wave, so it has no light week.
    wave: plan.direction ? (plan.direction.id === 'easy' ? { length: 4, light: false } : { length: resolveWaveSettings(settings.waves).length, light: resolveWaveSettings(settings.waves).lightWeek }) : undefined,
    direction,
    overrides: settings.programPhaseOverrides,
    trekDay: route.trekDay,
    packTarget: route.packKg ?? programPackTarget(goals, milestones) ?? phaseTrekPack(phaseTrek(goals, milestones, settings)),
    runBuild: agreedRunBuild(goals, mainGoal(goals, new Set(milestones.map((m) => m.goalId)))?.id, todayISO(), settings),
  };
}

// The weekly pattern laid over every program week, from `from` on and before `until`: the goal day itself stays free.
export function patternSessions(
  program: Program,
  templates: SessionTemplate[],
  pattern: SessionTemplate[],
  swaps: PatternSwap[],
  opts: { from: string; until?: string; skipWeek?: (weekStart: string) => boolean; skipSlot?: (templateId: string, date: string) => boolean },
): PlannedSession[] {
  const totalWeeks = program.phases.reduce((sum, p) => sum + p.weekCount, 0);
  const out: PlannedSession[] = [];
  for (let week = 0; week < totalWeeks; week++) {
    const weekStart = addDays(mondayOfWeek(program.startDate), week * 7);
    if (opts.skipWeek?.(weekStart)) continue;
    const phaseId = resolveProgramWeek(program, weekStart)?.phase.id;
    patternForWeek(pattern, templates, swaps, phaseId).forEach(({ template, dayOfWeek }, order) => {
      const date = addDays(weekStart, dayOfWeek - 1);
      if (date < opts.from || (opts.until && date >= opts.until) || opts.skipSlot?.(template.id, date)) return;
      out.push({ id: makeId('planned'), templateId: template.id, scheduledDate: date, weekStartDate: weekStart, status: 'planned', order });
    });
  }
  return out;
}

export interface ProgramHorizonResult {
  phasesChanged: boolean;
  added: number;
  swapped: number;
  removed: number;
  // What the run changed in the plan, for the notice "Planning bijgewerkt": nothing changes without being said.
  // - `before`: the sessions just before the week check, for undoing only the check.
  // - `stored`: as they were before this run, for undoing the action that caused it.
  // - `addedIds`: sessions the run put on the plan itself, which undo takes off again.
  // - `items`: changes of duration or kind, kept in the record so that they can still be seen after a reload.
  repairs?: { lines: string[]; before: PlannedSession[]; stored: PlannedSession[]; addedIds?: string[]; items?: PlanChangeItem[] };
  // Every row this run wrote or took off, said or not. The notice of your last change reads them again, so that its
  // undo is not refused because the planning moved on. `before` is null when there was no row, `after` is null when
  // it was taken off, so that a row another writer changed first is never taken over.
  touched?: { id: string; before: PlannedSession | null; after: PlannedSession | null }[];
}

// A change that is not stored yet, to preview the plan as it would be with it.
export interface HorizonOverrides {
  settings?: Partial<AppSettings>; // Merged over the stored settings.
  engineConfig?: Partial<HorizonStore['engineConfig']>; // The same.
  // These rows replace the stored goals with the same id.
  goals?: TrainingGoal[];
  // The plan to start from instead of the stored one.
  sessions?: PlannedSession[];
  // A proposal shows it, so a test or race the system planned on or after the new goal day may go too. The sync on
  // its own keeps it.
  releaseAnchors?: boolean;
  // The days you train on in a first plan, which are not stored yet.
  openDays?: OpenDays;
  // Race days you fixed yourself and said may go with their goal (engine/goals/fixedRaceDays.ts).
  dropRaces?: readonly string[];
  // The durations as they would be with these settings. Only for this one synchronous pass, never set on the module.
  registers?: DurationScope;
  program?: Program; // As it would be. Only for a preview; "Akkoord" stores it first.
  through?: string; // Carries a rolling plan on to this day, for a preview that draws those weeks (roadPlan.ts). Never stored.
  // The ladder of a goal that is not stored yet, added to the stored milestones, so that the preview knows which goal
  // is the main one.
  milestones?: GoalMilestone[];
  // What the run reads from storage, read once beforehand. Only for a preview, for callers that preview several times
  // in a row.
  store?: HorizonStore;
}

// `sessions` is the plan the caller already has, so that it is not read again.
export interface HorizonStore {
  programs: Program[];
  sessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  settings: AppSettings;
  goals: TrainingGoal[];
  milestones: GoalMilestone[];
  proposals: PlanChangeProposal[];
  appliedRestDay: number;
  engineConfig: Awaited<ReturnType<typeof GoalEngineConfigRepo.get>>;
}

export async function readHorizonStore(sessions?: PlannedSession[]): Promise<HorizonStore> {
  const [programs, stored, logs, templates, settings, goals, milestones, proposals, appliedRestDay, engineConfig] = await Promise.all([
    ProgramsRepo.getAll(),
    sessions ?? PlannedSessionsRepo.getAll(),
    SessionLogsRepo.getAll(),
    SessionTemplatesRepo.getAll(),
    SettingsRepo.get(),
    TrainingGoalsRepo.getAll(),
    GoalMilestonesRepo.getAll(),
    PlanChangeProposalsRepo.getAll(),
    MetaRepo.get<number>('appliedRestDay'),
    GoalEngineConfigRepo.get(),
  ]);
  return { programs, sessions: stored, logs, templates, settings, goals, milestones, proposals, appliedRestDay: appliedRestDay ?? 1, engineConfig };
}

export interface HorizonRun {
  result: ProgramHorizonResult;
  // `before` is the plan the run started from.
  before: PlannedSession[];
  after: PlannedSession[];
  program: Program | null;
  // The day the plan ends, as the run used it.
  anchor?: string;
  // Without an end day: the first day on which the rolling plan has no rows of the system any more.
  rollEnd?: string;
  // A goal steers from here, so the Akkoord on waves without a goal is used up (noGoalWaves.ts).
  wavesSpent?: boolean;
  // What the week check could not put right, to decide on.
  toDecide?: Finding[];
}

const dayNL = (iso: string) => `${weekdayInTextNL(iso)} ${formatDateNL(iso)}`;

// Keeps the stored program in line with the date of the main goal. Runs at every opening and after a change of a goal
// or a setting, and is idempotent: a second run changes nothing. History is never touched, and neither is what you
// placed yourself or what an accepted proposal fixed (`lockLevel` 1); a test or race only moves through a proposal,
// except when its race goal is gone: then the race block takes off the race and makes the test an easy run.
// What does change in a stored session is said in the notice. A change that moves the plan is a proposal first, so
// normally the run after it finds nothing left to do.
export async function syncProgramHorizon(overrides: Pick<HorizonOverrides, 'releaseAnchors' | 'dropRaces'> = {}): Promise<ProgramHorizonResult> {
  return (await runProgramHorizon(false, overrides)).result;
}

// The same run in memory, with a change that is not stored yet. Writes nothing.
export async function previewProgramHorizon(overrides: HorizonOverrides = {}): Promise<HorizonRun> {
  return runProgramHorizon(true, { releaseAnchors: true, ...overrides });
}

async function runProgramHorizon(dryRun: boolean, overrides: HorizonOverrides): Promise<HorizonRun> {
  // A preview may bring what it read once; a run that writes always reads for itself.
  const given = dryRun ? overrides.store : undefined;
  const [programs, storedSessions, logs, templates, storedSettings, storedGoals, storedMilestones] = given
    ? [given.programs, given.sessions, given.logs, given.templates, given.settings, given.goals, given.milestones]
    : await Promise.all([
      ProgramsRepo.getAll(),
      PlannedSessionsRepo.getAll(),
      SessionLogsRepo.getAll(),
      SessionTemplatesRepo.getAll(overrides.settings),
      SettingsRepo.get(),
      TrainingGoalsRepo.getAll(),
      GoalMilestonesRepo.getAll(),
    ]);
  const milestones = overrides.milestones ? [...storedMilestones, ...overrides.milestones.filter((m) => !storedMilestones.some((s) => s.id === m.id))] : storedMilestones;
  const sessions = [...(overrides.sessions ?? storedSessions)];
  const startedFrom = [...sessions];
  const storedById = new Map(storedSessions.map((s) => [s.id, s]));
  const program = overrides.program ?? programs[0];
  if (!program) return { result: { phasesChanged: false, added: 0, swapped: 0, removed: 0 }, before: startedFrom, after: startedFrom, program: null };
  // By id: the row this run wrote, or null when it was taken off.
  const touched = new Map<string, PlannedSession | null>();
  // Existing profiles keep their plan: a wish without a date that is already in the list keeps steering until you
  // choose otherwise. Once, and in a preview too, so that it shows the same plan.
  const pinned = pinGoalWithoutDate(storedGoals, storedSettings, true);
  if (pinned && !dryRun) await SettingsRepo.set({ goalWithoutDate: pinned });
  const settings: AppSettings = overrides.settings ? { ...storedSettings, ...(pinned ? { goalWithoutDate: pinned } : {}), ...overrides.settings } : { ...storedSettings, ...(pinned ? { goalWithoutDate: pinned } : {}) };
  const goals = goalsAsStored(storedGoals, overrides.goals);
  const today = todayISO();
  const ctx = await patternContext(templates, undefined, { settings, goals, milestones, ...(given ? { logs } : {}) }, program);
  // Once a goal steers, that Akkoord is spent, or the plan goes back into waves by itself after a race.
  const wavesSpent = wavesConsentSpent(settings, ctx.free);
  if (!dryRun && wavesSpent) await SettingsRepo.set({ noGoalWaves: undefined });
  const mainGoalId = mainGoal(goals, new Set(milestones.map((m) => m.goalId)))?.id;
  const blocks = raceBlocks(goals, mainGoalId, ctx.anchor, today, settings);
  // The days behind you stay, because the long training after a trek grows from the weeks around it.
  const trekDays = [
    ...(program.trekDays ?? []).filter((d) => d < today && daysBetween(d, today) <= TREK_DAYS_KEPT),
    ...blocks.filter((b) => b.until).flatMap(blockDays).filter((d) => d >= today).sort(),
  ];
  // The main goal goes to a later day, or no longer ends the plan, before its old day came. Only a proposal fills the
  // days from there on; a run on its own keeps the old end, so that the next proposal still names them.
  const oldEnd = program.planEnd;
  const movedEnd = oldEnd && !Number.isNaN(Date.parse(oldEnd)) && oldEnd > today && (!ctx.anchor || ctx.anchor > oldEnd) ? oldEnd : undefined;
  const releases = !!overrides.releaseAnchors;
  const phasesOn = (day: string) => layoutPhases(program.startDate, ctx.layoutAnchor, day, ctx.overrides, { free: ctx.free, waveStart: ctx.waveStart, beginnerWeeks: ctx.beginnerWeeks, wave: ctx.wave, runsOn: ctx.runsOn });
  const next: Program = withPackTarget({ ...withQuietDays(program, goals, milestones, mainGoalId, settings, today), phases: phasesOn(dryRun && overrides.through && overrides.through > today ? overrides.through : today) }, ctx.packTarget, ctx.runBuild, ctx.direction, trekDays, movedEnd && !releases ? movedEnd : ctx.anchor, ctx.trekDay);
  const phasesChanged = JSON.stringify(program.phases) !== JSON.stringify(next.phases);
  // The hikes read the pack target from the program, so it is stored along with the phases.
  if (!dryRun && (phasesChanged || program.packTargetKg !== next.packTargetKg || JSON.stringify(program.runBuild) !== JSON.stringify(next.runBuild) || JSON.stringify(program.direction) !== JSON.stringify(next.direction) || JSON.stringify(program.trekDays) !== JSON.stringify(next.trekDays) || JSON.stringify(program.trekDay) !== JSON.stringify(next.trekDay) || program.planEnd !== next.planEnd || program.walkBefore !== next.walkBefore || program.calmBefore !== next.calmBefore)) await ProgramsRepo.put(next);

  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  // A fixed race day stays when its goal goes, except when you said that it may go, or when its day became the day of
  // the main goal, which stands on the plan without a session.
  const letGo = new Set(overrides.dropRaces ?? []);
  const loosened = sessions.map(withoutEmptyMove).map((s) => {
    if (s.templateId !== RACE_TEMPLATE_ID || lockLevel(s, logged, today) !== 1 || s.status === 'skipped' || !(letGo.has(s.id) || s.scheduledDate === ctx.anchor)) return s;
    const { lock: _lock, ...rest } = s;
    void _lock;
    return { ...rest, status: 'planned' as const };
  });
  sessions.splice(0, sessions.length, ...loosened);
  const proposals = given ? given.proposals : await PlanChangeProposalsRepo.getAll();
  // Trek days that an older version left behind as skipped rows when a trek was changed or removed. A logged one
  // stays.
  const strays = new Set(strayTrekRows(sessions, proposals, logs));
  if (strays.size > 0) {
    if (!dryRun) for (const id of strays) await PlannedSessionsRepo.delete(id);
    for (const id of strays) touched.set(id, null);
    sessions.splice(0, sessions.length, ...sessions.filter((s) => !strays.has(s.id)));
  }
  // Test runs that the weekly prescription took out by mistake come back first.
  const revived = revivePrescriptionRemovedTests(sessions, proposals, logged, today);
  if (revived.length > 0) {
    if (!dryRun) for (const r of revived) await PlannedSessionsRepo.put(r);
    for (const r of revived) touched.set(r.id, withDerivedWeek(r));
    const byId = new Map(revived.map((r) => [r.id, r]));
    sessions.splice(0, sessions.length, ...sessions.map((s) => byId.get(s.id) ?? s));
  }
  // Trainings the plan itself replaced and that were never done go for good; what you skipped or did yourself stays.
  // A copy goes to `meta`, and so into the backup, and the first time the notice says it, with "Ongedaan maken".
  let openDraft: string | undefined;
  try { openDraft = openDraftId(readSession(), logs); } catch { openDraft = undefined; }
  const replacedRows = new Set(replacedByPlanRows(sessions, proposals, logs, templates, { openDraft }));
  const replacedCopies = new Map<string, PlannedSession>();
  let replacedLine: string | undefined;
  if (replacedRows.size > 0) {
    for (const s of sessions) if (replacedRows.has(s.id)) replacedCopies.set(s.id, s);
    if (!dryRun) {
      const archive = readReplacedArchive(await MetaRepo.get<unknown>(REPLACED_ROWS_ARCHIVE_KEY));
      await MetaRepo.set(REPLACED_ROWS_ARCHIVE_KEY, withArchived(archive, [...replacedCopies.values()], new Date().toISOString()));
      if (archive === undefined) replacedLine = replacedNoticeLine(replacedRows.size);
      for (const id of replacedRows) await PlannedSessionsRepo.delete(id);
    }
    for (const id of replacedRows) touched.set(id, null);
    sessions.splice(0, sessions.length, ...sessions.filter((s) => !replacedRows.has(s.id)));
  }
  const open = (s: PlannedSession) => s.scheduledDate >= today && !logged.has(s.id);
  // Yours never goes; a test or race only when a proposal shows it.
  const mayGo = (s: PlannedSession) => { const level = lockLevel(s, logged, today); return level === 3 || (level === 2 && !!overrides.releaseAnchors); };
  // A row you skipped yourself is yours too, so it stays.
  const mayGoOrSkipped = (s: PlannedSession) => (s.status === 'skipped' ? lockLevel(s, logged, today) !== 1 : mayGo(s));
  const toRemove = ctx.anchor ? sessions.filter((s) => open(s) && s.scheduledDate >= ctx.anchor! && mayGoOrSkipped(s)) : [];
  // Without an end day the plan rolls. What the system left past the end, from a goal that is gone, only goes in a
  // proposal and after its "Akkoord", never silently.
  const rollEnd = !ctx.anchor && overrides.releaseAnchors
    ? rollingCutoff(programEndDate(next), raceBlocks(goals, mainGoalId, undefined, today, settings).map((b) => b.raceDate))
    : undefined;
  const pastEnd = new Set<string>();
  if (rollEnd) for (const s of rowsPastRollingEnd(sessions, rollEnd, { open, mayGo: mayGoOrSkipped })) { toRemove.push(s); pastEnd.add(s.id); }
  const removedIds = new Set(toRemove.map((s) => s.id));

  // The rows up to a last race can lie past the end of a rolling plan, in weeks without a phase yet. A proposal gives
  // them the phase they get once the plan has rolled that far, or a hike would turn into a run later on its own.
  const lastDay = sessions.reduce((last, s) => (s.scheduledDate > last ? s.scheduledDate : last), today);
  const ahead: Program = releases && !ctx.anchor && lastDay >= programEndDate(next) ? { ...next, phases: phasesOn(lastDay) } : next;
  const swapped: PlannedSession[] = [];
  const templateIds = new Set(templates.map((t) => t.id));
  for (const s of sessions) {
    // A walk that one of your periods put on the plan is not a session of the pattern.
    if (!open(s) || removedIds.has(s.id) || s.status === 'skipped' || s.leave) continue;
    const target = templateForPhase(s.templateId, ctx.swaps, resolveProgramWeek(ahead, s.scheduledDate)?.phase.id, lockLevel(s, logged, today));
    if (target !== s.templateId && templateIds.has(target)) swapped.push({ ...s, templateId: target });
  }

  // After a change of the rest day, a session of the system goes to the day its place in the week has in the new
  // spread. By that place and not by its template: a tempo run or test goes with the easy run, the mountain hike with
  // the long run. What you moved or skipped, logged sessions and what an accepted proposal fixed stay where they are.
  // Only at the change itself.
  const placeFrom = placementStartDate(today, new Date(), resolveEveningBefore(settings).time);
  const appliedRestDay = given ? given.appliedRestDay : (await MetaRepo.get<number>('appliedRestDay')) ?? 1;
  const wantedRestDay = settings.restDay ?? 1;
  // Normally the proposal for the rest day stores `appliedRestDay` along with it. This is for a rest day that was
  // stored some other way, as in older data.
  if (appliedRestDay !== wantedRestDay) {
    const swappedById = new Map(swapped.map((x) => [x.id, x]));
    const current = sessions.filter((s) => !removedIds.has(s.id)).map((s) => swappedById.get(s.id) ?? s);
    for (const fresh of relayoutForRestDay(current, { today, placeFrom, anchor: ctx.anchor, logged, slotDays: patternDays(templates, settings, wantedRestDay), templates })) swappedById.set(fresh.id, fresh);
    swapped.splice(0, swapped.length, ...swappedById.values());
    if (!dryRun) await MetaRepo.set('appliedRestDay', wantedRestDay);
  }

  // A race is put on its day long before the plan gets there, and its week still needs its trainings.
  const onlyRace = (s: PlannedSession) => idHasRole(s.templateId, 'race') && !logged.has(s.id) && mondayOfWeek(s.scheduledDate) > today;
  const raceDates = new Set(sessions.filter((s) => !removedIds.has(s.id) && onlyRace(s)).map((s) => s.scheduledDate));
  const weeksWithSessions = new Set([...sessions.filter((s) => !removedIds.has(s.id) && !onlyRace(s)).map((s) => mondayOfWeek(s.scheduledDate)), ...weeksYouLeft(sessions)]);
  const fixedRaces = fixedRaceDays(sessions.filter((s) => !logged.has(s.id)), today);
  const dayBeforeFixed = new Set(fixedRaces.map((d) => addDays(d, -1)));
  const added = patternSessions(next, templates, ctx.pattern, ctx.swaps, {
    from: placeFrom,
    until: ctx.anchor ?? programEndDate(next),
    skipWeek: (w) => weeksWithSessions.has(w) || addDays(w, 6) < today,
    // In a week the plan reaches later nothing heavy for the legs comes the day before a race you fixed.
    skipSlot: (id, date) => raceDates.has(date) || (dayBeforeFixed.has(date) && idHasRole(id, 'before_race_out', templates)),
  });

  const afterGoals = afterGoalWindows(goals, mainGoalId, ctx.anchor, today, settings);
  // The days of a trek that moved or went had no rows, and their weeks are not empty, so they fill up here.
  // The days beside them count too: heavy legs and hills had gone from there.
  const left = (program.trekDays ?? []).filter((d) => d >= today && !trekDays.includes(d));
  // And the days around a race that a proposal takes off, because its goal moved or went. One you skipped stays on the
  // plan, and one whose day has come fills nothing.
  const goneRaces = releases
    ? sessions.filter((s) => s.templateId === RACE_TEMPLATE_ID && s.status !== 'skipped' && lockLevel(s, logged, today) === 2 && s.scheduledDate > today && !blocks.some((b) => b.raceDate === s.scheduledDate))
    : [];
  const goneRaceIds = new Set(goneRaces.map((s) => s.id));
  const around = (d: string) => [-2, -1, 0, 1, 2].map((n) => addDays(d, n));
  const freed = new Set(left.flatMap(around));
  const freedByRace = new Set(goneRaces.flatMap((s) => [s.scheduledDate, s.movedFromDate ?? s.scheduledDate]).flatMap(around));
  // And everything from the old end of the plan on.
  const freedFrom = movedEnd && releases ? addDays(movedEnd, -2) : undefined;
  // On a holiday nothing comes back: the leave step would push it into another week.
  const { leaveDay } = dayRules({ today, leave: settings.leavePeriods });
  const away = (d: string) => ['off', 'trek'].includes(leaveDay(d)?.kind ?? '');
  // The days around another race and its recovery stay as they are.
  const stillKept = new Set([...blocks.map((b) => b.raceDate), ...fixedRaces].flatMap(around));
  const recovering = (d: string) => afterGoals.some((w) => w.date < d && daysBetween(w.date, d) <= w.days);
  const calm = (d: string) => stillKept.has(d) || recovering(d);
  const freedByGoal = (d: string) => (freedByRace.has(d) || (freedFrom !== undefined && d >= freedFrom)) && !calm(d);
  const fillsUp = (d: string) => d >= placeFrom && (freed.has(d) || freedByGoal(d)) && !trekDays.includes(d) && !away(d) && weeksWithSessions.has(mondayOfWeek(d));
  // A hard training that was easy for the recovery after such a race is itself again before the race block looks at its
  // week, or the block makes it a second hard run beside the one that comes back.
  const goneDays = new Set(goneRaces.map((s) => s.movedFromDate ?? s.scheduledDate));
  const recovered = sessions.map((s) => withoutEase(s, templateIds)).flatMap((s) => {
    if (!s.afterGoal || !goneDays.has(s.afterGoal.date) || calm(s.scheduledDate) || removedIds.has(s.id) || s.status !== 'planned' || lockLevel(s, logged, today) !== 3) return [];
    if (s.templateId !== EASY_TEMPLATE_ID || !templateIds.has(s.afterGoal.templateId)) return [];
    const { afterGoal, ...plain } = s;
    return [{ ...plain, templateId: afterGoal.templateId }];
  });
  if (freed.size > 0 || freedByRace.size > 0 || freedFrom) {
    const kept = sessions.filter((s) => !removedIds.has(s.id) && !goneRaceIds.has(s.id));
    const taken = new Set(kept.map((s) => s.scheduledDate));
    // A training that moved belongs to the week it came from. One that is easy for a while, or that you made another
    // kind, counts as what it was.
    const slotIn = (templateId: string, date: string) => `${mondayOfWeek(date)} ${patternSlotOf(templateId)}`;
    const there = new Set(kept.map((s) => slotIn(s.afterGoal?.templateId ?? s.raceEase?.templateId ?? s.kindFrom?.templateId ?? s.templateId, s.catchUp?.fromDate ?? s.movedFromDate ?? s.scheduledDate)));
    // A week with trainings of your own strength block already has the number you chose.
    const gym = new Set(templates.filter(isGymStrengthTemplate).map((t) => t.id));
    const inPattern = new Set(ctx.pattern.map((t) => t.id));
    const blockWeeks = new Set(kept.filter((s) => gym.has(s.templateId) && !inPattern.has(s.templateId)).map((s) => mondayOfWeek(s.scheduledDate)));
    // The plan can end earlier without the trek, and a week past that end that has a few trainings already is never
    // filled later on. The plan as it was still knows that week.
    const end = programEndDate(next);
    for (const plan of ctx.anchor ? [next] : [next, program]) {
      added.push(...patternSessions(plan, templates, ctx.pattern, ctx.swaps, {
        from: plan === next ? placeFrom : end > placeFrom ? end : placeFrom, until: ctx.anchor ?? programEndDate(plan),
        skipSlot: (id, date) => !fillsUp(date) || taken.has(date) || there.has(slotIn(id, date)) || (gym.has(id) && blockWeeks.has(mondayOfWeek(date))),
      }));
    }
  }

  // What this run makes comes on the days you train on. A row without room on them is not made.
  const engineConfig = { ...(given ? given.engineConfig : await GoalEngineConfigRepo.get()), ...overrides.engineConfig };
  const openDays = openDaysWith(overrides.openDays ?? engineConfig.availability, settings.illnessEpisodes, today);
  added.splice(0, added.length, ...withOpenDays(openDays, () => madeOnOpenDays(added, sessions.filter((s) => !removedIds.has(s.id)), {
    templates, logs, availability: { ...engineConfig.availability, ...openDays }, asOf: placeFrom,
    blocked: (d) => (!!ctx.anchor && d >= ctx.anchor) || trekDays.includes(d) || raceDates.has(d) || fixedRaces.includes(d) || away(d) || isoWeekday(d) === (settings.restDay ?? 1),
  })));
  if (!dryRun) await syncPackMilestone(goals, milestones, logs);
  // The plan as it will be after the steps above. The race block and the week check then run over it in the same pass
  // a proposal is previewed with; the check only repairs what the system planned.
  const pending = new Map<string, PlannedSession>([...swapped, ...added, ...recovered].map((x) => [x.id, x]));
  const removedNow = new Set(toRemove.map((r) => r.id));
  const stored = new Map(sessions.map((s) => [s.id, s]));
  const asWillBe = [
    ...sessions.filter((s) => !removedNow.has(s.id)).map((s) => pending.get(s.id) ?? s),
    ...added,
  ];
  const restDay = settings.restDay ?? 1;
  // A sport that counts has a derived template, so that the week check reads its fixed rows and logs like any
  // training.
  const passTemplates = withCountingSports(templates, settings);
  const minutesOf = (s: PlannedSession, t: SessionTemplate) => resolveVariantDuration(t, 'full', s.scheduledDate, next);
  // The registers were set from the stored plan. This run has its own program and rows, and what it decides must be the
  // same in the proposal, at "Akkoord" and at the opening after it.
  const onThisPlan = <T,>(fn: () => T): T => withFixedMinutesOf(asWillBe, () => withFreshnessProgram(ahead, minutesOf, fn));
  const pass = withOpenDays(openDays, () => withLegFactor(overrides.registers?.legFactor, () => withTestRestHours(overrides.registers?.testRest, () => withLongRunThenLegs(overrides.registers?.longRunThenLegs, () => withWeekendBlock(overrides.registers?.weekendBlock, () => withHardSameDay(overrides.registers?.hardSameDay, () => withDurationScope(overrides.registers, () => onThisPlan(() => planPass(asWillBe, {
    today, named: releases, stood: stored, placeFrom, planChangeLog: proposals, logs, templates: passTemplates, program: ahead, blocks, afterGoals, restDay, goalDay: ctx.anchor,
    dailyTimeBudget: effectiveTimeBudget(engineConfig.availability, settings.restDay), sameDayPairingPreference: engineConfig.strategy.sameDayPairingPreference,
    slotDays: patternDays(templates, settings, restDay),
    minutesOf,
    newId: () => makeId('planned'),
    leave: settings.leavePeriods, hikingEnabled: isSportEnabled('hiking', settings.enabledSports), trekRest: settings.trekLegRest, leaveCrowding: settings.leaveCrowding, leaveAround: settings.leaveAround ?? 'wide',
    fixedSports: settings.sportHandling ?? null,
    kindAmounts: parseKindAmounts(settings.kindAmount).value ?? null, sportChange: settings.sportDurationChange,
  })))))))));
  // oxlint-disable-next-line no-console -- what the week check could not solve, for whoever reads the log
  if (!dryRun && pass.remaining.length > 0) console.info('Weekcontrole:', pass.remaining.map((f) => `${f.rule} ${f.date}: ${f.message}`));

  // Writes only what differs from what is stored, so that a run without changes writes nothing.
  const resultIds = new Set(pass.sessions.map((s) => s.id));
  const writes = pass.sessions.filter((s) => { const was = stored.get(s.id); return !was || JSON.stringify(was) !== JSON.stringify(s); });
  for (const s of sessions) if (!removedNow.has(s.id) && !resultIds.has(s.id)) toRemove.push(s);

  if (!dryRun && toRemove.length + writes.length > 0) await replacePlannedSessions(toRemove, writes);
  for (const s of toRemove) touched.set(s.id, null);
  for (const s of writes) touched.set(s.id, withDerivedWeek(s));
  const byTemplate = new Map(passTemplates.map((t) => [t.id, t.name]));
  // Only what you would notice: not a session that was never stored and goes again in the same run, nor a row that ends
  // as it was stored. Two rules in one week can do that, and the notice would then come back at every opening.
  const finalById = new Map(pass.sessions.map((s) => [s.id, s]));
  const changedNet = (id: string) => { const was = stored.get(id); const now = finalById.get(id); return !was || !now || JSON.stringify(was) !== JSON.stringify(now); };
  const shown = pass.repairs.filter(visibleRepair).filter((r) => !(r.removed && !stored.has(r.sessionId))).filter((r) => changedNet(r.sessionId));
  const nameOf = (id: string) => byTemplate.get((stored.get(id) ?? asWillBe.find((s) => s.id === id) ?? pass.sessions.find((s) => s.id === id))?.templateId ?? '') ?? 'Training';
  const addedIds = [...new Set(shown.filter((r) => r.added).map((r) => r.sessionId))].filter((id) => resultIds.has(id));
  // What the run itself changed in a stored session is said too.
  const [ownLines, ownIds]: [string[], string[]] = [[], []];
  for (const s of swapped) {
    const was = stored.get(s.id);
    if (!was || was.templateId === s.templateId) continue;
    // Only what stays: a row the week check then takes off has a line of its own, and a row that ends as it was
    // stored is no news.
    if (!changedNet(s.id) || finalById.get(s.id)?.templateId !== s.templateId) continue;
    ownLines.push(`${byTemplate.get(was.templateId) ?? 'Training'} op ${dayNL(was.scheduledDate)} wordt ${byTemplate.get(s.templateId) ?? 'een andere training'} (past bij de fase van die week)`);
    ownIds.push(s.id);
  }
  for (const s of toRemove) {
    if (!removedNow.has(s.id) || s.status === 'skipped') continue;
    ownLines.push(`${byTemplate.get(s.templateId) ?? 'Training'} op ${dayNL(s.scheduledDate)} vervalt (${pastEnd.has(s.id) ? 'valt na het einde van je plan' : 'na de dag van je hoofddoel staat er niets meer gepland'})`);
    ownIds.push(s.id);
  }
  // The plan before the week check already holds these, so undoing takes the stored row.
  const fromStored = new Set<string>();
  for (const { id, line } of aroundGoalLines(stored, pass.sessions, blocks, next, new Set([...ownIds, ...shown.map((r) => r.sessionId)]), { training: (s) => byTemplate.get(s.templateId) ?? 'Training', day: dayNL })) {
    ownLines.push(line);
    ownIds.push(id); fromStored.add(id);
  }
  // A skipped row of the system that goes is no news on its own, but undoing the notice puts it back with the rest.
  for (const s of toRemove) if (removedNow.has(s.id) && s.status === 'skipped' && stored.has(s.id)) ownIds.push(s.id);
  // "Ongedaan maken" puts the replaced trainings back as yours.
  if (replacedLine) {
    ownLines.push(replacedLine);
    ownIds.push(...replacedCopies.keys());
  }
  const repairedIds = [...new Set([...ownIds, ...shown.map((r) => r.sessionId)])].filter((id) => !addedIds.includes(id));
  const beforeCheck = new Map(pass.beforeCheck.map((s) => [s.id, s]));
  const lines = [...ownLines, ...shown.map((r) => describeRepair(r, nameOf(r.sessionId)))];
  // Minutes as stored and as they are now, kept in the record of the week check and not only in the notice.
  const lineOf = new Map<string, string>();
  for (const r of shown) if (!lineOf.has(r.sessionId)) lineOf.set(r.sessionId, describeRepair(r, nameOf(r.sessionId)));
  const items = withDurationScope(overrides.registers, () => repairAuditItems({
    ids: shown.map((r) => r.sessionId), before: stored, after: finalById, templates: new Map(passTemplates.map((t) => [t.id, t])), program: next, reasonOf: (id) => lineOf.get(id),
  }));
  const repairs = lines.length === 0 ? undefined : {
    lines,
    before: repairedIds.map((id) => (fromStored.has(id) ? undefined : beforeCheck.get(id)) ?? stored.get(id) ?? replacedCopies.get(id)).filter((s): s is PlannedSession => !!s),
    stored: repairedIds.map((id) => stored.get(id) ?? beforeCheck.get(id) ?? replacedCopies.get(id)).filter((s): s is PlannedSession => !!s),
    ...(addedIds.length > 0 ? { addedIds } : {}),
    ...(items.length > 0 ? { items } : {}),
  };
  const newCount = writes.filter((w) => !stored.has(w.id)).length;
  const removedFinal = new Set(toRemove.map((s) => s.id));
  return {
    result: { phasesChanged, added: newCount, swapped: writes.length - newCount, removed: toRemove.length, repairs, ...(touched.size > 0 ? { touched: [...touched].map(([id, after]) => ({ id, before: storedById.get(id) ?? null, after })) } : {}) },
    before: startedFrom,
    after: pass.sessions.filter((s) => !removedFinal.has(s.id)),
    program: next,
    anchor: ctx.anchor,
    ...(rollEnd ? { rollEnd } : {}),
    ...(wavesSpent ? { wavesSpent } : {}),
    toDecide: pass.toDecide,
  };
}
