import type { MissedMemory } from '../engine/missedTraining';
import type { ReplacedRowsBatch } from '../engine/replacedRows';
import type { SkillGoalStore } from '../models/skillGoals';
import type { StrengthMilestoneStore } from '../models/strengthMilestone';
import type { Place, SavedRoute } from '../models/place';
import type { SessionRoute } from '../models/sessionRoute';
// ASCEND — Backup / Import / Restore domain types
//
// Implements ASCEND Technical Architecture v0.3.2's backup/import/restore
// design. V2 (Phase 1) added TrainingGoal/GoalMilestone/GoalMilestoneProgress
// now that the goal engine foundation exists, replacing the legacy
// Objective/MilestoneProgress fields V1 carried. V3 (Phase 2) adds manual
// CapabilityEvidence (baseline-question answers) — the only capability
// data ever persisted (direct/derived/proxy evidence stays a derived read
// model, see engine/capability.ts) but real user input all the same, and
// worth not silently losing on export/restore. Each version is exactly
// "one more union member without redesigning this file", as V1's own
// original comment anticipated. PlanPolicy still doesn't carry
// 'recalculate_plan' — that still depends on a later phase's recompute
// pipeline.
//
// Lives under storage/, not models/, on purpose: this is a serialization
///persistence-schema concern, not a core domain concept — models/ has no
// IndexedDB-shaped types today (AppSettings itself lives in
// storage/database.ts for the same reason), and this file already needs to
// import that type.

import type { Program } from '../models/program';
import type { SessionTemplate, PlannedSession, SessionLog } from '../models/training';
import type { Objective, MilestoneProgress } from '../models/objectives';
import type { TrainingGoal, GoalMilestone, GoalMilestoneProgress } from '../models/goals';
import type { CapabilityEvidence } from '../models/capability';
import type { InjuryNote } from '../models/injury';
import type { PlanChangeProposal } from '../models/planChange';
import type { StrengthProgramStrategy, StrengthProgramRecommendation } from '../models/strengthProgram';
import type { GoalEngineConfig } from '../models/goalEngineConfig';
import type { ActivityStreams, SerializedActivityStreams } from '../models/activityStreams';
import type { RecoveryMetric } from '../models/metrics';
import type { BackupMorning } from '../engine/morningBackup';
import type { RoutePlan, SoloPlan } from '../models/routePlan';
import type { AppSettings } from './database';

// --- Backup envelope & versioned payload -----------------------------------

// 6 (I-63): the same payload (version 5), written smaller: texts that repeat in proposals as a reference to
// `proposalTexts` (storage/migrationsCompact.ts) and one record per line (storage/backupFile.ts). An older app
// says "werk de app bij" instead of reading a reference as a text.
// 7 (Doel afsluiten, 2026-12-03): een doel kan een afsluiting dragen (TrainingGoal.closing, engine/goalClosing.ts).
// Dezelfde payload (version 5); een ouder bestand heeft het veld niet en leest zoals eerst (storage/migrations.ts).
export const CURRENT_BACKUP_SCHEMA_VERSION = 7;

interface AscendBackupPayloadV1 {
  version: 1;
  program: Program | null;
  templates: SessionTemplate[];
  plannedSessions: PlannedSession[];
  sessionLogs: SessionLog[];
  objectives: Objective[];
  milestoneProgress: MilestoneProgress[];
  injuryNotes: InjuryNote[];
  settings: AppSettings;
}

interface AscendBackupPayloadV2 {
  version: 2;
  program: Program | null;
  templates: SessionTemplate[];
  plannedSessions: PlannedSession[];
  sessionLogs: SessionLog[];
  trainingGoals: TrainingGoal[];
  goalMilestones: GoalMilestone[];
  goalMilestoneProgress: GoalMilestoneProgress[];
  injuryNotes: InjuryNote[];
  settings: AppSettings;
}

interface AscendBackupPayloadV3 {
  version: 3;
  program: Program | null;
  templates: SessionTemplate[];
  plannedSessions: PlannedSession[];
  sessionLogs: SessionLog[];
  trainingGoals: TrainingGoal[];
  goalMilestones: GoalMilestone[];
  goalMilestoneProgress: GoalMilestoneProgress[];
  capabilityEvidence: CapabilityEvidence[];
  injuryNotes: InjuryNote[];
  settings: AppSettings;
}

// V4 (audit 2026-10) adds everything a restore on a new device needs to
// rebuild the same week: availability/strategy (goalEngineConfig), the
// strength block and its recommendations, the change log, and the coach's
// remembered answers. All optional on read, so a V3 file still imports.
interface AscendBackupPayloadV4 extends Omit<AscendBackupPayloadV3, 'version'> {
  version: 4;
  goalEngineConfig: Partial<GoalEngineConfig> | null;
  strengthProgramStrategies: StrengthProgramStrategy[];
  strengthProgramRecommendations: StrengthProgramRecommendation[];
  planChangeProposals: PlanChangeProposal[];
  adviceResponses: Record<string, unknown> | null;
}

// V5 adds what the user chose per GR5 stage and the agreement with home
// (routePlan, soloPlan; null when never filled in), and `settings.leavePeriods`:
// periods of free days, holidays and treks (models/leave.ts). A V1 to V4 file
// has none of these, which means "unknown": the device keeps its own
// (storage/migrations.ts#migrateLeavePeriods). The version is raised so that
// an older app says "werk de app bij" instead of silently dropping them.
export interface AscendBackupPayloadV5 extends Omit<AscendBackupPayloadV4, 'version'> {
  version: 5;
  routePlan: RoutePlan | null;
  soloPlan: SoloPlan | null;
  // The full series of runs and tochten, base64 (models/activityStreams.ts). Optional and
  // additive, so the version stays 5: a file without it imports as before, and a file made
  // with "Reeksen in back-up" off simply has none. Never in the copies taken before an import.
  activityStreams?: SerializedActivityStreams[];
  // The mornings of the watch: date, resting heart rate, HRV, sleep duration and sleep score
  // (engine/morningBackup.ts). Optional and additive, so the version stays 5: a file without it
  // imports as before. Left out with "Ochtendgetallen in back-up" off and in the copies taken
  // before an import (an import only adds mornings, it never removes one).
  mornings?: BackupMorning[];
  // What you answered on "Training die niet doorging" (Niet nu, Liever niet, what ASCEND skipped by
  // itself; engine/missedTraining.ts#MissedMemory). Optional and additive, so the version stays 5: a
  // file without it imports as before and the device keeps its own.
  missedTraining?: MissedMemory;
  // De kopie van de vervangen trainingen die de planningsronde weghaalde (engine/replacedRows.ts, I-351). Optional and
  // additive, so the version stays 5: a file without it imports as before and the device keeps its own.
  replacedRowsArchive?: ReplacedRowsBatch[];
  // Het doel Vaardigheid: de doelen en de gehaalde stappen (models/skillGoals.ts). Optional and additive, so the
  // version stays 5: a file without it imports as before and the device keeps its own.
  skillGoals?: SkillGoalStore;
  // De gehaalde krachtmijlpalen (models/strengthMilestone.ts, Krachtblok-wizard fase 4). Optional and additive, so
  // the version stays 5: a file without it imports as before and the device keeps its own.
  strengthMilestones?: StrengthMilestoneStore;
  // Plekken en bewaarde routes (models/place.ts). Optional and additive, so the version stays 5: a file
  // without them imports as before and the device keeps its own. Only written when there is something.
  places?: Place[];
  savedRoutes?: SavedRoute[];
  // De route per geplande training (models/sessionRoute.ts, I-160). Optional and additive, so the version stays 5:
  // a file without it imports as before and the device keeps its own. Only written when there is something.
  sessionRoutes?: SessionRoute[];
}

type AscendBackupPayload = AscendBackupPayloadV1 | AscendBackupPayloadV2 | AscendBackupPayloadV3 | AscendBackupPayloadV4 | AscendBackupPayloadV5;

export interface AscendBackupEnvelope {
  backupSchemaVersion: number;
  appVersion?: string;
  createdAt: string;
  payload: AscendBackupPayload;
}

// The common shape every source version normalizes into — the only shape
// the rest of the import pipeline (diff/preview/plan/apply) ever operates
// on. A V1 backup's legacy objectives/milestoneProgress are migrated into
// trainingGoals/goalMilestones/goalMilestoneProgress at normalization time
// (storage/backupNormalize.ts, reusing the same transform storage/goalMigration.ts
// runs on-device) — restoring an old backup must not silently lose GR5/
// marathon goal progress just because the on-disk shape has moved on.
export interface NormalizedBackupData {
  createdAt: string;
  // Het tijdstip zoals het in het bestand stond. Ontbreekt het daar, dan is `createdAt` het moment van
  // inlezen en blijft dit veld leeg: wie wil weten hoe oud het bestand is, leest dit veld
  // (engine/backupSince.ts#backupPairAfterRestore). Alleen in het geheugen, nooit opgeslagen.
  fileCreatedAt?: string;
  // 0 means the source was a pre-v0.3.2 legacy AscendExport file (no
  // envelope at all) — distinct from a real backupSchemaVersion, which
  // starts at 1. Only used for ImportPreview.backupMeta.isFromOlderVersion.
  sourceBackupSchemaVersion: number;
  program: Program | null;
  templates: SessionTemplate[];
  plannedSessions: PlannedSession[];
  sessionLogs: SessionLog[];
  trainingGoals: TrainingGoal[];
  goalMilestones: GoalMilestone[];
  goalMilestoneProgress: GoalMilestoneProgress[];
  capabilityEvidence: CapabilityEvidence[];
  injuryNotes: InjuryNote[];
  settings: Partial<AppSettings>;
  // Which categories the file actually contains. A category missing from
  // the file is "unknown", never "empty": it is left untouched on import
  // instead of wiping what's on the device.
  present: Record<BackupDataCategory, boolean>;
  // Records dropped during normalization because they were incomplete or
  // malformed (a hand-edited or damaged file) — never written to storage.
  skippedInvalid: number;
  // V4 extras — undefined means "not in this backup", leave current as-is.
  goalEngineConfig?: Partial<GoalEngineConfig>;
  strengthProgramStrategies?: StrengthProgramStrategy[];
  strengthProgramRecommendations?: StrengthProgramRecommendation[];
  planChangeProposals?: PlanChangeProposal[];
  adviceResponses?: Record<string, unknown>;
  // V5 extras, same rule.
  routePlan?: RoutePlan;
  soloPlan?: SoloPlan;
  // The full series that came with the file; undefined means "not in this backup".
  activityStreams?: ActivityStreams[];
  // The mornings that came with the file (storage/migrations.ts#migrateMornings); undefined
  // means "not in this backup".
  mornings?: RecoveryMetric[];
  // The answers on "Training die niet doorging", read through resolveMissedMemory; undefined means
  // "not in this backup".
  missedTraining?: MissedMemory;
  // De kopie van de vervangen trainingen (engine/replacedRows.ts#readReplacedArchive); undefined means "not in this backup".
  replacedRowsArchive?: ReplacedRowsBatch[];
  // Het doel Vaardigheid, read through storage/migrations.ts#migrateSkillGoals; undefined means "not in this
  // backup". Travels with the category objectives_and_milestones.
  skillGoals?: SkillGoalStore;
  // De gehaalde krachtmijlpalen, read through storage/migrationsStrengthMilestones.ts; undefined means "not in this
  // backup". Travels with training_history and only ever merges (append-only).
  strengthMilestones?: StrengthMilestoneStore;
  // Plekken en bewaarde routes, read through storage/migrationsPlaces.ts; undefined means "not in this
  // backup" (the device keeps its own). Travel with the category app_settings and replace the list.
  places?: Place[];
  savedRoutes?: SavedRoute[];
  // De route per geplande training, read through storage/migrationsSessionRoutes.ts; undefined means "not in this
  // backup" (the device keeps its own). Travels with the category planned_schedule.
  sessionRoutes?: SessionRoute[];
}

// --- Data categories ---------------------------------------------------------

export type BackupDataCategory =
  | 'program_and_templates'
  | 'training_history'
  | 'planned_schedule'
  | 'objectives_and_milestones'
  | 'capability_evidence'
  | 'injuries'
  | 'app_settings';

export const ALL_CATEGORIES: BackupDataCategory[] = [
  'program_and_templates',
  'training_history',
  'planned_schedule',
  'objectives_and_milestones',
  'capability_evidence',
  'injuries',
  'app_settings',
];

export const CATEGORY_LABEL: Record<BackupDataCategory, string> = {
  program_and_templates: "Trainingsschema's",
  training_history: 'Trainingsgeschiedenis',
  planned_schedule: 'Huidige planning',
  objectives_and_milestones: 'Doelen en mijlpalen',
  capability_evidence: 'Startmetingen',
  injuries: 'Blessures',
  app_settings: 'Instellingen',
};

export type CategoryAction = 'keep_current' | 'merge' | 'replace' | 'ignore';

// --- Import modes & plan policy ----------------------------------------------

export type ImportMode = 'full_restore' | 'merge' | 'custom';

// 'recalculate_plan' deliberately doesn't exist yet — it depends on the
// goal-engine recompute pipeline (a later phase). Adding it later only
// means one more union member and one more UI option; nothing here needs
// to change shape.
export type PlanPolicy = 'keep_current_plan' | 'restore_backup_plan';

// --- Diff, preview, plan ------------------------------------------------------

export interface ImportConflict {
  id: string;
  reason: string;
}

export interface ImportDiffEntry {
  category: BackupDataCategory;
  action: CategoryAction;
  toAdd: number;
  toReplace: number;
  toSkipDuplicate: number;
  // Current records that disappear because the backup replaces this
  // category and doesn't contain them — shown in the preview, never silent.
  toRemove: number;
  // The user chose to import this category but the file doesn't contain
  // it, so it stays exactly as it is.
  missingInBackup: boolean;
  conflicts: ImportConflict[];
}

export interface ImportPreview {
  backupMeta: {
    createdAt: string;
    backupSchemaVersion: number;
    recordCounts: Partial<Record<BackupDataCategory, number>>;
    hasTrainingPlan: boolean;
    isFromOlderVersion: boolean;
    restoreDateWarning?: string;
    // Trainings logged on this device after the backup was made. They are
    // always kept (history is append-only), but the user should know the
    // backup is older than what they have.
    logsSinceBackup: number;
    skippedInvalid: number;
    // De back-up heeft vaste afspraken van een sport (engine/fixedSports.ts): wat er na het terugzetten mee gebeurt.
    fixedSportNote?: string;
    // De back-up heeft vaardigheden (models/skillGoals.ts): wat er bij het terugzetten mee gebeurt.
    skillGoalNote?: string;
    // Wat er met Je plekken en hun routes gebeurt (storage/backupPreview.ts#placesImportNote).
    placesNote?: string;
  };
  diffByCategory: ImportDiffEntry[];
  settingsChanges: { key: string; current: unknown; incoming: unknown }[];
}

export interface ImportPlan {
  id: string;
  sourceBackupSchemaVersion: number;
  backupCreatedAt: string;
  mode: ImportMode;
  categorySelections: Partial<Record<BackupDataCategory, CategoryAction>>;
  planPolicy?: PlanPolicy;
  conflicts: ImportConflict[];
  preImportSnapshotId: string;
  approvedAt: string;
}

// --- Pre-import snapshot -------------------------------------------------------

export interface PreImportSnapshot {
  id: string;
  createdAt: string;
  envelope: AscendBackupEnvelope;
  reason: 'pre_import';
  relatedImportPlanId?: string;
}

// --- File adapter boundary ------------------------------------------------------
// Core/application code only ever talks to this interface — never to
// window.showDirectoryPicker/showSaveFilePicker/<input type=file> directly.
// Keeps the import/backup domain logic platform-agnostic (v0.3.1's
// Platform & Deployment Architecture): a future AndroidBackupFileAdapter /
// iOSBackupFileAdapter implements the same interface without any of the
// code in backupImport.ts changing.

export interface SaveResult {
  success: boolean;
  savedTo?: string;
  // The browser was handed a download; whether it actually landed on disk
  // isn't knowable (a blocked download looks the same), so say so.
  viaDownload?: boolean;
  // Written straight into the folder the user chose once (its name), for "Laatste back-up".
  folder?: string;
}

export interface PickedBackupFile {
  name: string;
  readText(): Promise<string>;
}

export interface BackupFileAdapter {
  saveBackup(data: Blob, suggestedName: string): Promise<SaveResult>;
  pickBackupFile(): Promise<PickedBackupFile | null>;
  supportsPreferredDirectory(): boolean;
  // True when a folder was chosen (false or nothing when the picker was closed).
  choosePreferredDirectory?(): Promise<boolean | void>;
  hasPreferredDirectory?(): Promise<boolean>;
}
