// A damaged part of a backup leaves what the device has. "Damaged" is what stands in the file and cannot be read, whole
// or in part; what is simply not in the file is `present` or undefined in NormalizedBackupData.

import { DEFAULT_SETTINGS, type AppSettings } from '../settings/databaseSettings';
import { isRecord } from '../../utils/guards';
import type { BackupDataCategory, NormalizedBackupData } from './backupTypes';

/** The parts that replace or empty something on the device. The ones that only ever add need no name here. */
export type BackupPart =
  | 'program' | 'templates' | 'strengthProgramStrategies'
  | 'sessionLogs' | 'planChangeProposals' | 'strengthProgramRecommendations' | 'mornings' | 'strengthMilestones'
  | 'plannedSessions'
  | 'trainingGoals' | 'goalMilestones' | 'goalMilestoneProgress' | 'skillGoals'
  | 'capabilityEvidence' | 'injuryNotes'
  | 'settings' | 'goalEngineConfig' | 'adviceResponses' | 'missedTraining' | 'replacedRowsArchive' | 'routePlan' | 'soloPlan' | 'places' | 'savedRoutes';

export interface BackupDamage {
  parts: Partial<Record<BackupPart, true>>;
  /** Settings of which a value, or rows or fields of it, fell away. */
  settings: string[];
  /** The same for the fields of `strengthModel`, which holds many things that have nothing to do with each other. */
  strengthFields: string[];
}

const PARTS: Record<BackupDataCategory, BackupPart[]> = {
  program_and_templates: ['program', 'templates', 'strengthProgramStrategies'],
  training_history: ['sessionLogs', 'planChangeProposals', 'strengthProgramRecommendations', 'mornings', 'strengthMilestones'],
  planned_schedule: ['plannedSessions'],
  objectives_and_milestones: ['trainingGoals', 'goalMilestones', 'goalMilestoneProgress', 'skillGoals'],
  capability_evidence: ['capabilityEvidence'],
  injuries: ['injuryNotes'],
  app_settings: ['settings', 'goalEngineConfig', 'adviceResponses', 'missedTraining', 'replacedRowsArchive', 'routePlan', 'soloPlan', 'places', 'savedRoutes'],
};

export const isDamaged = (backup: Pick<NormalizedBackupData, 'damaged'>, ...parts: BackupPart[]): boolean => parts.some((p) => backup.damaged?.parts[p]);

export const categoryDamaged = (backup: Pick<NormalizedBackupData, 'damaged'>, category: BackupDataCategory): boolean => isDamaged(backup, ...PARTS[category]);

type Counted = (settings: Record<string, unknown>) => number;

// The app dropped this field for another one, so a file that still has it is old and not damaged.
const RETIRED_STRENGTH = new Set<string>(['learnStacks']);

const isEmpty = (v: unknown) => (Array.isArray(v) ? v.length === 0 : isRecord(v) && Object.keys(v).length === 0);

/**
 * Which settings of the file are damaged, at whatever depth. `countWith` cleans a set of settings and returns how much
 * it had to drop. A key that raises that count is damaged; so is one that fell away without being counted, because the
 * setting it belongs to is damaged.
 */
export function settingsDamage(raw: unknown, clean: Partial<AppSettings> | undefined, countWith: Counted): Pick<BackupDamage, 'settings' | 'strengthFields'> {
  const total = isRecord(raw) && clean ? countWith(raw) : 0;
  if (!isRecord(raw) || !clean || total === 0) return { settings: [], strengthFields: [] };
  const settings = Object.keys(raw).filter((key) => {
    if (raw[key] === undefined) return false;
    if (!(key in clean) && !isEmpty(raw[key])) return true;
    const { [key]: _left, ...rest } = raw;
    return countWith(rest) < total;
  });
  const model = raw.strengthModel;
  // The strength model counts what it corrects as one, so each field is asked by itself.
  const strengthFields = settings.includes('strengthModel') && isRecord(model)
    ? Object.keys(model).filter((k) => model[k] !== undefined && !RETIRED_STRENGTH.has(k) && countWith({ strengthModel: { [k]: model[k] } }) > 0)
    : [];
  return { settings, strengthFields };
}

/** The rows of the file that the device does not have: beside damage nothing that stands there is written over. */
export function onlyNew<T extends { id: string }>(incoming: T[], own: readonly { id: string }[]): T[] {
  const ids = new Set(own.map((r) => r.id));
  return incoming.filter((r) => !ids.has(r.id));
}

/**
 * The places and the saved routes of the file, or neither when one of them is damaged and the device has any. They hang
 * together: a route goes with its place, so half of the pair would still cost a route.
 */
export function placesBesideDamage(backup: Pick<NormalizedBackupData, 'places' | 'savedRoutes' | 'damaged'>, own: { places?: readonly unknown[]; savedRoutes?: readonly unknown[] }): Pick<NormalizedBackupData, 'places' | 'savedRoutes'> {
  const nothingHere = own.places?.length === 0 && !own.savedRoutes?.length;
  return isDamaged(backup, 'places', 'savedRoutes') && !nothingHere ? {} : { places: backup.places, savedRoutes: backup.savedRoutes };
}

// Lists of which the import keeps the rows of the device anyway (backupMerge.ts#mergeSettingsHistory). The readable rows
// of a damaged one still come along.
const KEEPS_ROWS = new Set<string>([
  'weightEntries', 'externalOneRm', 'customSports', 'sportHandling', 'illnessEpisodes', 'reentryWeeks', 'leavePeriods', 'nightJudgments',
  'legEaseDays', 'legAnswers', 'legFactorLog', 'firstSheet', 'testJudgments', 'sweatEntries', 'sweatPre', 'routeLongerDeclined',
  'sportRestOffers', 'influences', 'journey', 'weeklyIntentions', 'morningCheckIns', 'weeklyHealthChecks', 'zoneAnswers', 'strapWorn',
  'shelterAsked', 'heartRateHistory', 'sourceMaxApplied',
]);

// The same for the fields of the strength model (backupTyped.ts#joinedTyped and the level in mergeSettingsHistory).
const JOINED_FIELDS = new Set<string>(['exerciseNotes', 'restSeconds', 'profiles', 'activeProfileId', 'budgetChanges', 'levelHistory', 'levelAsked']);

/**
 * The settings of the file, with the value of the device in the place of each damaged one. Where the device has nothing
 * but what every new phone starts with, there is nothing to leave, so what could be read counts there.
 */
export function settingsBesideDamage(backup: Pick<NormalizedBackupData, 'settings' | 'damaged'>, current: AppSettings): Partial<AppSettings> {
  const damage = backup.damaged;
  if (!damage || damage.settings.length === 0) return backup.settings;
  const own = current as unknown as Record<string, unknown>;
  const start = DEFAULT_SETTINGS as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...backup.settings };
  for (const key of damage.settings) {
    const readable = key in out;
    if (own[key] === undefined || (readable && (own[key] === start[key] || KEEPS_ROWS.has(key)))) continue;
    if (key !== 'strengthModel' || !readable) {
      out[key] = own[key];
      continue;
    }
    const mine = own.strengthModel as Record<string, unknown>;
    const model = { ...(out.strengthModel as Record<string, unknown>) };
    for (const field of damage.strengthFields) if (mine[field] !== undefined && !JOINED_FIELDS.has(field)) model[field] = mine[field];
    out.strengthModel = model;
  }
  // The length of strength belongs to the ladder, so the two stay together.
  if (own.calmLadder !== undefined && damage.settings.some((key) => key === 'calmLadder' || key === 'calmStrength')) {
    out.calmLadder = own.calmLadder;
    out.calmStrength = own.calmStrength;
  }
  return out as Partial<AppSettings>;
}
