import { localDateOf, todayISO } from '../../utils/dates';
import { logIdsForBackup, resolveStreamsBackup, type StreamsBackup } from '../../engine/integrations/streamsBackup';
import { morningsForBackup, resolveMorningBackup } from '../../engine/integrations/morningBackup';
import { MISSED_MEMORY_KEY, resolveMissedMemory } from '../../engine/week/missedTraining';
import { REPLACED_ROWS_ARCHIVE_KEY, readReplacedArchive } from '../../engine/forge/program/replacedRows';
import { ProgramsRepo, SessionTemplatesRepo, PlannedSessionsRepo, SessionLogsRepo, TrainingGoalsRepo, GoalMilestonesRepo, GoalMilestoneProgressRepo, CapabilityEvidenceRepo, InjuryNotesRepo, SettingsRepo, MetaRepo, PlanChangeProposalsRepo, ActivityStreamsRepo, RecoveryMetricsRepo, StrengthProgramStrategiesRepo, StrengthProgramRecommendationsRepo } from '../core/database';
import { serializeStreams } from '../../engine/integrations/streamPack';
import { deflateStreams, loadDeflateCodec } from '../../engine/integrations/streamDeflate';
import { smallSteps } from '../../utils/smallSteps';
import { loadSkillGoals } from '../goals/skillGoals';
import { loadStrengthMilestones } from '../forge/strengthMilestones';
import { readPlaceStore } from '../route/places';
import { loadOwnSpotRows } from '../route/ownSpots';
import { readPassedLengths } from '../../engine/planning/passedLengths';
import { PASSED_LENGTHS_KEY } from '../planning/passedLengths';
import { SESSION_ROUTES_KEY } from '../route/sessionRoutes';
import { leaveOutBuiltInTemplates } from '../core/migrations';
import { readSessionRouteList } from '../core/migrationsSessionRoutes';
import { routesOfSessions } from '../../engine/route/sessionRoute';
import { RoutePlanRepo, SoloPlanRepo } from '../route/routePlan';
import type { StrengthProgramRecommendation } from '../../models/strengthProgram';
import { CURRENT_BACKUP_SCHEMA_VERSION, type AscendBackupEnvelope, type AscendBackupPayloadV5 } from './backupTypes';

export interface BuildEnvelopeOptions {
  // Whether the full series travel along. Left out, the setting "Reeksen in back-up" decides. The copy taken before an
  // import passes false: it only has to undo that import, and the series would make every copy tens of megabytes.
  streams?: boolean;
  // For the tests: the day "the last 2 years" counts back from.
  today?: string;
  // Whether the mornings of the watch travel along. Left out, the setting "Ochtendgetallen in back-up" decides. The
  // copy taken before an import passes false.
  mornings?: boolean;
  // The copy taken before an import is the whole state of that moment: "no places" is written as an empty list, so that
  // putting the copy back removes the places an import brought. A normal backup leaves an empty list out.
  wholeState?: boolean;
  // For the tests: after how long no other run is deflated.
  deflateMs?: number;
}

// Counted from the start of the export, so a slow database takes from it too. Deflating takes about twice as long as
// the older form and a backup has a time limit (manualBackup.ts, autoBackup.ts): after this the other runs go along in
// the older form. A larger file, never no file.
const DEFLATE_BUDGET_MS = 15_000;

export async function buildBackupEnvelope(options: BuildEnvelopeOptions = {}): Promise<AscendBackupEnvelope> {
  const deflateUntil = performance.now() + (options.deflateMs ?? DEFLATE_BUDGET_MS);
  const [programs, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones, goalMilestoneProgress, capabilityEvidence, injuryNotes, settings, goalEngineConfig, strengthProgramStrategies, strengthProgramRecommendations, planChangeProposals, adviceResponses, routePlan, soloPlan] = await Promise.all([
    ProgramsRepo.getAll(),
    SessionTemplatesRepo.stored(),
    PlannedSessionsRepo.getAll(),
    SessionLogsRepo.getAll(),
    TrainingGoalsRepo.getAll(),
    GoalMilestonesRepo.getAll(),
    GoalMilestoneProgressRepo.getAll(),
    CapabilityEvidenceRepo.getAll(),
    InjuryNotesRepo.getAll(),
    SettingsRepo.get(),
    MetaRepo.get<Partial<import('../../models/goalEngineConfig').GoalEngineConfig>>('goalEngineConfig'),
    StrengthProgramStrategiesRepo.getAll(),
    StrengthProgramRecommendationsRepo.getAll(),
    PlanChangeProposalsRepo.getAll(),
    MetaRepo.get<Record<string, unknown>>('adviceResponses'),
    RoutePlanRepo.get(),
    SoloPlanRepo.get(),
  ]);
  const missedMemory = await MetaRepo.get<unknown>(MISSED_MEMORY_KEY);
  const replacedRowsArchive = readReplacedArchive(await MetaRepo.get<unknown>(REPLACED_ROWS_ARCHIVE_KEY));
  const skillGoals = await loadSkillGoals();
  const strengthMilestones = await loadStrengthMilestones();
  const placeStore = await readPlaceStore();
  const ownSpots = await loadOwnSpotRows();
  // Only the routes of a session that still exists. When the list could not be read the field is left out, which never
  // means "no routes".
  let sessionRoutes: ReturnType<typeof readSessionRouteList> | undefined;
  try {
    sessionRoutes = routesOfSessions(readSessionRouteList(await MetaRepo.get<unknown>(SESSION_ROUTES_KEY)), plannedSessions);
  } catch {
    sessionRoutes = undefined;
  }

  const passedLengths = readPassedLengths(await MetaRepo.get<unknown>(PASSED_LENGTHS_KEY));

  const payload: AscendBackupPayloadV5 = {
    version: 5,
    program: programs[0] ?? null,
    // The copy taken before an import holds every row, so that it does not depend on the version that puts it back.
    ...(options.wholeState ? { templates } : leaveOutBuiltInTemplates(templates)),
    plannedSessions,
    sessionLogs,
    trainingGoals,
    goalMilestones,
    goalMilestoneProgress,
    capabilityEvidence,
    injuryNotes,
    // Which logs were in the previous backup belongs to this device. Only the copy taken before an import takes it
    // along, so that putting it back restores the count.
    settings: options.wholeState ? settings : withoutDeviceBookkeeping(settings),
    goalEngineConfig: goalEngineConfig ?? null,
    strengthProgramStrategies,
    ...strengthRecommendationsFor(strengthProgramRecommendations, options.wholeState),
    planChangeProposals,
    adviceResponses: adviceResponses ?? null,
    // Never filled in is stored as null, not as an empty plan, so that a restore does not overwrite a plan on another
    // device with nothing.
    routePlan: routePlan.updatedAt ? routePlan : null,
    soloPlan: soloPlan.updatedAt ? soloPlan : null,
    ...(missedMemory !== undefined ? { missedTraining: resolveMissedMemory(missedMemory) } : {}),
    ...(replacedRowsArchive && replacedRowsArchive.length > 0 ? { replacedRowsArchive } : {}),
    ...(skillGoals.goals.length > 0 || skillGoals.progress.length > 0 ? { skillGoals } : {}),
    ...(strengthMilestones.rows.length > 0 ? { strengthMilestones } : {}),
    ...(ownSpots.length > 0 ? { ownSpots } : {}),
    // An empty list is left out, so that a file never says "no places" and an import of it keeps what the device has.
    ...(placeStore.places.length > 0 || (options.wholeState && placeStore.ok) ? { places: placeStore.places } : {}),
    ...(placeStore.routes.length > 0 || (options.wholeState && placeStore.ok) ? { savedRoutes: placeStore.routes } : {}),
    // The copy taken before an import writes an empty list too.
    ...(sessionRoutes && (sessionRoutes.length > 0 || options.wholeState) ? { sessionRoutes } : {}),
    ...(passedLengths ? { passedLengths } : {}),
  };

  // The full series. The source may not give them again, so by default those of the last two years go along
  // ("all" and "none" are choices). The summary per run (runDetail, bestEffort) is on the log itself and always goes
  // along.
  const choice: StreamsBackup = options.streams === false ? 'none' : options.streams === true ? 'all' : resolveStreamsBackup(settings);
  if (choice !== 'none') {
    // Only the series of a log that still exists: a leftover of a deleted log stays out.
    const logIds = logIdsForBackup(sessionLogs, choice, options.today ?? todayISO());
    const streams = (await ActivityStreamsRepo.getAll()).filter((s) => logIds.has(s.logId));
    const serialized: NonNullable<AscendBackupPayloadV5['activityStreams']> = [];
    // A backup is always made: without the code for deflating, or for a run of an unexpected shape, the series go
    // along as they are. The import reads both forms.
    const codec = streams.length > 0 ? await loadDeflateCodec().catch(() => undefined) : undefined;
    const step = smallSteps();
    for (const s of streams) {
      serialized.push((codec && performance.now() < deflateUntil ? deflateStreams(s, codec) : undefined) ?? serializeStreams(s));
      await step();
    }
    if (serialized.length > 0) payload.activityStreams = serialized;
  }

  // The mornings go along so that they survive when the source stops giving them.
  if (options.mornings ?? resolveMorningBackup(settings)) {
    const mornings = morningsForBackup(await RecoveryMetricsRepo.getAll());
    if (mornings.length > 0) payload.mornings = mornings;
  }

  return {
    backupSchemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
    appVersion: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : undefined,
    createdAt: new Date().toISOString(),
    payload,
  };
}

/**
 * Advice about a strength block that the app makes again at every start and that no screen shows. Only a row somebody
 * accepted goes along; the copy taken before an import holds them all.
 */
function strengthRecommendationsFor(rows: StrengthProgramRecommendation[], all = false): Pick<AscendBackupPayloadV5, 'strengthProgramRecommendations'> {
  const kept = all ? rows : rows.filter((r) => r.resolution === 'accepted');
  return kept.length > 0 || all ? { strengthProgramRecommendations: kept } : {};
}

function withoutDeviceBookkeeping<T extends { lastBackupLogs?: unknown }>(settings: T): T {
  if (!('lastBackupLogs' in settings)) return settings;
  const rest = { ...settings };
  delete rest.lastBackupLogs;
  return rest;
}

/** For the count on Vandaag and at "Back-up". */
export function logIdsInEnvelope(envelope: AscendBackupEnvelope): string[] | undefined {
  const logs = (envelope.payload as { sessionLogs?: unknown }).sessionLogs;
  return Array.isArray(logs) ? logs.map((l) => (l as { id?: unknown }).id).filter((id): id is string => typeof id === 'string') : undefined;
}

export function backupFileName(createdAt: string): string {
  // The double extension is deliberate: a file picker can filter on `.ascend-backup`, while `.json` keeps every system
  // treating the file as plain, readable JSON.
  return `ascend-${localDateOf(createdAt)}.ascend-backup.json`;
}
