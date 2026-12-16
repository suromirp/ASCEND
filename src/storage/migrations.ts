// Migration scaffold. V1 only knows schema version 1, so this is a pass
// through with a guard rail — but the shape (versioned export, a migrate
// function keyed on the version found in the file) is what every future
// migration will slot into, so an export made today keeps opening in
// ASCEND years from now.
//
// SessionTemplate.roles (2026-10-26) needs no step: the field is optional and
// additive, and engine/templateRoles.ts falls back to the roles of the id when
// it is missing or not a list, so an older backup imports as before.
//
// SetLog.seconds, band and clean (calisthenics, 2026-11-09) follow repsAsked: optional and additive, so
// the version stays; migrateLogSetSkill drops a damaged value on import and an older file reads the same.
//
// The goal Vaardigheid (calisthenics F4e, 2026-11-09) lives in its own optional `skillGoals` (goals and the
// append-only cleared steps), like `missedTraining`: optional and additive, so the version stays.
// migrateSkillGoals drops a damaged goal or row (unknown ladder, step outside it) and never throws.
//
// SkillGoal.general (2026-11-09, het doel Algemeen sterk met eigen gewicht) needs no step either: optional and
// additive, on a goal with ladderId 'algemeen' that an older app hides and keeps unchanged. A goal without it reads
// exactly as before; migrationsSkill.ts#readGeneral cleans the ladder list and the baseline, keeps unknown ladders
// and newer fields, and drops the goal (counted as skipped) when `general` is broken.
//
// PlanChangeItem.replacesSessionId (2026-11-09, weghaling met toevoeging) needs no step: optional and additive, only
// on an 'add' in a proposal, never read by applyPlanChangeItems. An older proposal without it reads the same.
//
// Plekken en bewaarde routes (2026-11-11, docs/beslissingen/2026-11-11-plekken-opslag.md) live in two optional
// fields, `places` and `savedRoutes`, like `skillGoals`: optional and additive, so the version stays. A file
// without them keeps the places of the device; migratePlaces and migrateSavedRoutes drop a damaged place or
// route (counted as skipped) and never throw. The old Vast punt (`routeStartPoint`, device only) becomes the
// place Thuis once at boot (storage/places.ts#migrateStartPointToHome), not here: it was never in a file.
//
// Krachtmijlpalen (Krachtblok-wizard fase 4, 2026-12-06) live in the optional `strengthMilestones`, like
// `skillGoals`: optional and additive, so the version stays. migrationsStrengthMilestones.ts drops a damaged row
// (counted), keeps unknown fields and figures, and an import always merges (the device wins, rows only added).
// StrengthMilestoneRow.recordedAt and LevelEntry.at (2026-12-07, a choice and a milestone on the same day) need no
// step either: optional ISO moments; a row or entry without one reads by its day as before, a broken one is ignored.

// Samenvoegen en bijvullen (I-382 stap 1, 2026-12-12, docs/beslissingen/2026-12-12-samenvoegen-basis.md):
// PlannedSession.forgeAdd en PlannedSession.mergedInto need no step. Both are optional and additive, plan and not
// history (no log changes), like `catchUp` and `fixed`: an older backup has neither and imports as before, so the
// version stays. A damaged value is dropped on import and the row stays (backupClean.ts#cleanPlannedMerge, in the
// chain of backupNormalize.ts); whether a merge still holds is always derived (engine/sessionMerge.ts#mergedGuestIds),
// never read from the field alone, so a half restored pair simply reads as missed again.
// Het krachtdoel `uiterlijk` heet `hypertrofie` (2026-12-12, I-386, label Hypertrofie (spieropbouw)). Geen stap en geen
// hogere schemaVersion: `strengthModel.strengthAim` is een optionele waarde. Lezen: `strengthSettings.ts#readStrengthAim`
// maakt van `uiterlijk` hypertrofie (normalizeStrengthSettings en dus de back-upimport, en parseConcept voor het concept
// van de Krachtblok-wizard); schrijven: alleen `hypertrofie`. Een oude back-up importeert dus als hypertrofie, zonder dat
// het telt als kapotte waarde. Een oudere app-versie kent de nieuwe waarde niet en valt terug op het advies, dat daar
// `uiterlijk` was: hetzelfde doel. Logs, planningen en historie blijven ongemoeid; de andere id's blijven.

// Schema 6 of the envelope (I-63, 2026-11-16): the file is smaller, the data the same. Texts that repeat in
// proposals stand once in `proposalTexts` and the proposals point to them; every record is on one line. The
// reading step is migrationsCompact.ts#unpackProposalTexts (backupNormalize.ts runs it for schema 6 and up), so a
// v6 file imports to exactly the database it was made from, and every v5 file or older reads as before.

// Route per geplande training (2026-11-25, I-160, docs/beslissingen/2026-11-24-route-per-training.md) lives in its
// own optional field `sessionRoutes` (one list in meta, keyed by PlannedSession.id), like `places`: optional and
// additive, so the version stays 6 and a file without it keeps the routes of the device. migrateSessionRoutes drops a
// damaged route (counted as skipped) and never throws. PlannedSession itself does not change shape.
export { migrateSessionRoutes, readSessionRoute, readSessionRouteList } from './migrationsSessionRoutes';

// Je eigen beenindex (2026-11-26, Rooster ronde 6, docs/beslissingen/2026-11-26-beenindex-leert.md) lives in three
// optional fields of the settings: `legAnswers` (benenantwoorden die uit de 60 ochtendchecks vallen, 180 dagen),
// `legFactorLog` (elk besluit over de factor, alleen toevoegen) and `legIndexLearning` ('aan' or 'uit'). Optional and
// additive, so the version stays 6: a file without them imports as before and gives the standard index (factor 1).
// MorningCheckIn.legsFrom is optional too; an older check without it reads by the rule of the old proposal.
// migrateLegAnswers and migrateLegFactorLog drop a damaged row (counted as skipped) and never throw.
export { migrateLegAnswers, migrateLegFactorLog, MAX_LEG_ANSWERS, MAX_LEG_FACTOR_LOG } from './migrationsLegIndex';

// Het verloop van drempel en maximum (2026-12-13, I-423, docs/onderzoek/Hartslagankers en hoe ze automatisch kloppen.md):
// de optionele lijst `heartRateHistory` en de instelling `anchorLines` in de instellingen, alleen toevoegen, optioneel en
// additief, dus het schemanummer blijft; een oudere back-up importeert zoals eerst, zonder verloop (het getal heeft dan
// geen herkomst en de regel zegt dat). De antwoorden op Zones bijwerken (`zoneAnswers`) lezen als eerste regels mee,
// zonder kopie (engine/heartAnchors.ts#anchorHistory). migrateHeartRateHistory laat een kapotte regel vallen en telt hem;
// migrateHeartRateValues toetst de getallen in `heartRate` op de grenzen van engine/inputLimits.ts en laat wat niet past
// vallen. Nooit een fout.
// I-424 stap 2 (2026-12-13): het verloop kent ook `restingHr` en de bron `ochtenden`, een regel kan `auto` en `against`
// dragen, en de instellingen `sourceAnchors`, `anchorNoticeSeen` en `sourceMaxApplied` kwamen erbij. Alles optioneel en additief, het
// schemanummer blijft; een onbekende waarde valt weg bij het inlezen (storage/backupClean.ts).
// I-424 stap 3 (2026-12-13): de instelling `ownMaxHr` (maximum uit je eigen lopen) kwam erbij, en `sourceMaxApplied` krijgt
// ook de sleutel 'eigen logs'. Optioneel en additief, het schemanummer blijft; een onbekende waarde valt weg bij het inlezen.

// Schema 7 (Doel afsluiten, 2026-12-03, docs/ontwerp/Doel afsluiten 2026-12-03.md): TrainingGoal.closing, de uitslag,
// het herstel en wat na het doel komt. Een optioneel veld: de stap valideert om te tonen, nooit om op te schonen
// (docs/werkbriefjes/doelen.md). migrateTrainingGoal laat de ruwe waarde staan; elke lezer gaat door
// engine/goalClosing.ts#readGoalClosing, dat een kapotte afsluiting als geen afsluiting leest. Een bestand van
// schema 6 of ouder heeft het veld niet en importeert zoals eerst; een ouder ASCEND zegt bij een bestand van
// schema 7 "werk de app bij" in plaats van het doel zonder uitslag te tonen.

export { CURRENT_SCHEMA_VERSION, migrateV1toV2, migrateExport } from './migrationsSchema';
export { packProposalTexts, unpackProposalTexts } from './migrationsCompact';
export type { PackedProposals } from './migrationsCompact';
export type { AscendExport } from './migrationsSchema';
// Andere soort (I-451, 2026-12-14): `PlannedSession.kindFrom` is optioneel en additief, dus het schemanummer blijft. Een
// oudere back-up importeert zoals eerst; een kapotte waarde valt weg bij het inlezen en de rij blijft (migratePlannedKindFrom).
export { migratePlannedKindFrom } from './migrationsPlanning';
export { migrateLeavePeriods, readWeekShape, migratePlanChangeProposal, migrateDirection, migrateGoalWithoutDate, migrateWaveSettings, migrateStartChoices, migrateCalmStart, migrateRaceLeadIn, migrateSessionCap } from './migrationsPlanning';
export { migrateNightJudgments, migrateLegEaseDays, migrateSweatEntries, migrateSweatPre, migrateInjuryNote, migrateWeeklyHealthCheck, migrateMornings, migrateExternalOneRm, migrateWeightEntries, dedupeInfluencesByPlace, migrateInfluences } from './migrationsBody';
export { migrateManualMeasured, migrateLogManualMeasured, migrateLogGymProfile, migrateLogFileDuration, migrateLogLinkedLater, migrateLogExerciseCorrections, migrateLogGymCorrection, migrateLogForgeLog, migrateLogBestEffort, migrateTestJudgments, migrateZoneAnswers, migrateStrapWorn, migrateLogSetTimes, migrateLogSets, migrateLogSetAsked, migrateLogSetSkill, migrateLogSetRow } from './migrationsLogs';
export { cleanNavigationSettings, migrateCardsAboveMission, migrateDataSettings, migrateAutoBackupSettings, migrateHealthConnectState, migrateShortTestSeries, migrateFirstSheet, migrateHolidaySettings } from './migrationsSettings';
// Langer maken voor de rit (I-185): `routeLongerForDrive` en `routeLongerDeclined` in de instellingen, optioneel en additief,
// dus het schemanummer blijft; een oudere back-up importeert zoals eerst.
export { migrateLongerForDrive } from './migrationsSettings';
// Oudere lopen ophalen (2026-12-07, I-327, docs/beslissingen/2026-12-07-oudere-lopen-ophalen.md): `oldRunsMonths` in de
// instellingen, optioneel en additief, dus het schemanummer blijft; een oudere back-up krijgt het advies (een jaar).
// De lopen zelf worden gewone SessionLogs met een externalId: hun vorm verandert niet.
export { migrateOldRunsMonths } from './migrationsSettings';
// Vervangen trainingen weg (2026-12-10, I-351, docs/beslissingen/2026-12-10-vervangen-trainingen-weg.md): het
// back-upveld `replacedRowsArchive` (kopie in meta) en `PlanLock.wasYours` zijn optioneel en additief, dus het
// schemanummer blijft. Een oudere back-up importeert zoals eerst; de planningsronde ruimt de rijen daarna opnieuw op.
export { migrateSportHandling, migrateSportCounting, migrateLogCountedSport, migratePlannedFixed, migrateKindAmount, migratePlannedAmount, migrateCustomSports, migrateLogCustomSport, migrateLogRpeAssumed } from './migrationsSports';
// Een voorstel na een zware sport (I-23 punt 10): `sportRestOffers` en `sportRestKeep` in de instellingen, optioneel en
// additief, dus het schemanummer blijft; een oudere back-up importeert zoals eerst.
export { migrateSportRestOffers, migrateSportRestKeep } from './migrationsSports';
export { migrateHeartRateHistory, migrateHeartRateValues } from './migrationsHeartAnchors';
export { migrateActivityDetail, migrateLogDetail, migrateLogRunDetail, migrateActivityStreams, migrateSessionTrim, migrateLogTrim, migrateSourceSync, migrateLogSourceSync, migrateLogZone2Pieces, migrateLogHrTime, migrateLogHeightCheck } from './migrationsLogDetail';
export { readGoalDetails, readGoalKind, readGoalPriority, priorityFromPlanRole, routePlanUsesTent, migrateTrainingGoal, readAcceptedConflicts, migrateTrainingGoals } from './migrationsGoals';
export type { GoalKindContext } from './migrationsGoals';
export { migrateSkillGoals, readSkillGoalStore } from './migrationsSkill';
export type { SkillGoalsRead } from './migrationsSkill';
export { migratePlaces, migrateSavedRoutes, routesOfPlaces, readPlaceList, readSavedRouteList } from './migrationsPlaces';
export type { PlacesRead, SavedRoutesRead } from './migrationsPlaces';
export { migrateStrengthMilestones, readStrengthMilestoneStore, mergeStrengthMilestoneStores } from './migrationsStrengthMilestones';
export type { StrengthMilestonesRead } from './migrationsStrengthMilestones';
