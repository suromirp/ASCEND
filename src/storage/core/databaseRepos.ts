import type { Program } from '../../models/program';
import type { SessionTemplate, PlannedSession, SessionLog } from '../../models/training';
import type { Objective, MilestoneProgress } from '../../models/objectives';
import type { RecoveryMetric } from '../../models/metrics';
import type { InjuryNote } from '../../models/injury';
import type { TrainingGoal, GoalMilestone, GoalMilestoneProgress } from '../../models/goals';
import type { TrainingPrescription } from '../../models/prescription';
import type { PlanChangeProposal } from '../../models/planChange';
import type { StrengthProgramStrategy, StrengthProgramRecommendation } from '../../models/strengthProgram';
import type { WeeklyPrescription } from '../../models/weeklyPrescription';
import type { GoalEngineConfig } from '../../models/goalEngineConfig';
import { DEFAULT_GOAL_ENGINE_CONFIG } from '../../models/goalEngineConfig';
import type { CapabilityEvidence } from '../../models/capability';
import type { PreImportSnapshot } from '../integrations/backupTypes';
import type { ActivityStreams } from '../../models/activityStreams';
import { mondayOfWeek } from '../../utils/dates';
import { parseStrengthStart, programFills, withStrengthStart } from '../../engine/planning/strengthStart';
import { streamsBytes } from '../../engine/integrations/streamPack';
import { type AscendDB, getDB } from './databaseSchema';

async function getAll<K extends keyof AscendDB>(store: K) {
  const db = await getDB();
  // @ts-expect-error: generic store name, value shape narrowed by caller
  return db.getAll(store);
}

export async function putAll<K extends keyof AscendDB>(store: K, values: unknown[]) {
  const db = await getDB();
  // @ts-expect-error: generic store name
  const tx = db.transaction(store, 'readwrite');
  const normalized = store === 'plannedSessions' ? values.map((v) => withDerivedWeek(v as PlannedSession)) : values;
  await Promise.all([...normalized.map((v) => tx.store.put(v as never)), tx.done]);
}

async function put<K extends keyof AscendDB>(store: K, value: unknown) {
  const db = await getDB();
  // @ts-expect-error: generic store name
  return db.put(store, value);
}

async function del<K extends keyof AscendDB>(store: K, key: string) {
  const db = await getDB();
  // @ts-expect-error: generic store name
  return db.delete(store, key);
}

export async function clearStore<K extends keyof AscendDB>(store: K) {
  const db = await getDB();
  // @ts-expect-error: generic store name
  return db.clear(store);
}

// A back-up can bring anything. Without its trek days a program still works, with something else in them it does not.
function withReadableTrekDays(program: Program): Program {
  const days: unknown = program.trekDays;
  if (days === undefined || (Array.isArray(days) && days.every((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)))) return program;
  const { trekDays: _damaged, ...rest } = program;
  void _damaged;
  return rest;
}

export const ProgramsRepo = {
  getAll: async () => ((await getAll('programs')) as Program[]).map(withReadableTrekDays),
  put: (p: Program) => put('programs', p),
  delete: (id: string) => del('programs', id),
};

const storedTemplates = () => getAll('sessionTemplates') as Promise<SessionTemplate[]>;

export const SessionTemplatesRepo = {
  // As they hold now: during the light start with strength a training has its lighter version, counted from your
  // trainings. `patch` holds settings that are not stored yet, for a preview.
  getAll: async (patch?: { strengthStart?: unknown; strengthModel?: unknown }): Promise<SessionTemplate[]> => {
    const templates = await storedTemplates();
    const settings = { ...(await MetaRepo.get<{ strengthStart?: unknown; strengthModel?: unknown }>('settings')), ...patch };
    const start = parseStrengthStart(settings.strengthStart);
    return start ? withStrengthStart(templates, start, await SessionLogsRepo.getAll(), programFills(settings.strengthModel)) : templates;
  },
  // As they are stored, for the backup.
  stored: storedTemplates,
  put: (t: SessionTemplate) => put('sessionTemplates', t),
  // Only for taking back an "Akkoord" that failed halfway: a training that was just made and that nothing points at
  // yet.
  delete: (id: string) => del('sessionTemplates', id),
};

// A week is derived from the date and never stored on its own: a session belongs to the Monday week of its day. Every
// write goes through here, otherwise a move to another week leaves it counted in the old week too.
export function withDerivedWeek(s: PlannedSession): PlannedSession {
  const monday = mondayOfWeek(s.scheduledDate);
  return s.weekStartDate === monday ? s : { ...s, weekStartDate: monday };
}

// Repairs stored rows whose week does not match their date.
export async function normalizePlannedSessionWeeks(): Promise<number> {
  const all = await PlannedSessionsRepo.getAll();
  const wrong = all.filter((s) => s.weekStartDate !== mondayOfWeek(s.scheduledDate));
  if (wrong.length > 0) await putAll('plannedSessions', wrong);
  return wrong.length;
}

export const PlannedSessionsRepo = {
  getAll: () => getAll('plannedSessions') as Promise<PlannedSession[]>,
  put: (s: PlannedSession) => put('plannedSessions', withDerivedWeek(s)),
  delete: (id: string) => del('plannedSessions', id),
  byWeek: async (weekStartDate: string) => {
    const db = await getDB();
    return db.getAllFromIndex('plannedSessions', 'by-week', weekStartDate);
  },
};

export const SessionLogsRepo = {
  getAll: () => getAll('sessionLogs') as Promise<SessionLog[]>,
  put: (l: SessionLog) => put('sessionLogs', l),
  // False when there is already a log for the same planned session or the same externalId; then nothing is written.
  // Looking and writing are one readwrite transaction: IndexedDB never lets two of those overlap on one store, also
  // not from two tabs, so the second one sees the log of the first. A read beforehand would add nothing. A loose
  // training has no key to compare and is always written.
  add: async (l: SessionLog): Promise<boolean> => {
    const db = await getDB();
    const keyed = !!l.plannedSessionId || !!l.externalId;
    const takenIn = (existing: SessionLog[]) =>
      existing.some((x) => (!!l.plannedSessionId && x.plannedSessionId === l.plannedSessionId) || (!!l.externalId && x.externalId === l.externalId));
    const tx = db.transaction('sessionLogs', 'readwrite');
    const done = tx.done;
    // An error in the transaction also comes through `done`; without this catch it would count as unhandled.
    done.catch(() => undefined);
    const existing = keyed ? await tx.store.getAll() : [];
    const taken = takenIn(existing);
    if (!taken) await tx.store.put(l);
    await done;
    return !taken;
  },
  // The series goes with its log.
  delete: async (id: string) => {
    const db = await getDB();
    const tx = db.transaction(['sessionLogs', 'activityStreams'], 'readwrite');
    await Promise.all([tx.objectStore('sessionLogs').delete(id), tx.objectStore('activityStreams').delete(id), tx.done]);
  },
};

// Reading everything at once is for the backup and the size; the screens read the series of one log.
export const ActivityStreamsRepo = {
  get: async (logId: string) => (await getDB()).get('activityStreams', logId),
  getAll: () => getAll('activityStreams') as Promise<ActivityStreams[]>,
  keys: async () => (await getDB()).getAllKeys('activityStreams') as Promise<string[]>,
  put: (s: ActivityStreams) => put('activityStreams', s),
  delete: (logId: string) => del('activityStreams', logId),
  clear: () => clearStore('activityStreams'),
  // Counted one row at a time, so that the whole store is never in memory.
  totalBytes: async () => {
    const db = await getDB();
    let total = 0;
    let rows = 0;
    let cursor = await db.transaction('activityStreams').store.openCursor();
    while (cursor) {
      total += streamsBytes(cursor.value);
      rows++;
      cursor = await cursor.continue();
    }
    return { bytes: total, rows };
  },
};

export const ObjectivesRepo = {
  getAll: () => getAll('objectives') as Promise<Objective[]>,
  put: (o: Objective) => put('objectives', o),
};

export const MilestoneProgressRepo = {
  getAll: () => getAll('milestoneProgress') as Promise<MilestoneProgress[]>,
  put: (m: MilestoneProgress) => put('milestoneProgress', m),
  delete: (id: string) => del('milestoneProgress', id),
};

export const InjuryNotesRepo = {
  getAll: () => getAll('injuryNotes') as Promise<InjuryNote[]>,
  put: (n: InjuryNote) => put('injuryNotes', n),
  delete: (id: string) => del('injuryNotes', id),
};

export interface TrainingGoalsRepo {
  getAll(): Promise<TrainingGoal[]>;
  put(goal: TrainingGoal): Promise<unknown>;
  delete(id: string): Promise<void>;
}

export const TrainingGoalsRepo: TrainingGoalsRepo = {
  getAll: () => getAll('trainingGoals') as Promise<TrainingGoal[]>,
  put: (goal: TrainingGoal) => put('trainingGoals', goal),
  delete: (id: string) => del('trainingGoals', id),
};

export interface GoalMilestonesRepo {
  getAll(): Promise<GoalMilestone[]>;
  byGoal(goalId: string): Promise<GoalMilestone[]>;
  put(milestone: GoalMilestone): Promise<unknown>;
  delete(id: string): Promise<void>;
}

export const GoalMilestonesRepo: GoalMilestonesRepo = {
  getAll: () => getAll('goalMilestones') as Promise<GoalMilestone[]>,
  byGoal: async (goalId: string) => {
    const db = await getDB();
    return db.getAllFromIndex('goalMilestones', 'by-goal', goalId);
  },
  put: (milestone: GoalMilestone) => put('goalMilestones', milestone),
  delete: (id: string) => del('goalMilestones', id),
};

export interface GoalMilestoneProgressRepo {
  getAll(): Promise<GoalMilestoneProgress[]>;
  byGoal(goalId: string): Promise<GoalMilestoneProgress[]>;
  put(progress: GoalMilestoneProgress): Promise<unknown>;
  // Writes the row only when the milestone has none yet, looked up in the same transaction, so that two writers at
  // once never give a milestone a second line. True when it was written.
  addOnce(progress: GoalMilestoneProgress): Promise<boolean>;
  // Removes the line only when that log cleared it, looked up in the same transaction. The fixed id belongs to the
  // milestone and not to the log, so a line with that id can be one you made by hand or one of another log. True when
  // it was removed.
  deleteIfFromLog(id: string, logId: string): Promise<boolean>;
  delete(id: string): Promise<void>;
}

// The same milestone always gets the same id.
export function milestoneProgressId(goalId: string, milestoneId: string): string {
  return `progress_${goalId}_${milestoneId}`;
}

export const GoalMilestoneProgressRepo: GoalMilestoneProgressRepo = {
  getAll: () => getAll('goalMilestoneProgress') as Promise<GoalMilestoneProgress[]>,
  byGoal: async (goalId: string) => {
    const db = await getDB();
    return db.getAllFromIndex('goalMilestoneProgress', 'by-goal', goalId);
  },
  put: (progress: GoalMilestoneProgress) => put('goalMilestoneProgress', progress),
  addOnce: async (progress: GoalMilestoneProgress) => {
    const db = await getDB();
    const tx = db.transaction('goalMilestoneProgress', 'readwrite');
    const [sameId, ofGoal] = await Promise.all([tx.store.getKey(progress.id), tx.store.index('by-goal').getAll(progress.goalId)]);
    const have = sameId !== undefined || ofGoal.some((p) => p.milestoneId === progress.milestoneId);
    if (!have) await tx.store.put(progress);
    await tx.done;
    return !have;
  },
  deleteIfFromLog: async (id: string, logId: string) => {
    const db = await getDB();
    const tx = db.transaction('goalMilestoneProgress', 'readwrite');
    const row = await tx.store.get(id);
    const ours = row?.sourceSessionLogId === logId;
    if (ours) await tx.store.delete(id);
    await tx.done;
    return ours;
  },
  delete: (id: string) => del('goalMilestoneProgress', id),
};

export interface TrainingPrescriptionsRepo {
  getAll(): Promise<TrainingPrescription[]>;
  byPlannedSession(plannedSessionId: string): Promise<TrainingPrescription | undefined>;
  put(prescription: TrainingPrescription): Promise<unknown>;
  delete(id: string): Promise<void>;
}

export const TrainingPrescriptionsRepo: TrainingPrescriptionsRepo = {
  getAll: () => getAll('trainingPrescriptions') as Promise<TrainingPrescription[]>,
  byPlannedSession: async (plannedSessionId: string) => {
    const db = await getDB();
    return db.getFromIndex('trainingPrescriptions', 'by-plannedSession', plannedSessionId);
  },
  put: (prescription: TrainingPrescription) => put('trainingPrescriptions', prescription),
  delete: (id: string) => del('trainingPrescriptions', id),
};

// One key in `meta` instead of a store: its parts are always read and written together.
export interface GoalEngineConfigRepo {
  get(): Promise<GoalEngineConfig>;
  set(patch: Partial<GoalEngineConfig>): Promise<GoalEngineConfig>;
}

export const GoalEngineConfigRepo: GoalEngineConfigRepo = {
  get: async () => {
    const stored = await MetaRepo.get<Partial<GoalEngineConfig>>('goalEngineConfig');
    return { ...DEFAULT_GOAL_ENGINE_CONFIG, ...stored };
  },
  set: async (patch: Partial<GoalEngineConfig>) => {
    const updatedAt = new Date().toISOString();
    return MetaRepo.update<GoalEngineConfig>('goalEngineConfig', (stored) => ({ ...DEFAULT_GOAL_ENGINE_CONFIG, ...stored, ...patch, updatedAt }));
  },
};

// Only what was entered by hand. Evidence from logs is always computed and never stored.
export interface CapabilityEvidenceRepo {
  getAll(): Promise<CapabilityEvidence[]>;
  put(evidence: CapabilityEvidence): Promise<unknown>;
  delete(id: string): Promise<void>;
}

export const CapabilityEvidenceRepo: CapabilityEvidenceRepo = {
  getAll: () => getAll('capabilityEvidence') as Promise<CapabilityEvidence[]>,
  put: (evidence: CapabilityEvidence) => put('capabilityEvidence', evidence),
  delete: (id: string) => del('capabilityEvidence', id),
};

// The audit trail, so there is no delete.
export interface PlanChangeProposalsRepo {
  getAll(): Promise<PlanChangeProposal[]>;
  put(proposal: PlanChangeProposal): Promise<unknown>;
}

export const PlanChangeProposalsRepo: PlanChangeProposalsRepo = {
  getAll: () => getAll('planChangeProposals') as Promise<PlanChangeProposal[]>,
  put: (proposal: PlanChangeProposal) => put('planChangeProposals', proposal),
};

// Finished blocks are kept: only their status changes. `delete` is for taking back a block that was just made, never
// for tidying up.
export interface StrengthProgramStrategiesRepo {
  getAll(): Promise<StrengthProgramStrategy[]>;
  put(strategy: StrengthProgramStrategy): Promise<unknown>;
  delete(id: string): Promise<void>;
}

export const StrengthProgramStrategiesRepo: StrengthProgramStrategiesRepo = {
  getAll: () => getAll('strengthProgramStrategies') as Promise<StrengthProgramStrategy[]>,
  put: (strategy: StrengthProgramStrategy) => put('strengthProgramStrategies', strategy),
  delete: (id: string) => del('strengthProgramStrategies', id),
};

// Append-only, so there is no delete.
export interface StrengthProgramRecommendationsRepo {
  getAll(): Promise<StrengthProgramRecommendation[]>;
  put(recommendation: StrengthProgramRecommendation): Promise<unknown>;
}

export const StrengthProgramRecommendationsRepo: StrengthProgramRecommendationsRepo = {
  getAll: () => getAll('strengthProgramRecommendations') as Promise<StrengthProgramRecommendation[]>,
  put: (recommendation: StrengthProgramRecommendation) => put('strengthProgramRecommendations', recommendation),
};

// One current row per week: the caller deletes the old one before it puts the new one. Why a week changed is in
// PlanChangeProposalsRepo.
export interface WeeklyPrescriptionsRepo {
  getAll(): Promise<WeeklyPrescription[]>;
  byWeekStartDate(weekStartDate: string): Promise<WeeklyPrescription | undefined>;
  put(prescription: WeeklyPrescription): Promise<unknown>;
  delete(id: string): Promise<void>;
}

export const WeeklyPrescriptionsRepo: WeeklyPrescriptionsRepo = {
  getAll: () => getAll('weeklyPrescriptions') as Promise<WeeklyPrescription[]>,
  byWeekStartDate: async (weekStartDate: string) => {
    const db = await getDB();
    return db.getFromIndex('weeklyPrescriptions', 'by-week', weekStartDate);
  },
  put: (prescription: WeeklyPrescription) => put('weeklyPrescriptions', prescription),
  delete: (id: string) => del('weeklyPrescriptions', id),
};

export const BackupSnapshotsRepo = {
  getAll: () => getAll('backupSnapshots') as Promise<PreImportSnapshot[]>,
  put: (s: PreImportSnapshot) => put('backupSnapshots', s),
  delete: (id: string) => del('backupSnapshots', id),
};

export const RecoveryMetricsRepo = {
  getAll: () => getAll('recoveryMetrics') as Promise<RecoveryMetric[]>,
  putAll: (metrics: RecoveryMetric[]) => putAll('recoveryMetrics', metrics),
  delete: (id: string) => del('recoveryMetrics', id),
  // One readwrite transaction: all or nothing.
  deleteMany: async (ids: readonly string[]) => {
    if (ids.length === 0) return;
    const db = await getDB();
    const tx = db.transaction('recoveryMetrics', 'readwrite');
    const done = tx.done;
    done.catch(() => undefined);
    const requests: Promise<unknown>[] = [];
    try {
      for (const id of ids) {
        const request = tx.store.delete(id);
        request.catch(() => undefined);
        requests.push(request);
      }
      await Promise.all(requests);
    } catch (err) {
      // An error halfway: the whole transaction back, also what was already deleted.
      try {
        tx.abort();
      } catch {
        // Already broken off.
      }
      throw err;
    }
    await done;
  },
};

export const MetaRepo = {
  get: async <T,>(key: string): Promise<T | undefined> => {
    const db = await getDB();
    return db.get('meta', key) as Promise<T | undefined>;
  },
  set: async (key: string, value: unknown) => {
    const db = await getDB();
    return db.put('meta', value, key);
  },
  delete: async (key: string) => {
    const db = await getDB();
    return db.delete('meta', key);
  },
  // Read and write in one transaction, so that two changes at once build on each other instead of the last one
  // writing back an old copy. `change` must be synchronous: an await outside the transaction would close it.
  update: async <T,>(key: string, change: (stored: T | undefined) => T): Promise<T> => {
    const db = await getDB();
    const tx = db.transaction('meta', 'readwrite');
    const next = change((await tx.store.get(key)) as T | undefined);
    await Promise.all([tx.store.put(next, key), tx.done]);
    return next;
  },
};

// Deleting and adding in one transaction: an app closed halfway must not leave the future without a planning.
export async function replacePlannedSessions(toDelete: PlannedSession[], toAdd: PlannedSession[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('plannedSessions', 'readwrite');
  await Promise.all([
    ...toDelete.map((s) => tx.store.delete(s.id)),
    ...toAdd.map((s) => tx.store.put(withDerivedWeek(s))),
    tx.done,
  ]);
}
