import { joinedAnswers, withUndoneLists, type SettingsUndo } from './backupUndo';
import { joinedTyped, typedAfterUndo, withTyped } from './backupTyped';
import type { AppSettings } from '../core/database';
import { DEFAULT_SETTINGS } from '../settings/databaseSettings';
import { ADVICE_SPECS } from '../../engine/settings/settingsDiff';
import { stableJson } from '../../engine/planning/weeklyPrescriptionDiff';
import { mergeIntentions } from '../../engine/week/weeklyQuestion';
import { MAX_JUDGMENTS } from '../../engine/body/shortNight';
import { archiveLegAnswers } from '../../engine/body/legIndexLearning';
import { anchorsAfterImport } from '../../engine/body/heartAnchors';
import { appliedAfterRestore, refusedApplied } from '../../engine/integrations/sourceAnchors';
import { mergeBudgetChanges } from '../../engine/forge/program/strengthSettings/budgetChange';
import { todayISO } from '../../utils/dates';
import { MAX_LEG_EASE_DAYS } from '../../models/legEase';
import { MAX_LEG_ANSWERS, MAX_LEG_FACTOR_LOG } from '../core/migrationsLegIndex';
import { mergeSweatEntries } from '../../engine/body/sweat';
import { mergeSportRestOffers } from '../../engine/history/sportRestOffer';
import { mergeFirstSheet } from '../../engine/today/adviceFirst';
import { mergeTestJudgments } from '../../engine/running/testJudgment';
import { dedupeInfluencesByPlace } from '../core/migrations';
import { mergeExternalOneRm } from '../../engine/forge/exercises/externalOneRm';
import { mergeJourneyState } from '../../engine/goals/journey';
import { isHealthConnectWeight } from '../../engine/body/bodyWeight';
import type { WeightEntry } from '../../models/metrics';
import type { BackupDataCategory, CategoryAction, ImportMode, PlanPolicy, ImportConflict } from './backupTypes';
import { FORGE_SLIM_KEYS } from '../core/migrationsSettings';
import { mergeLevelAsked, mergeLevelHistory } from '../../engine/forge/program/strengthLevel';

/**
 * Not every action makes sense for every category. The planned schedule follows the PlanPolicy question, because
 * merging two schedules has no clear meaning. Training history has no 'replace': logs are append-only, so an import may
 * never delete one, and restoring an older backup adds what is missing.
 */
export const CATEGORY_SUPPORTED_ACTIONS: Record<BackupDataCategory, CategoryAction[]> = {
  program_and_templates: ['keep_current', 'merge', 'replace'],
  training_history: ['keep_current', 'merge', 'ignore'],
  planned_schedule: ['keep_current', 'replace'],
  objectives_and_milestones: ['keep_current', 'merge', 'replace'],
  capability_evidence: ['keep_current', 'merge', 'replace', 'ignore'],
  injuries: ['keep_current', 'merge', 'replace', 'ignore'],
  app_settings: ['keep_current', 'replace'],
};

/**
 * Merge leaves planned_schedule out on purpose: only the PlanPolicy answer touches the schedule. Custom starts from the
 * same choices as merge, because a sensible start is easier to adjust than an empty one.
 */
export function defaultActionsForMode(mode: ImportMode): Partial<Record<BackupDataCategory, CategoryAction>> {
  if (mode === 'full_restore') {
    return {
      program_and_templates: 'replace',
      training_history: 'merge',
      planned_schedule: 'replace',
      objectives_and_milestones: 'replace',
      capability_evidence: 'replace',
      injuries: 'replace',
      app_settings: 'replace',
    };
  }
  // Merge and custom.
  return {
    program_and_templates: 'merge',
    training_history: 'merge',
    objectives_and_milestones: 'merge',
    capability_evidence: 'merge',
    injuries: 'merge',
    app_settings: 'keep_current',
  };
}

export function defaultPlanPolicyForMode(mode: ImportMode): PlanPolicy {
  return mode === 'full_restore' ? 'restore_backup_plan' : 'keep_current_plan';
}

export interface Keyed {
  id: string;
}

export interface ResolvedListCategory<T> {
  final: T[];
  /**
   * Only the rows a merge has to write: new ones, and with allowReplaceOverwrite the ones the file changes. A row the
   * device already has, or keeps because it differs (history), is never written back from the copy read for the
   * preview, because it can have changed since (backupApply.ts). A 'replace' clears the store first and writes `final`.
   */
  writes: T[];
  toAdd: number;
  toReplace: number;
  toSkipDuplicate: number;
  toRemove: number;
  conflicts: ImportConflict[];
}

const eventOrder = (a: unknown, b: unknown): number => {
  const [x, y] = [a, b] as { at?: unknown; id?: unknown }[];
  return Number(x?.at) - Number(y?.at) || String(x?.id).localeCompare(String(y?.id));
};

/**
 * The same content. Reading a file back changes the order of fields, and it sorts the events of a Forge training by
 * time (cleanForgeLog), while the training on the device can hold them as they came in. Neither is a difference. The
 * order of every other list counts.
 */
export function sameContent(a: unknown, b: unknown): boolean {
  if (JSON.stringify(a) === JSON.stringify(b)) return true;
  const even = (v: unknown) => stableJson(v && typeof v === 'object' && Array.isArray((v as { forgeLog?: unknown }).forgeLog)
    ? { ...v, forgeLog: [...(v as { forgeLog: unknown[] }).forgeLog].sort(eventOrder) }
    : v);
  return even(a) === even(b);
}

/**
 * With allowReplaceOverwrite false a conflict (same id, other content) is reported and never applied, because logs and
 * milestone progress are append-only. Records that may change (InjuryNote) pass true: the version in the backup wins.
 */
export function resolveListCategory<T extends Keyed>(
  action: CategoryAction,
  incoming: T[],
  current: T[],
  allowReplaceOverwrite: boolean,
): ResolvedListCategory<T> {
  if (action === 'keep_current' || action === 'ignore') {
    return { final: current, writes: [], toAdd: 0, toReplace: 0, toSkipDuplicate: 0, toRemove: 0, conflicts: [] };
  }
  const currentById = new Map(current.map((c) => [c.id, c]));
  if (action === 'replace') {
    const incomingIds = new Set(incoming.map((i) => i.id));
    let toAdd = 0;
    let toReplace = 0;
    let toSkipDuplicate = 0;
    for (const inc of incoming) {
      const existing = currentById.get(inc.id);
      if (!existing) toAdd++;
      else if (sameContent(existing, inc)) toSkipDuplicate++;
      else toReplace++;
    }
    const toRemove = current.filter((c) => !incomingIds.has(c.id)).length;
    return { final: incoming, writes: incoming, toAdd, toReplace, toSkipDuplicate, toRemove, conflicts: [] };
  }

  const final = [...current];
  const writes: T[] = [];
  const indexById = new Map(current.map((c, i) => [c.id, i]));
  let toAdd = 0;
  let toReplace = 0;
  let toSkipDuplicate = 0;
  const conflicts: ImportConflict[] = [];

  for (const inc of incoming) {
    const existingIndex = indexById.get(inc.id);
    if (existingIndex === undefined) {
      final.push(inc);
      writes.push(inc);
      toAdd++;
      continue;
    }
    const existing = final[existingIndex];
    if (sameContent(existing, inc)) {
      toSkipDuplicate++;
      continue;
    }
    if (allowReplaceOverwrite) {
      final[existingIndex] = inc;
      writes.push(inc);
      toReplace++;
    } else {
      conflicts.push({
        id: inc.id,
        reason: 'Bestaand record met dit id verschilt van de back-up en wordt niet overschreven (geschiedenis wordt nooit herschreven).',
      });
    }
  }

  return { final, writes, toAdd, toReplace, toSkipDuplicate, toRemove: 0, conflicts };
}

/**
 * Lists that live inside AppSettings but are history, not preferences: a restore must never drop a weighing or an
 * illness that the device has and the backup does not. The result is the union, and the device's own record wins.
 */
export function mergeSettingsHistory(current: AppSettings, incoming: Partial<AppSettings>): Partial<AppSettings> {
  const merged: Partial<AppSettings> = { ...incoming };
  // A full restore is the state of the backup. Without a strengthModel in the backup the merge would leave the current
  // Forge mode, aim and block preferences in place, so those go back to the advice. With one, it holds as a whole.
  if (!incoming.strengthModel && current.strengthModel && FORGE_SLIM_KEYS.some((k) => current.strengthModel?.[k] !== undefined)) {
    const rest: Record<string, unknown> = { ...current.strengthModel };
    for (const k of FORGE_SLIM_KEYS) delete rest[k];
    merged.strengthModel = rest as typeof current.strengthModel;
  }
  // The level is history: the lines and the days of "Liever niet" on the device stay, and what only the backup has
  // comes along. levelMode is a preference and follows the backup.
  if (incoming.strengthModel && (current.strengthModel?.levelHistory || current.strengthModel?.levelAsked)) {
    const model = { ...incoming.strengthModel };
    if (current.strengthModel.levelHistory || model.levelHistory) model.levelHistory = mergeLevelHistory(model.levelHistory, current.strengthModel.levelHistory);
    if (current.strengthModel.levelAsked || model.levelAsked) model.levelAsked = mergeLevelAsked(model.levelAsked, current.strengthModel.levelAsked);
    merged.strengthModel = model;
  }
  if (incoming.weightEntries || current.weightEntries) {
    // Per day and place: a weighing from Health Connect has its own place beside the user's own or MacroFactor's
    // (engine/body/bodyWeight.ts#sameWeightPlace).
    const placeOf = (e: WeightEntry) => `${e.date}|${isHealthConnectWeight(e) ? 'hc' : 'own'}`;
    const byDate = new Map((incoming.weightEntries ?? []).map((e) => [placeOf(e), e]));
    for (const e of current.weightEntries ?? []) {
      // The device's own record wins, but a fat percentage that only the backup has is added to it.
      const fromBackup = byDate.get(placeOf(e));
      byDate.set(placeOf(e), e.fatPct === undefined && fromBackup?.fatPct !== undefined ? { ...e, fatPct: fromBackup.fatPct } : e);
    }
    merged.weightEntries = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
  // The 1RM from MacroFactor is history too.
  if (incoming.externalOneRm || current.externalOneRm) {
    merged.externalOneRm = mergeExternalOneRm(incoming.externalOneRm, current.externalOneRm ?? []);
  }
  // Per sport the choice on this device wins.
  if (incoming.customSports || current.customSports) {
    const byType = new Map((incoming.customSports ?? []).map((c) => [c.type, c]));
    for (const c of current.customSports ?? []) byType.set(c.type, c);
    merged.customSports = [...byType.values()];
  }
  if (incoming.sportHandling || current.sportHandling) {
    merged.sportHandling = { ...(incoming.sportHandling ?? {}), ...(current.sportHandling ?? {}) };
  }
  if (incoming.illnessEpisodes || current.illnessEpisodes) {
    const byId = new Map((incoming.illnessEpisodes ?? []).map((e) => [e.id, e]));
    for (const e of current.illnessEpisodes ?? []) byId.set(e.id, e);
    merged.illnessEpisodes = [...byId.values()].sort((a, b) => a.startDate.localeCompare(b.startDate));
  }
  // Per first day.
  if (incoming.reentryWeeks || current.reentryWeeks) {
    const byFrom = new Map((incoming.reentryWeeks ?? []).map((w) => [w.from, w]));
    for (const w of current.reentryWeeks ?? []) byFrom.set(w.from, w);
    merged.reentryWeeks = [...byFrom.values()].sort((a, b) => a.from.localeCompare(b.from));
  }
  // Planned sessions on the device carry a marker of the period that moved them. A dropped period could no longer be
  // removed to put them back.
  if (incoming.leavePeriods || current.leavePeriods) {
    const byId = new Map((incoming.leavePeriods ?? []).map((p) => [p.id, p]));
    for (const p of current.leavePeriods ?? []) byId.set(p.id, p);
    merged.leavePeriods = [...byId.values()].sort((a, b) => a.startDate.localeCompare(b.startDate));
  }
  // Cut to the newest MAX_JUDGMENTS, as the list on the device is. A restore brings back a verdict that was undone on
  // this device.
  if (incoming.nightJudgments || current.nightJudgments) {
    const byDate = new Map((incoming.nightJudgments ?? []).map((j) => [j.date, j]));
    for (const j of current.nightJudgments ?? []) byDate.set(j.date, j);
    merged.nightJudgments = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_JUDGMENTS);
  }
  // Per date and training.
  if (incoming.legEaseDays || current.legEaseDays) {
    const byKey = new Map((incoming.legEaseDays ?? []).map((d) => [`${d.date}|${d.plannedSessionId}`, d]));
    for (const d of current.legEaseDays ?? []) byKey.set(`${d.date}|${d.plannedSessionId}`, d);
    merged.legEaseDays = [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at)).slice(-MAX_LEG_EASE_DAYS);
  }
  // Per date (answers), and per time and source (decisions). The last row in time sets the factor, so an old "Akkoord"
  // from the backup never wins over a newer decision on the device.
  if (incoming.legAnswers || current.legAnswers) {
    const byDate = new Map((incoming.legAnswers ?? []).map((a) => [a.date, a]));
    for (const a of current.legAnswers ?? []) byDate.set(a.date, a);
    merged.legAnswers = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_LEG_ANSWERS);
  }
  // An answer you gave since the back-up stays. A morning that falls out of the list goes to your own leg index, as with
  // SettingsRepo.set.
  Object.assign(merged, joinedAnswers(incoming, current));
  const mornings = [...(current.morningCheckIns ?? []), ...(incoming.morningCheckIns ?? [])];
  const legAnswers = archiveLegAnswers(merged.legAnswers, mornings, merged.morningCheckIns, todayISO());
  if (new Set(mornings.map((m) => m.date)).size > (merged.morningCheckIns?.length ?? 0) && legAnswers) merged.legAnswers = legAnswers;
  if (incoming.legFactorLog || current.legFactorLog) {
    const byKey = new Map((incoming.legFactorLog ?? []).map((e) => [`${e.at}|${e.source}`, e]));
    for (const e of current.legFactorLog ?? []) byKey.set(`${e.at}|${e.source}`, e);
    merged.legFactorLog = [...byKey.values()].sort((a, b) => a.at.localeCompare(b.at)).slice(-MAX_LEG_FACTOR_LOG);
  }
  // Per id the furthest state, so that a sheet that was shown does not come back.
  if (incoming.firstSheet || current.firstSheet) {
    merged.firstSheet = mergeFirstSheet(current.firstSheet, incoming.firstSheet);
  }
  if (incoming.testJudgments || current.testJudgments) {
    merged.testJudgments = mergeTestJudgments(incoming.testJudgments, current.testJudgments);
  }
  if (incoming.sweatEntries || current.sweatEntries) {
    merged.sweatEntries = mergeSweatEntries(current.sweatEntries, incoming.sweatEntries);
  }
  // A weight from before a training is a draft: one per day.
  if (incoming.sweatPre || current.sweatPre) {
    const byDate = new Map((incoming.sweatPre ?? []).map((p) => [p.date, p]));
    for (const p of current.sweatPre ?? []) byDate.set(p.date, p);
    merged.sweatPre = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
  // Only adding: what was declined here stays declined.
  if (incoming.routeLongerDeclined || current.routeLongerDeclined) {
    merged.routeLongerDeclined = [...new Set([...(incoming.routeLongerDeclined ?? []), ...(current.routeLongerDeclined ?? [])])].slice(-200);
  }
  if (incoming.sportRestOffers || current.sportRestOffers) {
    merged.sportRestOffers = mergeSportRestOffers(current.sportRestOffers, incoming.sportRestOffers);
  }
  // Per id the newest updatedAt wins, and on a tie the device. A note removed on this device comes back with a restore.
  if (incoming.influences || current.influences) {
    const byId = new Map((incoming.influences ?? []).map((e) => [e.id, e]));
    for (const e of current.influences ?? []) {
      const theirs = byId.get(e.id);
      if (!theirs || e.updatedAt >= theirs.updatedAt) byId.set(e.id, e);
    }
    merged.influences = dedupeInfluencesByPlace([...byId.values()]).sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  }
  if (incoming.journey || current.journey) merged.journey = mergeJourneyState(current.journey, incoming.journey);
  if (incoming.weeklyIntentions || current.weeklyIntentions) {
    merged.weeklyIntentions = mergeIntentions(incoming.weeklyIntentions, current.weeklyIntentions);
  }
  return merged;
}

// Replacing the settings gives a preference that is missing from the backup its advice, not the current value of this
// device. Preferences are only the fields the settings registry declares
// (engine/settings/settingsDiff.ts#ADVICE_SPECS). Everything else stays: what the user entered or the device learned,
// answers to proposals and the history lists. A new field is therefore data until it is declared. "Laatste back-up" and
// its list are decided in backupApply.ts.
const NOT_RESET = new Set<string>([
  // One whole with the profiles, bars and plates: only mode and aim go back (mergeSettingsHistory), never the model.
  'strengthModel',
  // Belongs to the choice "Beginnersopbouw" but is the state of the ladder itself.
  'beginnerLadder',
  // Set with "Akkoord" and steering a running plan: silently going back to the advice would change that plan unnoticed.
  'beginnerStart',
  'beginnerBuild',
  'strengthTraining',
]);
let resetKeys: string[] | undefined;
export function resetWhenMissingKeys(): string[] {
  resetKeys ??= [...new Set(ADVICE_SPECS.flatMap((spec) => Object.keys(spec.reset({} as AppSettings))))].filter((k) => !NOT_RESET.has(k));
  return resetKeys;
}

/**
 * `undo`: only when undoing an import. In a file a missing setting that is no preference means: leave it as it is.
 */
export function settingsAfterFullRestore(current: AppSettings, backup: Partial<AppSettings>, undo?: SettingsUndo): AppSettings {
  const next: AppSettings = { ...current };
  const merged = mergeSettingsHistory(current, backup) as Record<string, unknown>;
  const gone = [...(undo?.absent ?? []), ...(undo?.preferences ?? resetWhenMissingKeys()).filter((key) => !(key in backup))];
  for (const key of gone) delete (next as unknown as Record<string, unknown>)[key];
  // Only a copy of the device can hold a key with undefined. Then the whole model goes, except the level: its lines and
  // the days of "Liever niet" are history.
  const modelGoes = undo?.absent.includes('strengthModel') || ('strengthModel' in backup && backup.strengthModel === undefined);
  if (modelGoes) {
    const { levelHistory, levelAsked } = current.strengthModel ?? {};
    merged.strengthModel = levelHistory || levelAsked ? { ...(levelHistory ? { levelHistory } : {}), ...(levelAsked ? { levelAsked } : {}) } : undefined;
  }
  if (backup.strengthModel || (undo && modelGoes)) {
    const [own, theirs] = [current.strengthModel, backup.strengthModel];
    const typed = undo ? typedAfterUndo(theirs, undo.typedAfter, own) : joinedTyped(theirs, own);
    merged.strengthModel = withTyped(merged.strengthModel as AppSettings['strengthModel'], typed);
  }
  // The length of strength belongs to the ladder of the file, and only says something when it is there.
  if (backup.calmLadder && !('calmStrength' in backup)) delete next.calmStrength;
  // A preference that AppSettings requires gets its default back.
  const restored: AppSettings = { ...DEFAULT_SETTINGS, ...next, ...merged };
  // An import that brought the whole list takes it back when it is undone, except a number that was put back.
  const brought = !!undo && backup.sourceMaxApplied === undefined;
  const applied = appliedAfterRestore(brought ? { ...current, sourceMaxApplied: refusedApplied(current) } : current, brought ? undefined : backup.sourceMaxApplied, restored.heartRate?.maxHr);
  if (applied) restored.sourceMaxApplied = applied;
  else delete restored.sourceMaxApplied;
  if (!undo) {
    const history = anchorsAfterImport(current, backup, restored, todayISO());
    if (history) restored.heartRateHistory = history;
    const budgets = mergeBudgetChanges(backup.strengthModel?.budgetChanges, current.strengthModel?.budgetChanges);
    if (backup.strengthModel && budgets.length > 0) restored.strengthModel = { ...restored.strengthModel, budgetChanges: budgets };
  }
  return undo ? withUndoneLists(undo, current, restored) : restored;
}
