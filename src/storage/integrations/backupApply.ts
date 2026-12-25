import { filterRecovery } from '../../engine/integrations/watchUse';
import { morningsToImport } from '../../engine/body/morningDouble';
import { getWatchState } from './externalActivities';
import { isPrunedMorning } from './wellness';
import type { RecoveryMetric } from '../../models/metrics';
import type { ActivityStreams } from '../../models/activityStreams';
import { BackupSnapshotsRepo, ActivityStreamsRepo, RecoveryMetricsRepo, applyBackupWrites } from '../core/database';
import { makeId } from '../../utils/id';
import type { NormalizedBackupData, BackupDataCategory, CategoryAction, ImportMode, PlanPolicy, ImportConflict, ImportPlan, PreImportSnapshot } from './backupTypes';
import { MISSED_MEMORY_KEY } from '../../engine/week/missedTraining';
import { REPLACED_ROWS_ARCHIVE_KEY } from '../../engine/forge/program/replacedRows';
import { isDamaged, settingsBesideDamage } from './backupDamage';
import { BackupMessageError } from './backupMessage';
import { clearForgeSessions } from '../../utils/forgeSessionStore';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { broughtBy, settingsUndo, type SettingsUndo } from './backupUndo';
import { joinedTyped } from './backupTyped';
import { defaultActionsForMode, resetWhenMissingKeys, settingsAfterFullRestore, type ResolvedListCategory } from './backupMerge';
import { DEFAULT_SETTINGS, SettingsRepo, type AppSettings } from '../settings/databaseSettings';
import { SKILL_GOALS_KEY } from '../goals/skillGoals';
import { STRENGTH_MILESTONES_KEY } from '../forge/strengthMilestones';
import { mergeStrengthMilestoneStores, readStrengthMilestoneStore } from '../core/migrationsStrengthMilestones';
import { OWN_SPOTS_KEY, ownSpotsChanged } from '../route/ownSpots';
import { mergeOwnSpotRows, updateOwnSpots } from '../core/migrationsOwnSpots';
import { ROUTE_PLAN_KEY, SOLO_PLAN_KEY } from '../route/routePlan';
import { PLACES_KEY, SAVED_ROUTES_KEY } from '../route/places';
import { PASSED_LENGTHS_KEY } from '../planning/passedLengths';
import { SESSION_ROUTES_KEY, forgetSessionRoutesCache } from '../route/sessionRoutes';
import { readSessionRouteList } from '../core/migrationsSessionRoutes';
import { mergeSessionRoutes, routesOfSessions } from '../../engine/route/sessionRoute';
import { readSavedRouteList, routesOfPlaces } from '../core/migrationsPlaces';
import { readSkillGoalStore } from '../core/migrationsSkill';
import { mergeSkillStores } from '../../engine/goals/skillGoal';
import { chosenLanguage } from '../../engine/settings/languageSettings';
import { DEFAULT_LANGUAGE } from '../../text/language';
import { readLanguageCopy, setLanguageCopy } from '../../text/languageCopy';
import { backupPairAfterRestore, newestBackupPair } from '../../engine/integrations/backupSince';
import { loadCurrentData, computeDiff } from './backupPreview';

// Enough to undo the last few imports. Each copy is the whole database, so older ones only cost storage.
const MAX_SNAPSHOTS = 5;

export async function listSnapshots(): Promise<PreImportSnapshot[]> {
  const all = await BackupSnapshotsRepo.getAll();
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * `incoming`: the settings the import is going to write over those of the device, when it does. `undo`: the
 * steps of putting back a copy of this device, so that an older copy later does not take their rows for those of an
 * import.
 */
export async function createPreImportSnapshot(incoming: Partial<AppSettings> = {}, { undo }: { undo?: readonly SettingsUndo[] } = {}): Promise<PreImportSnapshot> {
  const own = await SettingsRepo.get();
  const envelope = await buildBackupEnvelope({ streams: false, mornings: false, wholeState: true });
  const snapshot: PreImportSnapshot = {
    id: makeId('snapshot'),
    createdAt: new Date().toISOString(),
    envelope,
    ...broughtBy(incoming, own),
    ...(undo ? { importedRows: {}, typedAfter: joinedTyped(settingsAfterUndo(own, undo).strengthModel, undefined) } : {}),
    knownPreferences: resetWhenMissingKeys(),
    ...(chosenLanguage(envelope.payload.settings) ? {} : { runningLanguage: readLanguageCopy() ?? DEFAULT_LANGUAGE }),
    reason: 'pre_import',
  };
  await BackupSnapshotsRepo.put(snapshot);
  // Putting back a copy clears only after the write, so that a write that fails leaves every copy to try again with.
  if (!undo) {
    // One left by an import that failed: without this every try would push out a copy that is worth something.
    for (const old of (await BackupSnapshotsRepo.getAll()).filter((s) => s.unused)) await BackupSnapshotsRepo.delete(old.id);
    await clearOldSnapshots();
  }
  return snapshot;
}

const settingsAfterUndo = (now: AppSettings, steps: readonly SettingsUndo[]): AppSettings =>
  steps.reduce((settings, step) => settingsAfterFullRestore(settings, step.copy, step), now);

async function clearOldSnapshots(): Promise<void> {
  const all = await listSnapshots();
  for (const old of all.slice(MAX_SNAPSHOTS)) await BackupSnapshotsRepo.delete(old.id);
}

/**
 * Everything returns to the moment of the copy, except trainings logged since: history is append-only, so those are
 * never deleted. It takes a copy of its own first, so that this can be undone too.
 */
export async function restoreSnapshot(id: string): Promise<void> {
  const all = await listSnapshots();
  const at = all.findIndex((s) => s.id === id);
  const snapshot = all[at];
  if (!snapshot) throw new BackupMessageError('Deze kopie bestaat niet meer.');
  // What the check refuses here was on this device itself, so it damages nothing, and undoing goes back whole.
  const { damaged: _ownRows, ...backup } = normalizeBackupToCurrentModel(snapshot.envelope, { ownCopy: true });
  const undo = all.slice(0, at + 1).map(settingsUndo);
  const before = await createPreImportSnapshot(backup.settings, { undo });
  const selections = defaultActionsForMode('full_restore');
  const plan = createImportPlan(backup, 'full_restore', selections, 'restore_backup_plan', [], before.id);
  try {
    await applyImportPlan(backup, plan, { undo });
  } catch (err) {
    // Nothing changed, so the copy of this attempt holds what is there now. Every try would leave one more.
    await BackupSnapshotsRepo.delete(before.id).catch(() => undefined);
    throw err;
  }
  // Without a chosen language the app opens again in the one it ran in when the copy was made.
  if (snapshot.runningLanguage && !chosenLanguage(await SettingsRepo.get())) setLanguageCopy(snapshot.runningLanguage);
  // The settings are back already; one copy too many goes at the next import.
  await clearOldSnapshots().catch(() => undefined);
}

export function createImportPlan(
  backup: NormalizedBackupData,
  mode: ImportMode,
  categorySelections: Partial<Record<BackupDataCategory, CategoryAction>>,
  planPolicy: PlanPolicy | undefined,
  conflicts: ImportConflict[],
  preImportSnapshotId: string,
): ImportPlan {
  return {
    id: makeId('importplan'),
    sourceBackupSchemaVersion: backup.sourceBackupSchemaVersion,
    backupCreatedAt: backup.createdAt,
    mode,
    categorySelections,
    planPolicy,
    conflicts,
    preImportSnapshotId,
    approvedAt: new Date().toISOString(),
  };
}

/**
 * Does exactly what was approved: it asks nothing again and only works out the same resolveListCategory result. The
 * copy (createPreImportSnapshot) must exist before the user sees the confirmation, so that an import can always be
 * undone.
 *
 * `undo`: the file is a pre-import copy of this device. It holds that copy and every one made after it, newest first:
 * going back to an older copy is undoing the imports one at a time, worked out here and written once. A copy carries the
 * device's own "Laatste back-up" and list, and the newest of that pair and the one on the device stays.
 */
export async function applyImportPlan(backup: NormalizedBackupData, plan: ImportPlan, options: { undo?: readonly SettingsUndo[] } = {}): Promise<void> {
  const current = await loadCurrentData();
  const { resolved, effective } = computeDiff(current, backup, plan.categorySelections, plan.planPolicy);

  const touches = (a: CategoryAction) => a !== 'keep_current' && a !== 'ignore';
  // A replace clears the store and writes the whole list. A merge writes only the rows that are new or that the file
  // changes, never the device's own rows back from the copy read above, because they can have changed since.
  const listWrite = <T,>(action: CategoryAction, r: ResolvedListCategory<T> | undefined) => {
    if (!r || !touches(action)) return undefined;
    if (action === 'replace') return { clear: true, puts: r.final };
    return r.writes.length > 0 ? { clear: false, puts: r.writes } : undefined;
  };
  // History only grows: only rows that are new, and only when the store still lacks them at the moment of writing
  // (databaseBackupWrites.ts, onlyNew).
  const historyWrite = <T,>(r: ResolvedListCategory<T> | undefined) =>
    r && r.writes.length > 0 ? { clear: false, onlyNew: true, puts: r.writes } : undefined;

  const programAction = effective.program_and_templates;
  const historyAction = effective.training_history;
  const goalsAction = effective.objectives_and_milestones;

  // A device without a program gets one from the backup. The flag is set, so that the default strength block does not
  // turn up unasked at the next update (storage/goals/goalMigration.ts#migrateStrengthProgramDefault).
  const restoredMeta: Record<string, unknown> = !current.program && touches(programAction) && resolved.program ? { strengthProgramDefaultSeeded: true } : {};

  // Series only for logs that are there afterwards, and never over a set the device already has: its own is the newer
  // reading. With "Volledige reeks bewaren" off no series are written at all.
  let streamPuts: ActivityStreams[] = [];
  const keepStreams = (resolved.settings ?? current.settings)?.keepStreams !== false;
  if (keepStreams && touches(historyAction) && backup.activityStreams && backup.activityStreams.length > 0) {
    const have = new Set(await ActivityStreamsRepo.keys());
    const logIds = new Set(resolved.sessionLogs.final.map((l) => l.id));
    streamPuts = backup.activityStreams.filter((s) => logIds.has(s.logId) && !have.has(s.logId));
  }

  // Only mornings the device does not have, because its own is the newer reading, and no morning without a source that
  // adds nothing to one with a source on the same day (engine/body/morningDouble.ts#morningsToImport). What is off
  // under "Wat ASCEND van je horloge gebruikt" stays out of the mornings that pruneWellness touches (isPrunedMorning).
  // Any other morning is written whole: it cannot be fetched again, and every reader filters what is off.
  let morningPuts: RecoveryMetric[] = [];
  if (touches(historyAction) && backup.mornings && backup.mornings.length > 0) {
    const fresh = morningsToImport(await RecoveryMetricsRepo.getAll(), backup.mornings);
    const withSource = new Map(filterRecovery(fresh.filter(isPrunedMorning), (await getWatchState()).use).map((m) => [m.id, m]));
    morningPuts = fresh.flatMap((m) => (!isPrunedMorning(m) ? [m] : withSource.has(m.id) ? [withSource.get(m.id)!] : []));
  }

  // What merges with the device (history lists in settings, skill goals, routes that stay with the places) is merged
  // again with what is stored at the moment of writing, inside the transaction. A weighing or a route saved between the
  // preview and "Akkoord" is not lost.
  const settingsWrite = resolved.settings && effective.app_settings === 'replace' && backup.settings
    ? (stored: unknown): AppSettings => {
      const now: AppSettings = { ...DEFAULT_SETTINGS, ...(stored as Partial<AppSettings> | undefined) };
      const next: AppSettings = options.undo
        ? settingsAfterUndo(now, options.undo)
        : settingsAfterFullRestore(now, settingsBesideDamage(backup, now));
      // "Laatste back-up" and its list belong to the device and travel as a pair. The time inside the file is that of
      // the backup before it, so it is never copied over. A pre-import copy carries its own pair, and the newest of the
      // two stays.
      const pair = options.undo
        ? newestBackupPair(now, backup.settings, Date.now())
        : backupPairAfterRestore(now, backup.fileCreatedAt, backup.sessionLogs.map((l) => l.id), Date.now());
      for (const key of ['lastExportedAt', 'lastBackupLogs'] as const) {
        if (pair[key] === undefined) delete next[key];
        else Object.assign(next, { [key]: pair[key] });
      }
      return next;
    }
    : resolved.settings;
  const metaWrites: Record<string, unknown> = { ...resolved.meta, ...restoredMeta };
  if (SKILL_GOALS_KEY in metaWrites && backup.skillGoals) {
    const incoming = backup.skillGoals;
    const replace = goalsAction === 'replace' && !isDamaged(backup, 'skillGoals');
    metaWrites[SKILL_GOALS_KEY] = (stored: unknown) => mergeSkillStores(readSkillGoalStore(stored), incoming, replace);
  }
  // Merged with what is stored at the moment of writing; the device wins.
  if (STRENGTH_MILESTONES_KEY in metaWrites && backup.strengthMilestones) {
    const incoming = backup.strengthMilestones;
    metaWrites[STRENGTH_MILESTONES_KEY] = (stored: unknown) => mergeStrengthMilestoneStores(readStrengthMilestoneStore(stored), incoming);
  }
  if (OWN_SPOTS_KEY in metaWrites && backup.ownSpots) {
    const incoming = backup.ownSpots;
    metaWrites[OWN_SPOTS_KEY] = (stored: unknown) => updateOwnSpots(stored, (rows) => mergeOwnSpotRows(rows, incoming));
  }
  // A damaged one comes only where the device has none.
  for (const [key, part] of [[MISSED_MEMORY_KEY, 'missedTraining'], [REPLACED_ROWS_ARCHIVE_KEY, 'replacedRowsArchive'], [ROUTE_PLAN_KEY, 'routePlan'], [SOLO_PLAN_KEY, 'soloPlan']] as const) {
    if (!(key in metaWrites) || !isDamaged(backup, part)) continue;
    const incoming = metaWrites[key];
    metaWrites[key] = (stored: unknown) => stored ?? incoming;
  }
  if (SAVED_ROUTES_KEY in metaWrites && PLACES_KEY in metaWrites && backup.places && !backup.savedRoutes) {
    const places = backup.places;
    metaWrites[SAVED_ROUTES_KEY] = (stored: unknown) => routesOfPlaces(readSavedRouteList(stored), places);
  }

  // The routes per planned session belong to the planning. With the planning from the file its routes come along and
  // win on the same id, and only those of a session that is there afterwards stay. Without the field the device keeps
  // its own. Read at the moment of writing, inside the transaction.
  if (touches(effective.planned_schedule)) {
    const incoming = backup.sessionRoutes;
    const finalSessions = resolved.plannedSessions.final;
    metaWrites[SESSION_ROUTES_KEY] = (stored: unknown) => routesOfSessions(mergeSessionRoutes(readSessionRouteList(stored), incoming), finalSessions);
    // The lengths of the weeks behind you come with the planning they belong to. A file without them leaves it open which
    // program those weeks had, so the app starts to keep them again.
    const lengths = backup.passedLengths;
    metaWrites[PASSED_LENGTHS_KEY] = () => lengths ?? null;
  }

  try {
    await applyBackupWrites({
      programs: touches(programAction) && resolved.program ? { clear: true, puts: [resolved.program] } : undefined,
      sessionTemplates: listWrite(programAction, resolved.templates),
      strengthProgramStrategies: listWrite(programAction, resolved.strengthProgramStrategies),
      plannedSessions: touches(effective.planned_schedule) ? { clear: true, puts: resolved.plannedSessions.final } : undefined,
      // Never cleared: logs, milestone progress and audit trails only grow.
      sessionLogs: touches(historyAction) ? historyWrite(resolved.sessionLogs) : undefined,
      planChangeProposals: touches(historyAction) ? historyWrite(resolved.planChangeProposals) : undefined,
      strengthProgramRecommendations: touches(historyAction) ? historyWrite(resolved.strengthProgramRecommendations) : undefined,
      activityStreams: streamPuts.length > 0 ? { clear: false, onlyNew: true, puts: streamPuts } : undefined,
      recoveryMetrics: morningPuts.length > 0 ? { clear: false, onlyNew: true, puts: morningPuts } : undefined,
      trainingGoals: listWrite(goalsAction, resolved.trainingGoals),
      goalMilestones: listWrite(goalsAction, resolved.goalMilestones),
      goalMilestoneProgress: touches(goalsAction) ? historyWrite(resolved.goalMilestoneProgress) : undefined,
      capabilityEvidence: listWrite(effective.capability_evidence, resolved.capabilityEvidence),
      injuryNotes: listWrite(effective.injuries, resolved.injuryNotes),
      settings: settingsWrite,
      meta: Object.keys(metaWrites).length > 0 ? metaWrites : undefined,
    });
  } catch (err) {
    // This import brought nothing, so its copy may not say it did: undoing would take a later choice of the user.
    const copy = (await BackupSnapshotsRepo.getAll().catch(() => [])).find((s) => s.id === plan.preImportSnapshotId);
    if (copy) await BackupSnapshotsRepo.put({ ...copy, absentSettings: [], importedRows: {}, typedAfter: joinedTyped(copy.envelope.payload.settings?.strengthModel, undefined), unused: true }).catch(() => undefined);
    const detail = err instanceof Error ? ` (${err.message})` : '';
    throw new Error(`Importeren is mislukt. Er is niets gewijzigd.${detail}`);
  }
  // The planned sessions were replaced, so a running session belongs to the old planning and goes, with its drafts.
  if (touches(effective.planned_schedule) || touches(programAction)) clearForgeSessions();
  if (touches(effective.planned_schedule)) forgetSessionRoutesCache();
  if (OWN_SPOTS_KEY in metaWrites) ownSpotsChanged();
}
