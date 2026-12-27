// Turns a backup of any version into the current model.

import { readPassedLengths } from '../../engine/planning/passedLengths';
import { resolveMissedMemory } from '../../engine/week/missedTraining';
import { readReplacedArchive } from '../../engine/forge/program/replacedRows';
import type { Program } from '../../models/program';
import type { SessionTemplate, PlannedSession, SessionLog } from '../../models/training';
import type { Objective, MilestoneProgress } from '../../models/objectives';
import type { TrainingGoal, GoalMilestone, GoalMilestoneProgress } from '../../models/goals';
import type { CapabilityEvidence } from '../../models/capability';
import type { InjuryNote } from '../../models/injury';
import type { AppSettings } from '../core/database';
import type { PlanChangeProposal } from '../../models/planChange';
import type { StrengthProgramStrategy, StrengthProgramRecommendation } from '../../models/strengthProgram';
import { migrateOwnSpots } from '../core/migrationsOwnSpots';
import { migrateGr5ObjectiveData, buildMarathonGoal } from '../../engine/goals/goalMigration';
import { migrateLogCountedSport, migratePlannedFixed, migratePlannedAmount, migratePlannedKindFrom, migrateLogCustomSport, migrateLogRpeAssumed, migrateExport, migrateLogDetail, migrateInjuryNote, migrateLogGymProfile, migrateLogFileDuration, migrateLogLinkedLater, migrateLogExerciseCorrections, migrateLogGymCorrection, migrateLogDayCorrection, migrateLogValueCorrection, migrateLogForgeLog, migrateLogLeftOut, migrateLogBestEffort, migrateLogRunDetail, migrateLogZone2Pieces, migrateLogHrTime, migrateLogHeightCheck, migrateLogGround, migrateActivityStreams, migrateLogManualMeasured, migrateLogSets, migrateLogSetTimes, migrateLogSetAsked, migrateLogSetSkill, migrateLogSetRow, migrateLogSetSuperset, migrateLogSourceSync, migrateLogTrim, migrateTrainingGoals, migratePlanChangeProposal, migrateMornings, migrateSkillGoals, migratePlaces, migrateSavedRoutes, routesOfPlaces, migrateSessionRoutes, unpackProposalTexts, hasDeflatedStreams, LEAN_BACKUP_SCHEMA, restoreBuiltInTemplates, type AscendExport } from '../core/migrations';
import { migrateStrengthMilestones } from '../core/migrationsStrengthMilestones';
import { sanitizeRoutePlan, sanitizeSoloPlan } from '../../engine/route/routePlan';
import { CURRENT_BACKUP_SCHEMA_VERSION, type NormalizedBackupData } from './backupTypes';
import { type BackupDamage, type BackupPart, settingsDamage } from './backupDamage';
import { BackupMessageError } from './backupMessage';
import { isRecord } from '../../utils/guards';
import { isGoalEngineConfig, routePlanFaults, soloPlanFaults } from './backupClean/cleanPlans';
import { cleanSettings } from './backupClean/cleanSettings';
import { type Counter, cleanList, counted, isEvidence, isGoal, isInjury, isMilestone, isObjective, isProgram, isStrategy, isOwnTemplate, isTemplate, isPlanned, cleanPlannedCatchUp, cleanPlannedMerge, isLog, hasId } from './backupClean/cleanRecords';

// The same transform that storage/goals/goalMigration.ts runs on the device, so that restoring an old backup does not
// lose goal progress. It maps every row, because an old file can hold more than one objective.
function migrateLegacyObjectives(
  objectives: Objective[],
  legacyProgress: MilestoneProgress[],
  settings: Partial<AppSettings>,
): { trainingGoals: TrainingGoal[]; goalMilestones: GoalMilestone[]; goalMilestoneProgress: GoalMilestoneProgress[] } {
  const trainingGoals: TrainingGoal[] = [];
  const goalMilestones: GoalMilestone[] = [];
  const goalMilestoneProgress: GoalMilestoneProgress[] = [];

  for (const objective of objectives) {
    const migrated = migrateGr5ObjectiveData(objective, legacyProgress);
    trainingGoals.push(migrated.goal);
    goalMilestones.push(...migrated.milestones);
    goalMilestoneProgress.push(...migrated.progress);
  }

  const marathonGoal = buildMarathonGoal(settings.marathonRaceType, settings.marathonTargetDate, settings.marathonTargetTimeMinutes);
  if (marathonGoal) trainingGoals.push(marathonGoal);

  return { trainingGoals, goalMilestones, goalMilestoneProgress };
}

interface RawSource {
  createdAt: string;
  // Only when the time really was in the file (NormalizedBackupData.fileCreatedAt).
  fileCreatedAt?: string;
  sourceBackupSchemaVersion: number;
  raw: Record<string, unknown>;
  // V1 and the flat export carry objectives and milestoneProgress instead of goal-engine records.
  legacyGoals: boolean;
  hasCapability: boolean;
  hasV4Extras: boolean;
  hasV5Extras: boolean;
  // What the steps before this one could not read.
  skippedBefore?: number;
  ownCopy?: boolean;
}

function buildNormalized({ createdAt, fileCreatedAt, sourceBackupSchemaVersion, raw, legacyGoals, hasCapability, hasV4Extras, hasV5Extras, skippedBefore = 0, ownCopy = false }: RawSource): NormalizedBackupData {
  const skipped: Counter = { n: skippedBefore };
  const parts: BackupDamage['parts'] = {};
  // A copy of the device itself goes back as it was, also a row that a file may not bring.
  const strict = (check: (v: unknown) => boolean) => (ownCopy ? hasId : check);
  // Runs one reading, and names the part when something of it had to be dropped.
  const reading = <T>(part: BackupPart, read: (counter: Counter) => T): T => {
    const own: Counter = { n: 0 };
    const value = read(own);
    if (own.n > 0) parts[part] = true;
    skipped.n += own.n;
    return value;
  };
  const list = <T>(part: BackupPart, valid: (v: unknown) => boolean): T[] | undefined => reading(part, (c) => cleanList<T>(raw[part], valid, c));
  // For what is one whole: there or not, and never half.
  const whole = <T>(part: BackupPart, value: T | undefined | null): T | undefined => reading(part, (c) => {
    if (value == null && raw[part] != null) c.n++;
    return value ?? undefined;
  });
  const templates = list<SessionTemplate>('templates', ownCopy ? isOwnTemplate : isTemplate);
  const plannedSessions = reading('plannedSessions', (c) => cleanList<PlannedSession>(raw.plannedSessions, isPlanned, c)?.map((row) => counted(row, c, (s) => migratePlannedKindFrom(migratePlannedAmount(migratePlannedFixed(cleanPlannedMerge(cleanPlannedCatchUp(s))))))));
  const sessionLogs = list<SessionLog>('sessionLogs', isLog)?.map(migrateLogManualMeasured).map(migrateLogSets).map(migrateLogSetTimes).map(migrateLogSetAsked).map(migrateLogSetSkill).map(migrateLogSetRow).map(migrateLogSetSuperset).map(migrateLogDetail).map(migrateLogTrim).map(migrateLogSourceSync).map(migrateLogGymProfile).map(migrateLogFileDuration).map(migrateLogForgeLog).map(migrateLogLeftOut).map(migrateLogBestEffort).map(migrateLogRunDetail).map(migrateLogZone2Pieces).map(migrateLogHrTime).map(migrateLogHeightCheck).map(migrateLogGround).map(migrateLogRpeAssumed).map(migrateLogCountedSport).map(migrateLogCustomSport).map(migrateLogLinkedLater).map(migrateLogExerciseCorrections).map(migrateLogGymCorrection).map(migrateLogDayCorrection).map(migrateLogValueCorrection);
  const injuryNotes = reading('injuryNotes', (c) => cleanList<InjuryNote>(raw.injuryNotes, strict(isInjury), c)?.map((row) => counted(row, c, migrateInjuryNote)));
  const capabilityEvidence = hasCapability ? list<CapabilityEvidence>('capabilityEvidence', strict(isEvidence)) : undefined;
  // Without the built-in templates the file names, a planned training can point at nothing.
  if (skippedBefore > 0) parts.templates = true;
  const settings = reading('settings', (c) => cleanSettings(raw.settings, c));
  const program = whole('program', strict(isProgram)(raw.program) ? (raw.program as unknown as Program) : null) ?? null;

  let trainingGoals: TrainingGoal[] | undefined;
  let goalMilestones: GoalMilestone[] | undefined;
  let goalMilestoneProgress: GoalMilestoneProgress[] | undefined;
  if (legacyGoals) {
    const objectives = reading('trainingGoals', (c) => cleanList<Objective>(raw.objectives, isObjective, c));
    // The marathon goal is made from the settings, so a damaged one there damages the goals.
    const wrote = isRecord(raw.settings) ? raw.settings : {};
    if ((raw.settings != null && !settings) || (['marathonRaceType', 'marathonTargetDate', 'marathonTargetTimeMinutes'] as const).some((k) => wrote[k] != null && settings?.[k] === undefined)) parts.trainingGoals = true;
    if (objectives !== undefined) {
      const migrated = migrateLegacyObjectives(objectives, reading('goalMilestoneProgress', (c) => cleanList<MilestoneProgress>(raw.milestoneProgress, hasId, c)) ?? [], settings ?? {});
      trainingGoals = migrated.trainingGoals;
      goalMilestones = migrated.goalMilestones;
      goalMilestoneProgress = migrated.goalMilestoneProgress;
    }
  } else {
    trainingGoals = list<TrainingGoal>('trainingGoals', strict(isGoal));
    goalMilestones = list<GoalMilestone>('goalMilestones', strict(isMilestone));
    goalMilestoneProgress = list<GoalMilestoneProgress>('goalMilestoneProgress', hasId);
  }

  const normalized: NormalizedBackupData = {
    createdAt,
    ...(fileCreatedAt !== undefined ? { fileCreatedAt } : {}),
    sourceBackupSchemaVersion,
    program,
    templates: templates ?? [],
    plannedSessions: plannedSessions ?? [],
    sessionLogs: sessionLogs ?? [],
    trainingGoals: trainingGoals ?? [],
    goalMilestones: goalMilestones ?? [],
    goalMilestoneProgress: goalMilestoneProgress ?? [],
    capabilityEvidence: capabilityEvidence ?? [],
    injuryNotes: injuryNotes ?? [],
    settings: settings ?? {},
    present: {
      program_and_templates: templates !== undefined,
      training_history: sessionLogs !== undefined,
      planned_schedule: plannedSessions !== undefined,
      objectives_and_milestones: trainingGoals !== undefined,
      capability_evidence: capabilityEvidence !== undefined,
      injuries: injuryNotes !== undefined,
      app_settings: settings !== undefined,
    },
    skippedInvalid: 0,
  };

  if (hasV4Extras) {
    normalized.goalEngineConfig = whole('goalEngineConfig', (ownCopy ? isRecord(raw.goalEngineConfig) : isGoalEngineConfig(raw.goalEngineConfig)) ? (raw.goalEngineConfig as NormalizedBackupData['goalEngineConfig']) : null);
    normalized.strengthProgramStrategies = list<StrengthProgramStrategy>('strengthProgramStrategies', strict(isStrategy));
    normalized.strengthProgramRecommendations = list<StrengthProgramRecommendation>('strengthProgramRecommendations', hasId);
    normalized.planChangeProposals = list<PlanChangeProposal>('planChangeProposals', hasId)?.map(migratePlanChangeProposal);
    normalized.adviceResponses = whole('adviceResponses', isRecord(raw.adviceResponses) ? raw.adviceResponses : null);
  }

  if (hasV5Extras) {
    // A plan that cannot be read is dropped, never half restored.
    normalized.routePlan = whole('routePlan', sanitizeRoutePlan(raw.routePlan));
    normalized.soloPlan = whole('soloPlan', sanitizeSoloPlan(raw.soloPlan));
    reading('routePlan', (c) => { c.n += normalized.routePlan ? routePlanFaults(raw.routePlan) : 0; });
    reading('soloPlan', (c) => { c.n += normalized.soloPlan ? soloPlanFaults(raw.soloPlan) : 0; });
    // Set by set: a damaged one is dropped and counted. No key means the file has none and the device keeps its own.
    const streams = migrateActivityStreams(raw.activityStreams);
    if (streams.list) normalized.activityStreams = streams.list;
    skipped.n += streams.skipped;
    if (streams.skipped > 0) normalized.skippedStreams = streams.skipped;
  }
  normalized.missedTraining = reading('missedTraining', (c) => {
    if (raw.missedTraining == null) return undefined;
    if (!isRecord(raw.missedTraining)) {
      c.n++;
      return undefined;
    }
    const memory = resolveMissedMemory(raw.missedTraining);
    for (const key of ['notNow', 'auto', 'declined']) if (raw.missedTraining[key] !== undefined) cleanList(raw.missedTraining[key] ?? '', (v) => typeof v === 'string', c);
    const { declinedOn, notNowOn } = raw.missedTraining;
    if (declinedOn != null) c.n += isRecord(declinedOn) ? Object.keys(declinedOn).length - Object.keys(memory.declinedOn ?? {}).length : 1;
    if (notNowOn != null && memory.notNowOn === undefined) c.n++;
    return memory;
  });
  normalized.replacedRowsArchive = reading('replacedRowsArchive', (c) => {
    if (raw.replacedRowsArchive == null) return undefined;
    const archive = readReplacedArchive(raw.replacedRowsArchive);
    const rows = (batches: unknown): number => (Array.isArray(batches) ? batches.reduce((n: number, b) => n + (isRecord(b) && Array.isArray(b.rows) ? b.rows.length : 1), 0) : 1);
    c.n += rows(raw.replacedRowsArchive) - (archive ? rows(archive) : 0);
    return archive && archive.length > 0 ? archive : undefined;
  });
  {
    const mornings = migrateMornings(raw.mornings);
    if (mornings.list) normalized.mornings = mornings.list;
    reading('mornings', (c) => { c.n += mornings.skipped; });
  }

  {
    const skill = migrateSkillGoals(raw.skillGoals);
    if (skill.store) normalized.skillGoals = skill.store;
    reading('skillGoals', (c) => { c.n += skill.skipped; });
  }

  {
    const milestones = migrateStrengthMilestones(raw.strengthMilestones);
    if (milestones.store) normalized.strengthMilestones = milestones.store;
    reading('strengthMilestones', (c) => { c.n += milestones.skipped; });
  }

  {
    const own = migrateOwnSpots(raw.ownSpots);
    if (own.list) normalized.ownSpots = own.list;
    skipped.n += own.skipped;
  }

  // A list of which nothing could be read counts as "not in this file", so that damaged rows never empty the device.
  // Only a list that was empty in the file itself (the pre-import copy) says "no places". A route of a place that is
  // not in the same file is dropped and counted; a file with only routes is checked against the places of the device at
  // the import (storage/integrations/backupPreview.ts).
  {
    const places = migratePlaces(raw.places);
    const readable = (list: unknown[] | undefined, source: unknown): boolean => !!list && (list.length > 0 || (Array.isArray(source) && source.length === 0));
    if (readable(places.list, raw.places)) normalized.places = places.list;
    reading('places', (c) => { c.n += places.skipped; });
    const routes = migrateSavedRoutes(raw.savedRoutes);
    reading('savedRoutes', (c) => { c.n += routes.skipped; });
    if (routes.list && readable(routes.list, raw.savedRoutes)) {
      const kept = normalized.places ? routesOfPlaces(routes.list, normalized.places) : routes.list;
      skipped.n += routes.list.length - kept.length;
      normalized.savedRoutes = kept;
    }
  }

  // Like the places: a list of which nothing could be read counts as "not in this file", and only a list that was empty
  // in the file says "no routes".
  {
    const routes = migrateSessionRoutes(raw.sessionRoutes);
    skipped.n += routes.skipped;
    if (routes.list && (routes.list.length > 0 || (Array.isArray(raw.sessionRoutes) && raw.sessionRoutes.length === 0))) normalized.sessionRoutes = routes.list;
  }

  const passedLengths = readPassedLengths(raw.passedLengths);
  if (passedLengths) normalized.passedLengths = passedLengths;
  else if (raw.passedLengths !== undefined) skipped.n++;

  // An older backup lacks the kind, data and importance of a goal. The main goal is the one with milestones.
  normalized.trainingGoals = migrateTrainingGoals(normalized.trainingGoals, new Set(normalized.goalMilestones.map((m) => m.goalId)), normalized.routePlan, { ladderKnown: false });

  if (trainingGoals && !goalMilestones) normalized.milestonesAbsent = true;
  if (Object.keys(parts).length > 0) {
    normalized.damaged = { parts, ...settingsDamage(raw.settings, settings, (s) => { const c: Counter = { n: 0 }; cleanSettings(s, c); return c.n; }) };
  }
  normalized.skippedInvalid = skipped.n;
  return normalized;
}

/**
 * For the text of a file use `openBackupText` (backupOpen.ts), which first opens the watch series. `ownCopy`: the copy
 * this device made before an import.
 */
export function normalizeBackupToCurrentModel(raw: unknown, { ownCopy = false }: { ownCopy?: boolean } = {}): NormalizedBackupData {
  if (!isRecord(raw)) {
    throw new BackupMessageError('Kon het bestand niet lezen. Is dit een geldig ASCEND-back-upbestand (.json)? Er is niets gewijzigd.');
  }
  const obj = raw;

  if (typeof obj.backupSchemaVersion === 'number' && isRecord(obj.payload)) {
    if (obj.backupSchemaVersion > CURRENT_BACKUP_SCHEMA_VERSION) {
      throw new BackupMessageError(
        `Deze back-up komt van een nieuwere versie van ASCEND (schema v${obj.backupSchemaVersion}). Werk de app bij voordat je hem importeert. Er is niets gewijzigd.`,
      );
    }
    // From schema 6 on the texts of the proposals come back from the table in the file
    // (storage/core/migrationsCompact.ts).
    const withTexts = obj.backupSchemaVersion >= 6 ? unpackProposalTexts(obj.payload) : obj.payload;
    const { payload, skipped } = obj.backupSchemaVersion >= LEAN_BACKUP_SCHEMA ? restoreBuiltInTemplates(withTexts) : { payload: withTexts, skipped: 0 };
    // A mistake in the code, never in the file: read like this every run would count as damaged.
    if (hasDeflatedStreams(payload)) throw new Error('read this backup with openBackupText');
    const createdAt = typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString();
    const version = payload.version;
    if (version !== 1 && version !== 2 && version !== 3 && version !== 4 && version !== 5) {
      throw new BackupMessageError('Deze back-up heeft een onbekende gegevensversie en kan niet worden geïmporteerd. Er is niets gewijzigd.');
    }
    return buildNormalized({
      createdAt,
      fileCreatedAt: typeof obj.createdAt === 'string' ? obj.createdAt : undefined,
      sourceBackupSchemaVersion: obj.backupSchemaVersion,
      raw: payload,
      legacyGoals: version === 1,
      // V1 and V2 are from before capability evidence existed, so it is absent, not lost.
      hasCapability: version >= 3,
      hasV4Extras: version >= 4,
      hasV5Extras: version >= 5,
      skippedBefore: skipped,
      ownCopy,
    });
  }

  // The flat export from before the envelope (storage/core/migrations.ts).
  if (typeof obj.schemaVersion === 'number' && typeof obj.exportDate === 'string') {
    const migrated = migrateExport(obj as unknown as AscendExport) as unknown as Record<string, unknown> & { exportDate: string };
    return buildNormalized({
      createdAt: migrated.exportDate,
      fileCreatedAt: migrated.exportDate,
      sourceBackupSchemaVersion: 0,
      raw: migrated,
      legacyGoals: true,
      hasCapability: false,
      hasV4Extras: false,
      hasV5Extras: false,
    });
  }

  throw new BackupMessageError('Kon het bestand niet herkennen als een ASCEND-back-upbestand. Er is niets gewijzigd.');
}

/**
 * JSON.parse with a message the user can act on. A file cut off halfway (a failed download, a sync conflict) is the
 * common case.
 */
export function parseBackupText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new BackupMessageError('Dit bestand is beschadigd of onvolledig: het is geen geldige back-up. Er is niets gewijzigd.');
  }
}
