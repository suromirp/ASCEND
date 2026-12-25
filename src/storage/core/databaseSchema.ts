import { openDB, unwrap, type DBSchema, type IDBPDatabase } from 'idb';
import type { Program } from '../../models/program';
import type { SessionTemplate, PlannedSession, SessionLog } from '../../models/training';
import type { Objective, MilestoneProgress } from '../../models/objectives';
import type { RecoveryMetric, BodyMetric, NutritionMetric } from '../../models/metrics';
import type { InjuryNote } from '../../models/injury';
import type { TrainingGoal, GoalMilestone, GoalMilestoneProgress } from '../../models/goals';
import type { TrainingPrescription } from '../../models/prescription';
import type { PlanChangeProposal } from '../../models/planChange';
import type { StrengthProgramStrategy, StrengthProgramRecommendation } from '../../models/strengthProgram';
import type { WeeklyPrescription } from '../../models/weeklyPrescription';
import type { CapabilityEvidence } from '../../models/capability';
import type { PreImportSnapshot } from '../integrations/backupTypes';
import type { ActivityStreams } from '../../models/activityStreams';
import { whenStorageOpen } from './lifecycle';

export const SCHEMA_VERSION = 1;
const DB_NAME = 'ascend-db';
const DB_VERSION = 9;

export interface AscendDB extends DBSchema {
  meta: { key: string; value: unknown };
  programs: { key: string; value: Program };
  sessionTemplates: { key: string; value: SessionTemplate };
  plannedSessions: { key: string; value: PlannedSession; indexes: { 'by-week': string; 'by-date': string } };
  sessionLogs: { key: string; value: SessionLog; indexes: { 'by-date': string } };
  // Kept so that an export from before the goal engine still imports; only the one-time goal migration reads them.
  // `goalMigration.ts` empties them once their content is copied to the three goal stores.
  objectives: { key: string; value: Objective };
  milestoneProgress: { key: string; value: MilestoneProgress; indexes: { 'by-objective': string } };
  recoveryMetrics: { key: string; value: RecoveryMetric };
  bodyMetrics: { key: string; value: BodyMetric };
  nutritionMetrics: { key: string; value: NutritionMetric };
  injuryNotes: { key: string; value: InjuryNote };
  // The snapshot taken just before an import. A store of its own, so that the import can never overwrite the one copy
  // that can undo it.
  backupSnapshots: { key: string; value: PreImportSnapshot };
  trainingGoals: { key: string; value: TrainingGoal };
  goalMilestones: { key: string; value: GoalMilestone; indexes: { 'by-goal': string } };
  goalMilestoneProgress: { key: string; value: GoalMilestoneProgress; indexes: { 'by-goal': string } };
  trainingPrescriptions: { key: string; value: TrainingPrescription; indexes: { 'by-plannedSession': string } };
  // Only what was entered by hand; evidence from logs is always computed.
  capabilityEvidence: { key: string; value: CapabilityEvidence };
  // The audit trail of the changes to the plan.
  planChangeProposals: { key: string; value: PlanChangeProposal };
  // One row per strength block, not per workout. Finished blocks are kept.
  strengthProgramStrategies: { key: string; value: StrengthProgramStrategy };
  // Append-only: a review is a suggestion and never rewrites anything.
  strengthProgramRecommendations: { key: string; value: StrengthProgramRecommendation };
  // One current row per week, so not append-only. Why a week changed is in `planChangeProposals`.
  weeklyPrescriptions: { key: string; value: WeeklyPrescription; indexes: { 'by-week': string } };
  // The full series of a run or hike in binary numbers, one row per log, with the id of the log as key. Apart from
  // `sessionLogs`, because all logs load at every start and a log loses nothing without its series. The track is
  // never in it. The series go into the backup file but not into the snapshot taken before an import.
  activityStreams: { key: string; value: ActivityStreams };
}

let dbPromise: Promise<IDBPDatabase<AscendDB>> | null = null;

// Every write of this window goes through a transaction, so counting those is enough to know that something changed.
let writes = 0;
export const storageWrites = (): number => writes;

function countWrites(db: IDBDatabase): void {
  const proto = Object.getPrototypeOf(db) as IDBDatabase;
  db.transaction = (names, mode, options) => {
    if (mode === 'readwrite') writes++;
    return proto.transaction.call(db, names, mode, options);
  };
}

// No new transaction starts while the app is out of view: a frozen page with an open transaction holds the storage
// for every other window. The caller waits until the page is back.
export async function getDB(): Promise<IDBPDatabase<AscendDB>> {
  await whenStorageOpen();
  return openDatabase();
}

function openDatabase(): Promise<IDBPDatabase<AscendDB>> {
  if (!dbPromise) {
    dbPromise = openDB<AscendDB>(DB_NAME, DB_VERSION, {
      // Every store is guarded with `contains`: this runs on every device at the first opening after a higher
      // DB_VERSION, and creating a store that an earlier version already made throws.
      upgrade(db) {
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
        if (!db.objectStoreNames.contains('programs')) db.createObjectStore('programs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('sessionTemplates')) db.createObjectStore('sessionTemplates', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('plannedSessions')) {
          const planned = db.createObjectStore('plannedSessions', { keyPath: 'id' });
          planned.createIndex('by-week', 'weekStartDate');
          planned.createIndex('by-date', 'scheduledDate');
        }
        if (!db.objectStoreNames.contains('sessionLogs')) {
          const logs = db.createObjectStore('sessionLogs', { keyPath: 'id' });
          logs.createIndex('by-date', 'completedDate');
        }
        if (!db.objectStoreNames.contains('objectives')) db.createObjectStore('objectives', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('milestoneProgress')) {
          const progress = db.createObjectStore('milestoneProgress', { keyPath: 'id' });
          progress.createIndex('by-objective', 'objectiveId');
        }
        if (!db.objectStoreNames.contains('recoveryMetrics')) db.createObjectStore('recoveryMetrics', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('bodyMetrics')) db.createObjectStore('bodyMetrics', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('nutritionMetrics')) db.createObjectStore('nutritionMetrics', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('injuryNotes')) db.createObjectStore('injuryNotes', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('backupSnapshots')) db.createObjectStore('backupSnapshots', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('trainingGoals')) db.createObjectStore('trainingGoals', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('goalMilestones')) {
          const store = db.createObjectStore('goalMilestones', { keyPath: 'id' });
          store.createIndex('by-goal', 'goalId');
        }
        if (!db.objectStoreNames.contains('goalMilestoneProgress')) {
          const store = db.createObjectStore('goalMilestoneProgress', { keyPath: 'id' });
          store.createIndex('by-goal', 'goalId');
        }
        if (!db.objectStoreNames.contains('trainingPrescriptions')) {
          const store = db.createObjectStore('trainingPrescriptions', { keyPath: 'id' });
          store.createIndex('by-plannedSession', 'plannedSessionId');
        }
        if (!db.objectStoreNames.contains('capabilityEvidence')) db.createObjectStore('capabilityEvidence', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('planChangeProposals')) db.createObjectStore('planChangeProposals', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('strengthProgramStrategies')) db.createObjectStore('strengthProgramStrategies', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('strengthProgramRecommendations')) db.createObjectStore('strengthProgramRecommendations', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('weeklyPrescriptions')) {
          const store = db.createObjectStore('weeklyPrescriptions', { keyPath: 'id' });
          store.createIndex('by-week', 'weekStartDate');
        }
        // Version 9 only adds a store; nothing that exists is touched.
        if (!db.objectStoreNames.contains('activityStreams')) db.createObjectStore('activityStreams', { keyPath: 'logId' });
      },
      // Another window has a newer version of the database: close this connection so that its upgrade can finish, and
      // reload instead of running old code on a changed database.
      blocking() {
        void dbPromise?.then((db) => db.close());
        dbPromise = null;
        if (typeof window !== 'undefined') window.location.reload();
      },
      // This window is the newer one and waits for an old one to let go.
      blocked() {
        dbBlockedListeners.forEach((fn) => fn());
      },
      // The browser closed the connection by itself, which Android can do to an app in the background. The next call
      // opens a fresh one.
      terminated() {
        dbPromise = null;
      },
    }).then((db) => {
      countWrites(unwrap(db) as unknown as IDBDatabase);
      return db;
    });
  }
  return dbPromise;
}

const dbBlockedListeners = new Set<() => void>();
export function onDatabaseBlocked(fn: () => void): () => void {
  dbBlockedListeners.add(fn);
  return () => dbBlockedListeners.delete(fn);
}
