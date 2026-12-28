// The one door to the steps that read a backup or an older stored form. An optional, added field needs no higher
// schema version: a file without it imports as before, a damaged value is dropped and counted, and a step never throws.

// Schema 6 of the backup writes a text that proposals repeat only once. `unpackProposalTexts` reads it back to
// exactly the same data.

export { migrateSessionRoutes } from './migrationsSessionRoutes';

export { migrateLegAnswers, migrateLegFactorLog } from './migrationsLegIndex';

// Schema 7 added the optional `TrainingGoal.closing`. The step keeps the raw value; every reader goes through
// `readGoalClosing`, which reads a damaged closing as none. The number is higher so that an older ASCEND asks for an
// update instead of showing the goal without its result.

// Schema 8 deflates the watch series and names built-in templates by id. `openDeflatedStreams` and
// `restoreBuiltInTemplates` give the same rows back.

export { CURRENT_SCHEMA_VERSION, migrateV1toV2, migrateExport } from './migrationsSchema';
export { packProposalTexts, unpackProposalTexts } from './migrationsCompact';
export { LEAN_BACKUP_SCHEMA, hasDeflatedStreams, openDeflatedStreams, leaveOutBuiltInTemplates, restoreBuiltInTemplates } from './migrationsLean';
export type { AscendExport } from './migrationsSchema';
export { migratePlannedKindFrom } from './migrationsPlanning';
export { migrateLeavePeriods, readWeekShape, migratePlanChangeProposal, migrateDirection, migrateGoalWithoutDate, migrateWaveSettings, migrateStartChoices, migrateCalmStart, migrateRaceLeadIn, migrateSessionCap } from './migrationsPlanning';
export { migrateNightJudgments, migrateLegEaseDays, migrateSweatEntries, migrateSweatPre, migrateInjuryNote, migrateWeeklyHealthCheck, migrateMornings, migrateExternalOneRm, migrateWeightEntries, dedupeInfluencesByPlace, migrateInfluences } from './migrationsBody';
export { migrateManualMeasured, migrateLogManualMeasured, migrateLogGymProfile, migrateLogFileDuration, migrateLogLinkedLater, migrateLogExerciseCorrections, migrateLogGymCorrection, migrateLogDayCorrection, migrateLogValueCorrection, migrateLogForgeLog, migrateLogLeftOut, migrateLogBestEffort, migrateTestJudgments, migrateZoneAnswers, migrateStrapWorn, migrateLogSetTimes, migrateLogSets, migrateLogSetAsked, migrateLogSetSkill, migrateLogSetRow, migrateLogSetSuperset } from './migrationsLogs';
export { cleanNavigationSettings, migrateCardsAboveMission, migrateDataSettings, migrateAutoBackupSettings, migrateHealthConnectState, migrateShortTestSeries, migrateFirstSheet, migrateHolidaySettings } from './migrationsSettings';
export { migrateLongerForDrive, migrateWithoutRoute } from './migrationsSettings';
export { migrateWatchLeads } from './migrationsSettings';
export { migrateOldRunsMonths } from './migrationsSettings';
export { migrateSportHandling, migrateSportCounting, migrateLogCountedSport, migratePlannedFixed, migrateKindAmount, migratePlannedAmount, migrateCustomSports, migrateLogCustomSport, migrateLogRpeAssumed } from './migrationsSports';
export { migrateSportRestOffers, migrateSportRestKeep } from './migrationsSports';
export { migrateHeartRateHistory, migrateHeartRateValues } from './migrationsHeartAnchors';
export { migrateActivityDetail, migrateLogDetail, migrateLogRunDetail, migrateActivityStreams, migrateSessionTrim, migrateLogTrim, migrateSourceSync, migrateLogSourceSync, migrateLogZone2Pieces, migrateLogHrTime, migrateLogHeightCheck, migrateLogGround } from './migrationsLogDetail';
export { readGoalDetails, readGoalKind, readGoalPriority, priorityFromPlanRole, routePlanUsesTent, migrateTrainingGoal, readAcceptedConflicts, migrateTrainingGoals } from './migrationsGoals';
export { migrateSkillGoals, readSkillGoalStore } from './migrationsSkill';
export { migratePlaces, migrateSavedRoutes, routesOfPlaces } from './migrationsPlaces';
