// Back-up maken: de envelop en de bestandsnaam (zie backupApply.ts voor de hele stroom).

import { localDateOf, todayISO } from '../utils/dates';
import { logIdsForBackup, resolveStreamsBackup, type StreamsBackup } from '../engine/streamsBackup';
import { morningsForBackup, resolveMorningBackup } from '../engine/morningBackup';
import { MISSED_MEMORY_KEY, resolveMissedMemory } from '../engine/missedTraining';
import { REPLACED_ROWS_ARCHIVE_KEY, readReplacedArchive } from '../engine/replacedRows';
import { ProgramsRepo, SessionTemplatesRepo, PlannedSessionsRepo, SessionLogsRepo, TrainingGoalsRepo, GoalMilestonesRepo, GoalMilestoneProgressRepo, CapabilityEvidenceRepo, InjuryNotesRepo, SettingsRepo, MetaRepo, PlanChangeProposalsRepo, ActivityStreamsRepo, RecoveryMetricsRepo, StrengthProgramStrategiesRepo, StrengthProgramRecommendationsRepo } from './database';
import { serializeStreams } from '../engine/streamPack';
import { loadSkillGoals } from './skillGoals';
import { loadStrengthMilestones } from './strengthMilestones';
import { readPlaceStore } from './places';
import { SESSION_ROUTES_KEY } from './sessionRoutes';
import { readSessionRouteList } from './migrationsSessionRoutes';
import { routesOfSessions } from '../engine/sessionRoute';
import { RoutePlanRepo, SoloPlanRepo } from './routePlan';
import { CURRENT_BACKUP_SCHEMA_VERSION, type AscendBackupEnvelope, type AscendBackupPayloadV5 } from './backupTypes';

// --- export direction --------------------------------------------------------

export interface BuildEnvelopeOptions {
  // Whether the full series travel along. Left out: the setting "Reeksen in back-up" decides
  // (on unless you turned it off). The copy taken before an import passes false: it only
  // has to undo that import, and the series would make every copy tens of megabytes.
  streams?: boolean;
  // For the tests: the day "the last 2 years" counts back from.
  today?: string;
  // Whether the mornings of the watch travel along. Left out: the setting "Ochtendgetallen in
  // back-up" decides (on unless you turned it off). The copy taken before an import passes false.
  mornings?: boolean;
  // The copy taken before an import: it is the whole state of that moment, so "no places" is written as an
  // empty list and putting the copy back removes the places an import brought. A normal back-up leaves an
  // empty list out.
  wholeState?: boolean;
}

export async function buildBackupEnvelope(options: BuildEnvelopeOptions = {}): Promise<AscendBackupEnvelope> {
  const [programs, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones, goalMilestoneProgress, capabilityEvidence, injuryNotes, settings, goalEngineConfig, strengthProgramStrategies, strengthProgramRecommendations, planChangeProposals, adviceResponses, routePlan, soloPlan] = await Promise.all([
    ProgramsRepo.getAll(),
    SessionTemplatesRepo.getAll(),
    PlannedSessionsRepo.getAll(),
    SessionLogsRepo.getAll(),
    TrainingGoalsRepo.getAll(),
    GoalMilestonesRepo.getAll(),
    GoalMilestoneProgressRepo.getAll(),
    CapabilityEvidenceRepo.getAll(),
    InjuryNotesRepo.getAll(),
    SettingsRepo.get(),
    MetaRepo.get<Partial<import('../models/goalEngineConfig').GoalEngineConfig>>('goalEngineConfig'),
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
  // De route per geplande training (storage/sessionRoutes.ts): alleen die van een training die er nog is. Kon de
  // lijst niet gelezen worden, dan staat het veld er niet (nooit "geen routes").
  let sessionRoutes: ReturnType<typeof readSessionRouteList> | undefined;
  try {
    sessionRoutes = routesOfSessions(readSessionRouteList(await MetaRepo.get<unknown>(SESSION_ROUTES_KEY)), plannedSessions);
  } catch {
    sessionRoutes = undefined;
  }

  const payload: AscendBackupPayloadV5 = {
    version: 5,
    program: programs[0] ?? null,
    templates,
    plannedSessions,
    sessionLogs,
    trainingGoals,
    goalMilestones,
    goalMilestoneProgress,
    capabilityEvidence,
    injuryNotes,
    // Welke trainingen in de vorige back-up stonden hoort bij dit toestel (engine/backupSince.ts); alleen de
    // kopie van voor een import neemt het mee, zodat terugzetten de telling terugzet.
    settings: options.wholeState ? settings : withoutDeviceBookkeeping(settings),
    goalEngineConfig: goalEngineConfig ?? null,
    strengthProgramStrategies,
    strengthProgramRecommendations,
    planChangeProposals,
    adviceResponses: adviceResponses ?? null,
    // Never filled in is stored as null, not as an empty plan, so a restore
    // doesn't overwrite a plan on another device with nothing.
    routePlan: routePlan.updatedAt ? routePlan : null,
    soloPlan: soloPlan.updatedAt ? soloPlan : null,
    // Your answers on "Training die niet doorging", only when there are any (engine/missedTraining.ts).
    ...(missedMemory !== undefined ? { missedTraining: resolveMissedMemory(missedMemory) } : {}),
    // De kopie van de vervangen trainingen die de planning weghaalde (engine/replacedRows.ts), alleen als die er is.
    ...(replacedRowsArchive && replacedRowsArchive.length > 0 ? { replacedRowsArchive } : {}),
    // Het doel Vaardigheid, only when there is something (storage/skillGoals.ts).
    ...(skillGoals.goals.length > 0 || skillGoals.progress.length > 0 ? { skillGoals } : {}),
    // De gehaalde krachtmijlpalen, only when there are any (storage/strengthMilestones.ts).
    ...(strengthMilestones.rows.length > 0 ? { strengthMilestones } : {}),
    // Plekken en bewaarde routes, only when there are any (storage/places.ts): an empty list is left out,
    // so a file never says "no places" and an import of it keeps what the device has.
    ...(placeStore.places.length > 0 || (options.wholeState && placeStore.ok) ? { places: placeStore.places } : {}),
    ...(placeStore.routes.length > 0 || (options.wholeState && placeStore.ok) ? { savedRoutes: placeStore.routes } : {}),
    // De route per geplande training, alleen als er een is; de kopie van voor een import schrijft ook een lege lijst.
    ...(sessionRoutes && (sessionRoutes.length > 0 || options.wholeState) ? { sessionRoutes } : {}),
  };

  // The full series of runs and tochten, as base64. They may not be fetchable again from the
  // source, so they go along by default (docs/beslissingen/2026-10-27-run-in-detail-gegevens.md),
  // those of the last 2 years unless you chose all or none
  // (docs/beslissingen/2026-10-31-data-lange-termijn.md). The summary per run (runDetail,
  // bestEffort) is on the log itself and always goes along.
  const choice: StreamsBackup = options.streams === false ? 'none' : options.streams === true ? 'all' : resolveStreamsBackup(settings);
  if (choice !== 'none') {
    // Only the series of a log that still exists: a leftover of a deleted log stays out.
    const logIds = logIdsForBackup(sessionLogs, choice, options.today ?? todayISO());
    const streams = (await ActivityStreamsRepo.getAll()).filter((s) => logIds.has(s.logId));
    // In small steps, so a year of series does not hold the screen still in one long block.
    const serialized = [];
    for (let i = 0; i < streams.length; i++) {
      serialized.push(serializeStreams(streams[i]));
      if (i % 25 === 24) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    if (serialized.length > 0) payload.activityStreams = serialized;
  }

  // The mornings of the watch (date, resting heart rate, HRV, sleep), so they survive when the
  // source stops giving them out (docs/beslissingen/2026-10-31-kansen-stap-0.md).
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

function withoutDeviceBookkeeping<T extends { lastBackupLogs?: unknown }>(settings: T): T {
  if (!('lastBackupLogs' in settings)) return settings;
  const rest = { ...settings };
  delete rest.lastBackupLogs;
  return rest;
}

// De ids van de trainingen in een back-up, voor de telling op Vandaag en bij Back-up (engine/backupSince.ts).
export function logIdsInEnvelope(envelope: AscendBackupEnvelope): string[] | undefined {
  const logs = (envelope.payload as { sessionLogs?: unknown }).sessionLogs;
  return Array.isArray(logs) ? logs.map((l) => (l as { id?: unknown }).id).filter((id): id is string => typeof id === 'string') : undefined;
}

export function backupFileName(createdAt: string): string {
  // Double extension is deliberate (v0.3.2 §File naming): the leading
  // `.ascend-backup` segment is what a future ASCEND-aware file picker or
  // Android/iOS share-sheet integration can filter on, while the trailing
  // `.json` keeps every existing OS/browser/text-editor treating it as
  // plain, previewable JSON — nothing generic breaks on a file it doesn't
  // recognize.
  return `ascend-${localDateOf(createdAt)}.ascend-backup.json`;
}
