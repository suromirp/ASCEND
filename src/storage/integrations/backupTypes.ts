import type { BackupDamage } from './backupDamage';
import type { PassedLengths } from '../../engine/planning/passedLengths';
import type { OwnSpotRow } from '../core/migrationsOwnSpots';
import type { Language } from '../../text/language';
import type { MissedMemory } from '../../engine/week/missedTraining';
import type { ReplacedRowsBatch } from '../../engine/forge/program/replacedRows';
import type { SkillGoalStore } from '../../models/skillGoals';
import type { StrengthMilestoneStore } from '../../models/strengthMilestone';
import type { Place, SavedRoute } from '../../models/place';
import type { SessionRoute } from '../../models/sessionRoute';
// The types of backup, import and restore. They live in storage and not in models, because they describe the shape of a
// file. Each payload version adds to the one before it; an older version is never changed.

import type { Program } from '../../models/program';
import type { SessionTemplate, PlannedSession, SessionLog } from '../../models/training';
import type { Objective, MilestoneProgress } from '../../models/objectives';
import type { TrainingGoal, GoalMilestone, GoalMilestoneProgress } from '../../models/goals';
import type { CapabilityEvidence } from '../../models/capability';
import type { InjuryNote } from '../../models/injury';
import type { PlanChangeProposal } from '../../models/planChange';
import type { StrengthProgramStrategy, StrengthProgramRecommendation } from '../../models/strengthProgram';
import type { GoalEngineConfig } from '../../models/goalEngineConfig';
import type { ActivityStreams, DeflatedActivityStreams, SerializedActivityStreams } from '../../models/activityStreams';
import type { RecoveryMetric } from '../../models/metrics';
import type { BackupMorning } from '../../engine/integrations/morningBackup';
import type { RoutePlan, SoloPlan } from '../../models/routePlan';
import type { AppSettings } from '../core/database';
import type { TypedStrength } from './backupTyped';

/**
 * 6: the same payload, written smaller: repeated texts of proposals as a reference to `proposalTexts`
 * (storage/core/migrationsCompact.ts) and one record per line (backupFile.ts). 7: a goal can carry a closing
 * (TrainingGoal.closing). Both numbers were raised so that an older app asks for an update instead of reading a file
 * wrong. 8: the watch series of a run deflated (engine/integrations/streamDeflate.ts), and a
 * template that equals the one of the app only as an id (storage/core/migrationsLean.ts).
 */
export const CURRENT_BACKUP_SCHEMA_VERSION = 8;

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

// V4 adds what a restore on a new device needs to rebuild the same week. All of it is optional on read, so a V3 file
// still imports.
interface AscendBackupPayloadV4 extends Omit<AscendBackupPayloadV3, 'version'> {
  version: 4;
  goalEngineConfig: Partial<GoalEngineConfig> | null;
  strengthProgramStrategies: StrengthProgramStrategy[];
  strengthProgramRecommendations: StrengthProgramRecommendation[];
  planChangeProposals: PlanChangeProposal[];
  adviceResponses: Record<string, unknown> | null;
}

/**
 * V5 adds the choices per route stage and the agreement with home (null when never filled in), and
 * `settings.leavePeriods`. An older file has none of these, which means "unknown": the device keeps its own. The
 * version was raised so that an older app asks for an update instead of silently dropping them. The optional fields
 * below came later and add only, so the version stays 5: a file without them imports as before and the device keeps its
 * own.
 */
export interface AscendBackupPayloadV5 extends Omit<AscendBackupPayloadV4, 'version' | 'strengthProgramRecommendations'> {
  version: 5;
  /** Only what somebody accepted, or every row in a pre-import copy. */
  strengthProgramRecommendations?: StrengthProgramRecommendation[];
  /** The ids of the templates left out of `templates`. Absent in a pre-import copy, which holds every row. */
  builtInTemplates?: string[];
  routePlan: RoutePlan | null;
  soloPlan: SoloPlan | null;
  /** The full series, deflated, or as base64 when that could not be done. Never in the copies taken before an import. */
  activityStreams?: (DeflatedActivityStreams | SerializedActivityStreams)[];
  /**
   * Left out with "Ochtendgetallen in back-up" off and in the copies taken before an import, because an import only
   * adds mornings and never removes one.
   */
  mornings?: BackupMorning[];
  /** The answers on "Training die niet doorging". */
  missedTraining?: MissedMemory;
  /** The copy of the replaced sessions that a planning round took away. */
  replacedRowsArchive?: ReplacedRowsBatch[];
  skillGoals?: SkillGoalStore;
  strengthMilestones?: StrengthMilestoneStore;
  /** Training places of your own. */
  ownSpots?: OwnSpotRow[];
  /** Written only when there is something, or in a pre-import copy. */
  places?: Place[];
  savedRoutes?: SavedRoute[];
  /** Written only when there is something, or in a pre-import copy. */
  sessionRoutes?: SessionRoute[];
  passedLengths?: PassedLengths;
}

type AscendBackupPayload = AscendBackupPayloadV1 | AscendBackupPayloadV2 | AscendBackupPayloadV3 | AscendBackupPayloadV4 | AscendBackupPayloadV5;

export interface AscendBackupEnvelope {
  backupSchemaVersion: number;
  appVersion?: string;
  createdAt: string;
  payload: AscendBackupPayload;
}

/** The one shape every version turns into, and the only one the rest of the import works with. */
export interface NormalizedBackupData {
  createdAt: string;
  /**
   * The time as it stood in the file. When it is missing there, `createdAt` is the moment of reading and this stays
   * empty, so whoever wants to know the age of the file reads this field. In memory only, never stored.
   */
  fileCreatedAt?: string;
  /** 0 means a flat export from before the envelope; a real backupSchemaVersion starts at 1. */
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
  /**
   * Which categories the file contains. A missing category is "unknown", never "empty": the import leaves it alone
   * instead of wiping what is on the device.
   */
  present: Record<BackupDataCategory, boolean>;
  /** Records dropped because they were incomplete or malformed; they are never written. */
  skippedInvalid: number;
  /** The file has goals and no list of milestones, which is never "no milestones". */
  milestonesAbsent?: true;
  /** Absent when every part could be read, and in a copy of this device itself: undoing puts back all of it. */
  damaged?: BackupDamage;
  /** The part of `skippedInvalid` that is watch series: the training itself is a row of its own. */
  skippedStreams?: number;
  /** For all optional fields below, undefined means "not in this backup": the device keeps its own. */
  goalEngineConfig?: Partial<GoalEngineConfig>;
  strengthProgramStrategies?: StrengthProgramStrategy[];
  strengthProgramRecommendations?: StrengthProgramRecommendation[];
  planChangeProposals?: PlanChangeProposal[];
  adviceResponses?: Record<string, unknown>;
  routePlan?: RoutePlan;
  soloPlan?: SoloPlan;
  activityStreams?: ActivityStreams[];
  mornings?: RecoveryMetric[];
  missedTraining?: MissedMemory;
  replacedRowsArchive?: ReplacedRowsBatch[];
  /** Travels with the category objectives_and_milestones. */
  skillGoals?: SkillGoalStore;
  /** Travels with training_history and only ever merges (append-only). */
  strengthMilestones?: StrengthMilestoneStore;
  /** Belongs to no category: every import adds what the device lacks and removes nothing. */
  ownSpots?: OwnSpotRow[];
  /** Travel with app_settings and replace the list. */
  places?: Place[];
  savedRoutes?: SavedRoute[];
  /** Both travel with planned_schedule. */
  sessionRoutes?: SessionRoute[];
  passedLengths?: PassedLengths;
}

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

export type ImportMode = 'full_restore' | 'merge' | 'custom';

export type PlanPolicy = 'keep_current_plan' | 'restore_backup_plan';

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
  /**
   * Current records that disappear because the backup replaces this category and does not contain them. The preview
   * shows them, so that it is never silent.
   */
  toRemove: number;
  /** The user chose to import this category but the file does not contain it, so it stays as it is. */
  missingInBackup: boolean;
  /**
   * 'own': the file holds this category damaged, and what the device has stays. 'with': it stays because the category
   * it belongs to is damaged. 'alone': the program stays because the file holds no planning beside it.
   */
  damaged?: 'own' | 'with' | 'alone';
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
    // Trainings logged on this device after the backup was made. They always stay, but the user should know that the
    // backup is older than what is here.
    logsSinceBackup: number;
    skippedInvalid: number;
    skippedStreams?: number;
    // What happens after the restore to fixed sport sessions in the backup.
    fixedSportNote?: string;
    skillGoalNote?: string;
    placesNote?: string;
    ownSpotsNote?: string;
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

export interface PreImportSnapshot {
  id: string;
  createdAt: string;
  envelope: AscendBackupEnvelope;
  // What undoing needs beside the envelope (backupUndo.ts). All are missing in a copy of an older version.
  /** The import of this copy failed, so it holds nothing to go back to. The next copy takes its place. */
  unused?: true;
  /** Settings the device did not have and the import brought. */
  absentSettings?: string[];
  /** Rows of ANSWER_LISTS (backupUndo.ts) that the import brought and the device did not have. */
  importedRows?: Record<string, unknown[]>;
  /** The notes, rests and gyms right after the import (backupTyped.ts), so that what was typed since is known. */
  typedAfter?: TypedStrength;
  /** The preferences this version knew: one that a newer version added since is not of that moment. */
  knownPreferences?: string[];
  reason: 'pre_import';
  /** The language the app ran in, only when none was chosen. */
  runningLanguage?: Language;
  relatedImportPlanId?: string;
}

// Other code talks only to this interface, never to the file pickers of a browser directly.

export interface SaveResult {
  success: boolean;
  /** The logs in the file that is there, when it can be that of an earlier tap. */
  logIds?: string[];
  savedTo?: string;
  /**
   * The browser was handed a download. Whether it landed on disk cannot be known, because a blocked download looks the
   * same, so the screen has to say so.
   */
  viaDownload?: boolean;
  /** Handed over through the share sheet (iPhone): where you put it is not known. */
  shared?: boolean;
  /** Nothing is saved yet: the phone wants a fresh tap before it opens the share sheet. */
  needsTap?: boolean;
  /** A download on an iPhone, which lands in the Files app. */
  inFiles?: boolean;
  /** The name of the fixed folder the file was written to, for "Laatste back-up". */
  folder?: string;
}

export interface PickedBackupFile {
  name: string;
  readText(): Promise<string>;
}

export interface SaveOptions {
  limitMs?: number;
  logIds?: string[];
  /** The share sheet is open and you are choosing, which may take longer than saving does. */
  onAwaitingUser?: () => void;
  /** The caller keeps the file for one more tap. Without it a refused share sheet becomes a download. */
  canAskTap?: boolean;
  /** False once the screen has said it failed: nothing may be saved after that. */
  stillWanted?: () => boolean;
}

export interface BackupFileAdapter {
  /** For the folder of the Android app: how long the write may take, and the logs in this file. */
  saveBackup(data: Blob, suggestedName: string, options?: SaveOptions): Promise<SaveResult>;
  pickBackupFile(): Promise<PickedBackupFile | null>;
  supportsPreferredDirectory(): boolean;
  /** True when a folder was chosen, false or nothing when the picker was closed. */
  choosePreferredDirectory?(): Promise<boolean | void>;
  hasPreferredDirectory?(): Promise<boolean>;
}
