import type { Program } from '../../models/program';
import type { SessionTemplate, PlannedSession, SessionLog } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';
import { layoutPhases } from '../../engine/planning/programLayout';
import { parseWeekShape } from '../../engine/history/sports';
import { lockLevel } from '../../engine/week/weekValidator';
import { clearForgeSessions } from '../../utils/forgeSessionStore';
import { clearMuscleDeclines } from '../../utils/muscleDeclines';
import { clearStepDeclines } from '../../utils/stepDeclines';
import { clearLadderAddDeclines } from '../../utils/ladderAddDeclines';
import { clearHolidayDeclines } from '../../utils/holidayDeclines';
import { MetaRepo, putAll, ProgramsRepo, PlannedSessionsRepo, SessionLogsRepo, SessionTemplatesRepo, StrengthProgramStrategiesRepo, clearStore, replacePlannedSessions } from './databaseRepos';
import { SCHEMA_VERSION } from './databaseSchema';
import { patternContext, patternSessions, withPackTarget } from './databaseHorizon';
import { clearAllStores } from './databaseBackupWrites';
import { SettingsRepo } from '../settings/databaseSettings';
import { acceptedBlock, openSlots } from './rebuiltSlots';
import { isGymStrengthTemplate } from '../../engine/planning/templateRoles';

// Fills a new device: one on which no seeding was ever recorded. With `withProgram` false, as the app opens, it gets
// only the training templates, and the plan comes after the first questions as a proposal. The default also fills a
// goal and a planning, for the demo data and the tests. Whether the app is empty for the screens is derived from the
// data itself and not from this marker.
export async function seedIfEmpty(options: { withProgram?: boolean } = {}): Promise<void> {
  const seeded = await MetaRepo.get<boolean>('seeded');
  if (seeded) return;
  const withProgram = options.withProgram ?? true;

  if (!withProgram) {
    // Never a program here: when the marker was lost, data that is already there must not be overwritten.
    await putAll('sessionTemplates', buildDefaultProgramData().templates);
    await MetaRepo.set('seeded', true);
    // No `seededAt`: the card "Nieuw begonnen" is for devices that were filled with the default program.
    await MetaRepo.set('schemaVersion', SCHEMA_VERSION);
    await MetaRepo.set('scheduleVersion', SCHEDULE_CONTENT_VERSION);
    return;
  }

  const { program, templates, plannedSessions, objectives, sessionLogs, milestoneProgress } = buildDefaultProgramData();
  await ProgramsRepo.put(program);
  await putAll('sessionTemplates', templates);
  await putAll('plannedSessions', plannedSessions);
  await putAll('objectives', objectives);
  await putAll('sessionLogs', sessionLogs);
  await putAll('milestoneProgress', milestoneProgress);
  await MetaRepo.set('seeded', true);
  // Today offers to put a backup back for the first days after this moment.
  await MetaRepo.set('seededAt', new Date().toISOString());
  await MetaRepo.set('schemaVersion', SCHEMA_VERSION);
  await MetaRepo.set('scheduleVersion', SCHEDULE_CONTENT_VERSION);
}

// Raise this only when the default pattern changes shape. Texts of a template do not need it,
// `ensureDefaultTemplates` writes those. A higher number regenerates the sessions that the system planned from the
// Monday after this week on. What has a log, a lock or a move of yours stays, and the running week stays whole.
// Version 2 moved the cutoff from today to that Monday, version 3 swapped the days of upper body A and B.
const SCHEDULE_CONTENT_VERSION = 3;

// Repairs what version 1 did to a running week: it regenerated from today on, so upper body A can stand in one week
// twice, on its old Monday and its new Friday. The open sessions of that Friday, Saturday and Sunday go back to the
// old templates; from the next Monday on the new pattern holds. A week is written in one transaction: after a stop
// halfway it no longer has two of upper body A, so the next start would not find it again. What you logged, moved or
// locked keeps its training.
async function fixV1WeekFragmentation(): Promise<void> {
  const [sessions, logs] = await Promise.all([PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll()]);
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  // Against its own day, because the days of this week that have passed are repaired too.
  const yours = (s: PlannedSession) => lockLevel(s, logged, s.scheduledDate) < 2;

  const byWeek = new Map<string, PlannedSession[]>();
  for (const s of sessions) {
    const list = byWeek.get(s.weekStartDate);
    if (list) list.push(s);
    else byWeek.set(s.weekStartDate, [s]);
  }

  const REVERT: Record<string, string> = {
    tpl_hill_intervals: 'tpl_lower_b',
    tpl_long_run: 'tpl_herstel',
  };

  for (const weekSessions of byWeek.values()) {
    const upperAs = weekSessions.filter((s) => s.templateId === 'tpl_upper_a').sort((a, b) => (a.scheduledDate < b.scheduledDate ? -1 : 1));
    if (upperAs.length < 2) continue;

    // Only the later one was written by version 1; the first is the original and is never touched.
    const duplicate = upperAs[upperAs.length - 1];
    const repaired = weekSessions.flatMap((s) => {
      const templateId = s.id === duplicate.id ? 'tpl_bergconditie' : REVERT[s.templateId];
      return templateId && !yours(s) ? [{ ...s, templateId }] : [];
    });
    if (repaired.length > 0) await putAll('plannedSessions', repaired);
  }
}

// Keeps the built-in templates equal to `data/defaultProgram.ts` without touching the schedule. Regenerating the
// weeks for a changed template would throw away your own placement.
export async function ensureDefaultTemplates(): Promise<void> {
  const existing = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const changed = buildDefaultProgramData().templates.filter((t) => JSON.stringify(existing.get(t.id)) !== JSON.stringify(t));
  if (changed.length > 0) await putAll('sessionTemplates', changed);
}

export async function syncTemplateAndScheduleDefinitions(): Promise<void> {
  const version = await MetaRepo.get<number>('scheduleVersion');
  if (version === SCHEDULE_CONTENT_VERSION) return;

  if (version === 1) {
    await fixV1WeekFragmentation();
  }

  const { templates } = buildDefaultProgramData();
  await putAll('sessionTemplates', templates);

  const [programs, existingSessions, logs] = await Promise.all([ProgramsRepo.getAll(), PlannedSessionsRepo.getAll(), SessionLogsRepo.getAll()]);
  const program = programs[0];
  if (!program) {
    await MetaRepo.set('scheduleVersion', SCHEDULE_CONTENT_VERSION);
    return;
  }

  const cutoff = addDays(mondayOfWeek(todayISO()), 7);
  const ctx = await patternContext(templates, undefined, undefined, program);
  await layOutAgain(program, ctx, existingSessions, logs, cutoff, { keepYours: true });

  await MetaRepo.set('scheduleVersion', SCHEDULE_CONTENT_VERSION);
}

// Emptied and not removed: the stores have to exist for old exports.
export async function clearLegacyObjectiveStores(): Promise<void> {
  await Promise.all([clearStore('objectives'), clearStore('milestoneProgress')]);
}

export async function resetToDemoData(): Promise<void> {
  // "Alles verwijderen" means everything. The settings have to go in the same transaction: the race date in them
  // would otherwise make `migrateToGoalEngine` create the wiped goal again.
  await clearAllStores({ seeded: false, goalEngineMigrated: false, strengthProgramDefaultSeeded: false });
  // Only once the database is empty: what this device remembers outside it. A running training belongs to the
  // planning that just went.
  clearForgeSessions();
  clearMuscleDeclines();
  clearStepDeclines();
  clearLadderAddDeclines();
  clearHolidayDeclines();
  // As on a fresh install: only the templates, and the app asks before it plans. When this stops halfway, `seeded` is
  // false and the next start does the same.
  await seedIfEmpty({ withProgram: false });
}

// A new schedule, not a factory reset: only `programs`, `sessionTemplates` and `plannedSessions` change, and a
// planned session with a log stays, so that no log points at nothing. With `this_week` the pattern starts today, with
// `next_week` the rest of this week stays as it is. `startDate` becomes the Monday of this week in both cases, so
// week 1 is this week.
export async function resetScheduleToDefault(startFrom: 'this_week' | 'next_week'): Promise<void> {
  const [programs, existingSessions, logs] = await Promise.all([
    ProgramsRepo.getAll(),
    PlannedSessionsRepo.getAll(),
    SessionLogsRepo.getAll(),
  ]);
  const program = programs[0];
  if (!program) return;

  const thisMonday = mondayOfWeek(todayISO());
  const cutoff = startFrom === 'this_week' ? todayISO() : addDays(thisMonday, 7);

  const { templates } = buildDefaultProgramData();
  await putAll('sessionTemplates', templates);
  const ctx = await patternContext(templates, undefined, undefined, program);
  const next = withPackTarget({ ...program, startDate: thisMonday, phases: layoutPhases(thisMonday, ctx.layoutAnchor, todayISO(), ctx.overrides, { free: ctx.free, waveStart: ctx.waveStart, beginnerWeeks: ctx.beginnerWeeks, wave: ctx.wave, runsOn: ctx.runsOn }) }, ctx.packTarget, ctx.runBuild, ctx.direction, program.trekDays, undefined, ctx.trekDay);
  await ProgramsRepo.put(next);

  await layOutAgain(next, ctx, existingSessions, logs, cutoff);
}

// Lays the pattern out again from `cutoff` on. A session with a log stays, or that log points at nothing. The days it
// stands for are not asked again (`openSlots`), and neither are those of a training that stands open before `cutoff`.
// One that you missed there does come back. `keepYours` also keeps what you placed, moved or locked, a test or race,
// the rows of your free days and treks and those of the strength block you accepted, for a rebuild that you did not ask
// for. A reset lets those go. The rows are held against the stored templates, never against the default program.
async function layOutAgain(
  program: Program,
  ctx: Awaited<ReturnType<typeof patternContext>>,
  existing: PlannedSession[],
  logs: SessionLog[],
  cutoff: string,
  options: { keepYours?: boolean } = {},
): Promise<{ created: number; removed: number }> {
  const today = todayISO();
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const [templates, strategies, settings] = await Promise.all([SessionTemplatesRepo.getAll(), StrengthProgramStrategiesRepo.getAll(), SettingsRepo.get()]);
  const block = options.keepYours ? acceptedBlock(strategies, settings.strengthModel?.forgePlan, !!parseWeekShape(settings.weekShape)) : undefined;
  const yours = (s: PlannedSession) => lockLevel(s, logged, today) < 3 || !!s.leave || !!block?.isRow(s);
  // "Minder" never leaves out the last strength training of a week. When you skipped or moved the others, what it left out
  // has to stay as it is: laid out again it would come back, and without the row "Normaal" has nothing to put back.
  const gym = new Set(templates.filter(isGymStrengthTemplate).map((t) => t.id));
  const strongWeeks = new Set(existing.filter((s) => s.status !== 'skipped' && gym.has(s.templateId)).map((s) => mondayOfWeek(s.scheduledDate)));
  const leftOutAlone = (s: PlannedSession) => s.amount?.change === 'left_out' && gym.has(s.templateId) && !strongWeeks.has(mondayOfWeek(s.scheduledDate));
  const goes = (s: PlannedSession) => s.scheduledDate >= cutoff && !logged.has(s.id) && !(options.keepYours && (yours(s) || leftOutAlone(s)));
  const toDelete = existing.filter(goes);
  // A log says that a training was done, also on a row that was skipped before.
  const staying = existing.filter((s) => !goes(s) && (logged.has(s.id) || s.scheduledDate >= today))
    .map((s): PlannedSession => (logged.has(s.id) && s.status === 'skipped' ? { ...s, status: 'planned' } : s));
  const stays = new Set(staying.map((s) => s.id));
  const slots = patternSessions(program, templates, ctx.pattern, ctx.swaps, { from: mondayOfWeek(cutoff), until: ctx.anchor });
  const newSessions = openSlots(slots, staying, templates, options.keepYours ? { block, gone: existing.filter((s) => !stays.has(s.id)) } : undefined).filter((s) => s.scheduledDate >= cutoff);
  await replacePlannedSessions(toDelete, newSessions);
  return { created: newSessions.length, removed: toDelete.length };
}

// Week 1 starts this week or next week, and the planning from there on is built again from the pattern. Your own
// moves and skips after that day go, because that is what starting over means; logged sessions stay. The caller puts
// the strength block and the weekly planning on top.
export async function rebuildPlanningFromWeekOne(
  startFrom: 'this_week' | 'next_week',
  selectPattern: (templates: SessionTemplate[]) => SessionTemplate[] = (templates) => templates.filter((t) => t.defaultDayOfWeek),
): Promise<{ created: number; removed: number }> {
  const [programs, existingSessions, logs, templates] = await Promise.all([
    ProgramsRepo.getAll(),
    PlannedSessionsRepo.getAll(),
    SessionLogsRepo.getAll(),
    SessionTemplatesRepo.getAll(),
  ]);
  const program = programs[0];
  if (!program) return { created: 0, removed: 0 };

  const thisMonday = mondayOfWeek(todayISO());
  const newStart = startFrom === 'this_week' ? thisMonday : addDays(thisMonday, 7);
  const cutoff = startFrom === 'this_week' ? todayISO() : newStart;
  const ctx = await patternContext(templates, selectPattern, undefined, program);
  const next = withPackTarget({ ...program, startDate: newStart, phases: layoutPhases(newStart, ctx.layoutAnchor, todayISO(), ctx.overrides, { free: ctx.free, waveStart: ctx.waveStart, beginnerWeeks: ctx.beginnerWeeks, wave: ctx.wave, runsOn: ctx.runsOn }) }, ctx.packTarget, ctx.runBuild, ctx.direction, program.trekDays, undefined, ctx.trekDay);
  await ProgramsRepo.put(next);

  return layOutAgain(next, ctx, existingSessions, logs, cutoff);
}

// Only moves where week 1 starts. Weeks are derived from `Program.startDate`, so every phase shifts with it, but
// nothing that is planned is deleted or moved. It only adds pattern sessions to weeks of the program that have none
// at all, from today on.
export async function restartProgramAtWeekOne(startFrom: 'this_week' | 'next_week'): Promise<void> {
  const [programs, existingSessions] = await Promise.all([ProgramsRepo.getAll(), PlannedSessionsRepo.getAll()]);
  const program = programs[0];
  if (!program) return;

  const thisMonday = mondayOfWeek(todayISO());
  const newStart = startFrom === 'this_week' ? thisMonday : addDays(thisMonday, 7);
  const templates = await SessionTemplatesRepo.getAll();
  const ctx = await patternContext(templates, undefined, undefined, program);
  const next = withPackTarget({ ...program, startDate: newStart, phases: layoutPhases(newStart, ctx.layoutAnchor, todayISO(), ctx.overrides, { free: ctx.free, waveStart: ctx.waveStart, beginnerWeeks: ctx.beginnerWeeks, wave: ctx.wave, runsOn: ctx.runsOn }) }, ctx.packTarget, ctx.runBuild, ctx.direction, program.trekDays, undefined, ctx.trekDay);
  await ProgramsRepo.put(next);

  const weeksWithSessions = new Set(existingSessions.map((s) => mondayOfWeek(s.scheduledDate)));
  const newSessions = patternSessions(next, templates, ctx.pattern, ctx.swaps, { from: todayISO(), until: ctx.anchor, skipWeek: (w) => weeksWithSessions.has(w) });
  if (newSessions.length > 0) await putAll('plannedSessions', newSessions);
}
