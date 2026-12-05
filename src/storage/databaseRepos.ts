// Algemene hulpjes en de repo per store.

import type { Program } from '../models/program';
import type { SessionTemplate, PlannedSession, SessionLog } from '../models/training';
import type { Objective, MilestoneProgress } from '../models/objectives';
import type { RecoveryMetric } from '../models/metrics';
import type { InjuryNote } from '../models/injury';
import type { TrainingGoal, GoalMilestone, GoalMilestoneProgress } from '../models/goals';
import type { TrainingPrescription } from '../models/prescription';
import type { PlanChangeProposal } from '../models/planChange';
import type { StrengthProgramStrategy, StrengthProgramRecommendation } from '../models/strengthProgram';
import type { WeeklyPrescription } from '../models/weeklyPrescription';
import type { GoalEngineConfig } from '../models/goalEngineConfig';
import { DEFAULT_GOAL_ENGINE_CONFIG } from '../models/goalEngineConfig';
import type { CapabilityEvidence } from '../models/capability';
import type { PreImportSnapshot } from './backupTypes';
import type { ActivityStreams } from '../models/activityStreams';
import { mondayOfWeek } from '../utils/dates';
import { streamsBytes } from '../engine/streamPack';
import { type AscendDB, getDB } from './databaseSchema';

// --- generic helpers -------------------------------------------------------

async function getAll<K extends keyof AscendDB>(store: K) {
  const db = await getDB();
  // @ts-expect-error — generic store name, value shape narrowed by caller
  return db.getAll(store);
}

export async function putAll<K extends keyof AscendDB>(store: K, values: unknown[]) {
  const db = await getDB();
  // @ts-expect-error — generic store name
  const tx = db.transaction(store, 'readwrite');
  const normalized = store === 'plannedSessions' ? values.map((v) => withDerivedWeek(v as PlannedSession)) : values;
  await Promise.all([...normalized.map((v) => tx.store.put(v as never)), tx.done]);
}

async function put<K extends keyof AscendDB>(store: K, value: unknown) {
  const db = await getDB();
  // @ts-expect-error — generic store name
  return db.put(store, value);
}

async function del<K extends keyof AscendDB>(store: K, key: string) {
  const db = await getDB();
  // @ts-expect-error — generic store name
  return db.delete(store, key);
}

export async function clearStore<K extends keyof AscendDB>(store: K) {
  const db = await getDB();
  // @ts-expect-error — generic store name
  return db.clear(store);
}

// --- typed accessors ---------------------------------------------------

export const ProgramsRepo = {
  getAll: () => getAll('programs') as Promise<Program[]>,
  put: (p: Program) => put('programs', p),
  delete: (id: string) => del('programs', id),
};

export const SessionTemplatesRepo = {
  getAll: () => getAll('sessionTemplates') as Promise<SessionTemplate[]>,
  put: (t: SessionTemplate) => put('sessionTemplates', t),
  // Alleen voor het terugdraaien van een Akkoord dat halverwege mislukte (storage/krachtblokAccept.ts): een training
  // die net gemaakt is en waar nog niets naar wijst.
  delete: (id: string) => del('sessionTemplates', id),
};

// A week is derived, never stored on its own (CLAUDE.md): a session always
// belongs to the Monday-week of the day it is on. Every write goes through
// here, so a move to another week can't leave it counted in its old week
// too (production bug: totals and "x / 7" doubled after a cross-week move).
export function withDerivedWeek(s: PlannedSession): PlannedSession {
  const monday = mondayOfWeek(s.scheduledDate);
  return s.weekStartDate === monday ? s : { ...s, weekStartDate: monday };
}

// One-time repair for sessions moved across weeks before the fix above.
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
  // Een nieuw log na Gedaan (state/logSession.ts). Met een geplande training of horloge-activiteit erbij gaan
  // kijken en schrijven in één readwrite-transactie: staat er al een log voor dezelfde geplande training of
  // dezelfde externalId, dan komt er niets bij en is het antwoord nee. IndexedDB laat twee readwrite-transacties
  // op dezelfde store nooit door elkaar lopen, ook niet uit twee tabbladen: de tweede ziet het log van de eerste
  // (I-54, besluit 2026-11-23-opslag-twee-tabbladen-en-grens.md). Faalt het schrijven, dan breekt de transactie
  // af en staat er niets half. Een losse training heeft geen sleutel en wordt gewoon geschreven: ja.
  // Er is één keer lezen, in die readwrite-transactie: een readonly-voorcontrole ervoor las bij elk nieuw log
  // alle logs twee keer en gaf geen garantie die de readwrite-controle niet al geeft (I-140).
  add: async (l: SessionLog): Promise<boolean> => {
    const db = await getDB();
    const keyed = !!l.plannedSessionId || !!l.externalId;
    const takenIn = (existing: SessionLog[]) =>
      existing.some((x) => (!!l.plannedSessionId && x.plannedSessionId === l.plannedSessionId) || (!!l.externalId && x.externalId === l.externalId));
    const tx = db.transaction('sessionLogs', 'readwrite');
    const done = tx.done;
    // Een fout in de transactie komt ook via `done`; zonder deze vanger zou die los als onafgehandeld gelden.
    done.catch(() => undefined);
    const existing = keyed ? await tx.store.getAll() : [];
    const taken = takenIn(existing);
    if (!taken) await tx.store.put(l);
    await done;
    return !taken;
  },
  // A log that goes takes its series with it.
  delete: async (id: string) => {
    const db = await getDB();
    const tx = db.transaction(['sessionLogs', 'activityStreams'], 'readwrite');
    await Promise.all([tx.objectStore('sessionLogs').delete(id), tx.objectStore('activityStreams').delete(id), tx.done]);
  },
};

// The full series of runs and tochten (models/activityStreams.ts). Reading everything at once
// is for the backup and the size; the screens read one log's series by its id.
export const ActivityStreamsRepo = {
  get: async (logId: string) => (await getDB()).get('activityStreams', logId),
  getAll: () => getAll('activityStreams') as Promise<ActivityStreams[]>,
  keys: async () => (await getDB()).getAllKeys('activityStreams') as Promise<string[]>,
  put: (s: ActivityStreams) => put('activityStreams', s),
  delete: (logId: string) => del('activityStreams', logId),
  clear: () => clearStore('activityStreams'),
  // The bytes the series take, counted one row at a time so the whole store is never in memory.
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

// --- goal engine foundation repos ---------------------------------------
// Named, exported interfaces (not just inferred object shapes) — the
// platform-boundary groundwork from Technical Architecture v0.3.1 REVISED's
// Platform & Deployment Architecture section: a future
// AndroidStorageAdapter/iOSStorageAdapter implements the same interface
// over SQLite/native storage without engine/models code caring which one
// is live.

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
  // Writes the row only when the milestone has no row yet, looked up in the same
  // transaction: two writers at once (two logs saved one after the other, a tap on
  // Behaald) never give a milestone a second line. True when it was written.
  addOnce(progress: GoalMilestoneProgress): Promise<boolean>;
  // Removes the line only when that log cleared it (sourceSessionLogId), looked up in the
  // same transaction. The fixed id belongs to the milestone, not to the log: a line with that
  // id can be one you made by hand, or one another log wrote. True when it was removed.
  deleteIfFromLog(id: string, logId: string): Promise<boolean>;
  delete(id: string): Promise<void>;
}

// The fixed id of the line of a cleared milestone: the same milestone always gets the same id.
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

// goalEngineConfig deliberately isn't a store — a single meta key, same
// pattern as AppSettings, since strategy/guardrails/availability are all
// read/written together as one small config unit with no indexed queries.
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

// Manual-entry evidence only (v0.3.1 REVISED Storage plan) — direct/
// derived/proxy evidence extracted from SessionLog[] is never persisted
// here, only computed live (engine/capability.ts).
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

// Append-only audit trail (Phase 6) — no delete exposed on purpose. Every
// id is fresh (makeId), so put() is only ever an insert in practice, never
// an overwrite of an existing record.
export interface PlanChangeProposalsRepo {
  getAll(): Promise<PlanChangeProposal[]>;
  put(proposal: PlanChangeProposal): Promise<unknown>;
}

export const PlanChangeProposalsRepo: PlanChangeProposalsRepo = {
  getAll: () => getAll('planChangeProposals') as Promise<PlanChangeProposal[]>,
  put: (proposal: PlanChangeProposal) => put('planChangeProposals', proposal),
};

// Historical blocks are kept (put upserts by id; a completed/archived
// strategy is never deleted, only its status changes) — delete is exposed
// only for the rare case of discarding a genuine mistake, never used to
// "clean up" finished blocks.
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

// Append-only (§5) — no delete exposed, same pattern as PlanChangeProposalsRepo.
export interface StrengthProgramRecommendationsRepo {
  getAll(): Promise<StrengthProgramRecommendation[]>;
  put(recommendation: StrengthProgramRecommendation): Promise<unknown>;
}

export const StrengthProgramRecommendationsRepo: StrengthProgramRecommendationsRepo = {
  getAll: () => getAll('strengthProgramRecommendations') as Promise<StrengthProgramRecommendation[]>,
  put: (recommendation: StrengthProgramRecommendation) => put('strengthProgramRecommendations', recommendation),
};

// One current row per week (put deletes the old row for the same week via
// the caller's own delete-then-put convention, mirroring
// TrainingPrescriptionsRepo's byPlannedSession pattern) — the "why" audit
// trail lives in PlanChangeProposalsRepo, never duplicated here.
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
  // In één readwrite-transactie: alles of niets (storage/morningArchive.ts).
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
      // Een fout halverwege: de hele transactie terug, ook wat al gewist was.
      try {
        tx.abort();
      } catch {
        // Al afgebroken.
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
  // Read and write in one transaction: two changes at once (a toggle and a sync, two
  // windows) each build on the other instead of the last one writing back an old copy.
  // `change` must be synchronous: an await outside the transaction would close it.
  update: async <T,>(key: string, change: (stored: T | undefined) => T): Promise<T> => {
    const db = await getDB();
    const tx = db.transaction('meta', 'readwrite');
    const next = change((await tx.store.get(key)) as T | undefined);
    await Promise.all([tx.store.put(next, key), tx.done]);
    return next;
  },
};

// Delete-then-add in one transaction: an app closed halfway used to leave
// the future with no planning at all.
export async function replacePlannedSessions(toDelete: PlannedSession[], toAdd: PlannedSession[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('plannedSessions', 'readwrite');
  await Promise.all([
    ...toDelete.map((s) => tx.store.delete(s.id)),
    ...toAdd.map((s) => tx.store.put(withDerivedWeek(s))),
    tx.done,
  ]);
}
