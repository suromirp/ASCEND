// Compares the backup with what is on the device and shows the outcome, without writing anything.

import { anySportDefinition, type AnySportId } from '../../data/sports';
import { MISSED_MEMORY_KEY } from '../../engine/week/missedTraining';
import { REPLACED_ROWS_ARCHIVE_KEY } from '../../engine/forge/program/replacedRows';
import { isEmptyStart } from '../../engine/planning/freshStart';
import type { Program } from '../../models/program';
import type { SessionTemplate, PlannedSession, SessionLog } from '../../models/training';
import type { TrainingGoal, GoalMilestone, GoalMilestoneProgress } from '../../models/goals';
import type { CapabilityEvidence } from '../../models/capability';
import type { InjuryNote } from '../../models/injury';
import { ProgramsRepo, SessionTemplatesRepo, PlannedSessionsRepo, SessionLogsRepo, TrainingGoalsRepo, GoalMilestonesRepo, GoalMilestoneProgressRepo, CapabilityEvidenceRepo, InjuryNotesRepo, SettingsRepo, PlanChangeProposalsRepo, StrengthProgramStrategiesRepo, StrengthProgramRecommendationsRepo, type AppSettings } from '../core/database';
import type { PlanChangeProposal } from '../../models/planChange';
import type { StrengthProgramStrategy, StrengthProgramRecommendation } from '../../models/strengthProgram';
import { ROUTE_PLAN_KEY, SOLO_PLAN_KEY } from '../route/routePlan';
import { SKILL_GOALS_KEY, loadSkillGoals } from '../goals/skillGoals';
import { STRENGTH_MILESTONES_KEY, loadStrengthMilestones } from '../forge/strengthMilestones';
import { mergeStrengthMilestoneStores } from '../core/migrationsStrengthMilestones';
import type { StrengthMilestoneStore } from '../../models/strengthMilestone';
import { mergeSkillStores } from '../../engine/goals/skillGoal';
import type { SkillGoalStore } from '../../models/skillGoals';
import { OWN_SPOTS_KEY, loadOwnSpotRows } from '../route/ownSpots';
import { mergeOwnSpotRows, spotsOfRows, type OwnSpotRow } from '../core/migrationsOwnSpots';
import { PLACES_KEY, SAVED_ROUTES_KEY, readPlaceStore } from '../route/places';
import { routesOfPlaces } from '../core/migrationsPlaces';
import type { Place, SavedRoute } from '../../models/place';
import { stableJson } from '../../engine/planning/weeklyPrescriptionDiff';
import { placesText } from '../../text/places';
import { CURRENT_BACKUP_SCHEMA_VERSION, ALL_CATEGORIES, type NormalizedBackupData, type BackupDataCategory, type CategoryAction, type PlanPolicy, type ImportDiffEntry, type ImportPreview } from './backupTypes';
import { categoryDamaged, isDamaged, onlyNew, placesBesideDamage, settingsBesideDamage } from './backupDamage';
import { type ResolvedListCategory, type Keyed, resolveListCategory, settingsAfterFullRestore, sameContent } from './backupMerge';

function resolvePlannedScheduleAction(planPolicy: PlanPolicy | undefined): CategoryAction {
  return planPolicy === 'restore_backup_plan' ? 'replace' : 'keep_current';
}

interface CurrentData {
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
  strengthProgramStrategies: StrengthProgramStrategy[];
  strengthProgramRecommendations: StrengthProgramRecommendation[];
  planChangeProposals: PlanChangeProposal[];
  // Optional, so that a caller without it reads as "nothing on the device".
  skillGoals?: SkillGoalStore;
  // Optional, for the same reason.
  strengthMilestones?: StrengthMilestoneStore;
  // Optional, for the same reason.
  ownSpots?: OwnSpotRow[];
  // Undefined when they could not be read, which is never the same as "no places".
  places?: Place[];
  savedRoutes?: SavedRoute[];
}

export async function loadCurrentData(): Promise<CurrentData> {
  const [programs, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones, goalMilestoneProgress, capabilityEvidence, injuryNotes, settings, strengthProgramStrategies, strengthProgramRecommendations, planChangeProposals] = await Promise.all([
    ProgramsRepo.getAll(),
    SessionTemplatesRepo.stored(),
    PlannedSessionsRepo.getAll(),
    SessionLogsRepo.getAll(),
    TrainingGoalsRepo.getAll(),
    GoalMilestonesRepo.getAll(),
    GoalMilestoneProgressRepo.getAll(),
    CapabilityEvidenceRepo.getAll(),
    InjuryNotesRepo.getAll(),
    SettingsRepo.get(),
    StrengthProgramStrategiesRepo.getAll(),
    StrengthProgramRecommendationsRepo.getAll(),
    PlanChangeProposalsRepo.getAll(),
  ]);
  const skillGoals = await loadSkillGoals();
  const strengthMilestones = await loadStrengthMilestones();
  const placeStore = await readPlaceStore();
  const ownSpots = await loadOwnSpotRows();
  return { ...(placeStore.ok ? { places: placeStore.places, savedRoutes: placeStore.routes } : {}), program: programs[0] ?? null, templates, plannedSessions, sessionLogs, trainingGoals, goalMilestones, goalMilestoneProgress, capabilityEvidence, injuryNotes, settings, strengthProgramStrategies, strengthProgramRecommendations, planChangeProposals, skillGoals, strengthMilestones, ownSpots };
}

interface DiffResult {
  diffByCategory: ImportDiffEntry[];
  settingsChanges: { key: string; current: unknown; incoming: unknown }[];
  // The action that is really applied per category: what the user asked, except 'keep_current' when the file does not
  // contain that category.
  effective: Record<BackupDataCategory, CategoryAction>;
  resolved: {
    program: Program | null;
    templates: ResolvedListCategory<SessionTemplate>;
    plannedSessions: ResolvedListCategory<PlannedSession>;
    sessionLogs: ResolvedListCategory<SessionLog>;
    trainingGoals: ResolvedListCategory<TrainingGoal>;
    goalMilestones: ResolvedListCategory<GoalMilestone>;
    goalMilestoneProgress: ResolvedListCategory<GoalMilestoneProgress>;
    capabilityEvidence: ResolvedListCategory<CapabilityEvidence>;
    injuryNotes: ResolvedListCategory<InjuryNote>;
    strengthProgramStrategies: ResolvedListCategory<StrengthProgramStrategy> | undefined;
    strengthProgramRecommendations: ResolvedListCategory<StrengthProgramRecommendation> | undefined;
    planChangeProposals: ResolvedListCategory<PlanChangeProposal> | undefined;
    settings: AppSettings | undefined;
    meta: Record<string, unknown>;
  };
}

/** The milestones of the device whose goal is still there, for a file with goals and no list of milestones. */
function ofGoals(milestones: GoalMilestone[], goals: readonly TrainingGoal[]): ResolvedListCategory<GoalMilestone> {
  const ids = new Set(goals.map((g) => g.id));
  const final = milestones.filter((m) => ids.has(m.goalId));
  return { final, writes: final, toAdd: 0, toReplace: 0, toSkipDuplicate: 0, toRemove: milestones.length - final.length, conflicts: [] };
}

export function computeDiff(
  current: CurrentData,
  backup: NormalizedBackupData,
  categorySelections: Partial<Record<BackupDataCategory, CategoryAction>>,
  planPolicy: PlanPolicy | undefined,
): DiffResult {
  const diffByCategory: ImportDiffEntry[] = [];
  const requested: Record<BackupDataCategory, CategoryAction> = {
    program_and_templates: categorySelections.program_and_templates ?? 'keep_current',
    // A plan can still carry 'replace' for history. Logs are append-only, so it can only mean merge.
    training_history: categorySelections.training_history === 'replace' ? 'merge' : (categorySelections.training_history ?? 'keep_current'),
    planned_schedule: resolvePlannedScheduleAction(planPolicy),
    objectives_and_milestones: categorySelections.objectives_and_milestones ?? 'keep_current',
    capability_evidence: categorySelections.capability_evidence ?? 'keep_current',
    injuries: categorySelections.injuries ?? 'keep_current',
    app_settings: categorySelections.app_settings ?? 'keep_current',
  };
  const effective = Object.fromEntries(
    ALL_CATEGORIES.map((c) => [c, backup.present[c] ? requested[c] : 'keep_current']),
  ) as Record<BackupDataCategory, CategoryAction>;
  // A damaged part only adds what could be read and the device lacks: it takes nothing away and writes nothing over.
  const goalsDamaged = isDamaged(backup, 'trainingGoals', 'goalMilestones');
  const evidenceDamaged = isDamaged(backup, 'capabilityEvidence');
  const injuriesDamaged = isDamaged(backup, 'injuryNotes');
  for (const [c, damaged] of [['objectives_and_milestones', goalsDamaged], ['capability_evidence', evidenceDamaged], ['injuries', injuriesDamaged]] as const) {
    if (effective[c] === 'replace' && damaged) effective[c] = 'merge';
  }
  const readable = <T extends Keyed>(damaged: boolean, incoming: T[], own: T[]): T[] => (damaged ? onlyNew(incoming, own) : incoming);
  // Two plannings beside each other would double every training, so a planning is taken whole or not at all. It belongs
  // to the program: when one of the two is damaged both stay, or the trainings that stay would lose what they point at.
  const wantsProgram = requested.program_and_templates === 'replace';
  const wantsPlan = requested.planned_schedule === 'replace';
  const planHere = current.plannedSessions.length > 0;
  const strategiesDamaged = isDamaged(backup, 'strengthProgramStrategies');
  const programUnread = wantsProgram && (isDamaged(backup, 'program') || (strategiesDamaged && current.strengthProgramStrategies.length > 0) || (isDamaged(backup, 'templates') && !backup.present.program_and_templates));
  // Also when the file holds no planning at all.
  const planUnread = wantsPlan && planHere && (isDamaged(backup, 'plannedSessions') || !backup.present.planned_schedule);
  const templatesDamaged = isDamaged(backup, 'templates');
  const knownTemplates = new Set([...current.templates, ...backup.templates].map((t) => t.id));
  const pointsNowhere = templatesDamaged && backup.plannedSessions.some((s) => !knownTemplates.has(s.templateId));
  const planStays = wantsPlan && planHere && (planUnread || programUnread || pointsNowhere);
  if (planStays) effective.planned_schedule = 'keep_current';
  const programStays = wantsProgram && (programUnread || planStays);
  if (programStays && effective.program_and_templates === 'replace') effective.program_and_templates = 'merge';
  // On a device without a planning only the trainings that lack their template stay out.
  const plannedRows = pointsNowhere ? backup.plannedSessions.filter((s) => knownTemplates.has(s.templateId)) : backup.plannedSessions;
  const stays = (c: BackupDataCategory): Pick<ImportDiffEntry, 'damaged'> => {
    if (requested[c] === 'keep_current' || requested[c] === 'ignore') return {};
    if (categoryDamaged(backup, c)) return { damaged: 'own' };
    if (c === 'program_and_templates' && planUnread && !backup.present.planned_schedule && !isDamaged(backup, 'plannedSessions') && backup.present[c]) return { damaged: 'alone' };
    if (!backup.damaged || !backup.present[c]) return {};
    const along = (c === 'planned_schedule' && (planStays || pointsNowhere)) || (c === 'program_and_templates' && programStays && categoryDamaged(backup, 'planned_schedule'));
    return along ? { damaged: 'with' } : {};
  };
  const missing = (c: BackupDataCategory) => !backup.present[c] && requested[c] !== 'keep_current' && requested[c] !== 'ignore';

  const entry = (category: BackupDataCategory, parts: ResolvedListCategory<unknown & Keyed>[]): ImportDiffEntry => ({
    category,
    action: effective[category],
    toAdd: parts.reduce((n, p) => n + p.toAdd, 0),
    toReplace: parts.reduce((n, p) => n + p.toReplace, 0),
    toSkipDuplicate: parts.reduce((n, p) => n + p.toSkipDuplicate, 0),
    toRemove: parts.reduce((n, p) => n + p.toRemove, 0),
    missingInBackup: missing(category),
    ...stays(category),
    conflicts: parts.flatMap((p) => p.conflicts),
  });

  const programAction = effective.program_and_templates;
  // A device with nothing of the user (no program, planning, training or goal) holds only the building blocks of
  // ASCEND. A full restore keeps those that an older backup does not know, so that nothing "disappears" that nobody
  // chose.
  const deviceEmpty = isEmptyStart({ programs: current.program ? 1 : 0, plannedSessions: current.plannedSessions.length, sessionLogs: current.sessionLogs.length, trainingGoals: current.trainingGoals.length });
  const keepUnlisted = <T extends Keyed>(r: ResolvedListCategory<T>, currentList: T[]): ResolvedListCategory<T> => {
    if (!deviceEmpty || programAction !== 'replace' || r.toRemove === 0) return r;
    const incomingIds = new Set(r.final.map((x) => x.id));
    return { ...r, final: [...r.final, ...currentList.filter((c) => !incomingIds.has(c.id))], toRemove: 0 };
  };
  const beside = (damaged: boolean): CategoryAction => (damaged && programAction === 'replace' ? 'merge' : programAction);
  const templatesResolved = keepUnlisted(resolveListCategory(beside(templatesDamaged), readable(templatesDamaged || programStays, backup.templates, current.templates), current.templates, true), current.templates);
  // Two blocks beside each other would both steer, so with a program that stays the block of the device stays alone.
  const strategiesResolved = backup.strengthProgramStrategies && !(programStays && current.strengthProgramStrategies.length > 0)
    ? keepUnlisted(resolveListCategory(beside(strategiesDamaged), readable(strategiesDamaged || programStays, backup.strengthProgramStrategies, current.strengthProgramStrategies), current.strengthProgramStrategies, true), current.strengthProgramStrategies)
    : undefined;
  const resolvedProgram = programAction === 'keep_current' || programAction === 'ignore'
    ? current.program
    : programAction === 'replace'
      ? (backup.program ?? current.program)
      // A merge takes the program of the backup only when there is none.
      : (current.program ?? backup.program);
  diffByCategory.push(entry('program_and_templates', [templatesResolved]));

  const historyAction = effective.training_history;
  const sessionLogsResolved = resolveListCategory(historyAction, backup.sessionLogs, current.sessionLogs, false);
  // Append-only audit trails travel with the history and only ever merge.
  const proposalsResolved = backup.planChangeProposals
    ? resolveListCategory(historyAction === 'merge' ? 'merge' : 'keep_current', backup.planChangeProposals, current.planChangeProposals, false)
    : undefined;
  const recommendationsResolved = backup.strengthProgramRecommendations
    ? resolveListCategory(historyAction === 'merge' ? 'merge' : 'keep_current', backup.strengthProgramRecommendations, current.strengthProgramRecommendations, false)
    : undefined;
  diffByCategory.push(entry('training_history', [sessionLogsResolved]));

  const scheduleAction = effective.planned_schedule;
  const plannedSessionsResolved = resolveListCategory(scheduleAction, plannedRows, current.plannedSessions, true);
  diffByCategory.push(entry('planned_schedule', [plannedSessionsResolved]));

  const goalsAction = effective.objectives_and_milestones;
  const trainingGoalsResolved = resolveListCategory(goalsAction, readable(goalsDamaged, backup.trainingGoals, current.trainingGoals), current.trainingGoals, true);
  const goalMilestonesResolved = goalsAction === 'replace' && backup.milestonesAbsent
    ? ofGoals(current.goalMilestones, trainingGoalsResolved.final)
    : resolveListCategory(goalsAction, goalsDamaged ? onlyNew(backup.goalMilestones, current.goalMilestones).filter((m) => trainingGoalsResolved.final.some((g) => g.id === m.goalId)) : backup.goalMilestones, current.goalMilestones, true);
  // Milestone progress records what was cleared: append-only like the logs, so even a 'replace' of the goals merges it.
  const goalMilestoneProgressResolved = resolveListCategory(goalsAction === 'replace' ? 'merge' : goalsAction, oneLinePerMilestone(backup.goalMilestoneProgress, current.goalMilestoneProgress), current.goalMilestoneProgress, false);
  diffByCategory.push(entry('objectives_and_milestones', [trainingGoalsResolved, goalMilestonesResolved, goalMilestoneProgressResolved]));

  // Manual evidence is the user's own answer, not observed history, so a newer answer may overwrite it on merge.
  const capabilityEvidenceResolved = resolveListCategory(effective.capability_evidence, readable(evidenceDamaged, backup.capabilityEvidence, current.capabilityEvidence), current.capabilityEvidence, true);
  diffByCategory.push(entry('capability_evidence', [capabilityEvidenceResolved]));

  const injuryNotesResolved = resolveListCategory(effective.injuries, readable(injuriesDamaged, backup.injuryNotes, current.injuryNotes), current.injuryNotes, true);
  diffByCategory.push(entry('injuries', [injuryNotesResolved]));

  const settingsAction = effective.app_settings;
  const settingsChanges: { key: string; current: unknown; incoming: unknown }[] = [];
  let resolvedSettings: AppSettings | undefined;
  const meta: Record<string, unknown> = {};
  // In every import, whatever is chosen: it only adds, and an older backup never costs a place of your own.
  if (backup.ownSpots) meta[OWN_SPOTS_KEY] = mergeOwnSpotRows(current.ownSpots ?? [], backup.ownSpots);
  // Travels with the goals. The cleared steps only ever merge; with 'replace' a goal of the file wins over the one on
  // the device with the same id.
  if (backup.skillGoals && (goalsAction === 'merge' || goalsAction === 'replace')) {
    meta[SKILL_GOALS_KEY] = mergeSkillStores(current.skillGoals ?? { goals: [], progress: [] }, backup.skillGoals, goalsAction === 'replace' && !isDamaged(backup, 'skillGoals'));
  }
  // Travels with the training history and only ever merges, also with 'replace': what the device has stays.
  if (backup.strengthMilestones && (historyAction === 'merge' || historyAction === 'replace')) {
    meta[STRENGTH_MILESTONES_KEY] = mergeStrengthMilestoneStores(current.strengthMilestones ?? { rows: [] }, backup.strengthMilestones);
  }
  if (settingsAction === 'replace') {
    resolvedSettings = settingsAfterFullRestore(current.settings, settingsBesideDamage(backup, current.settings));
    const incoming = resolvedSettings;
    // A field the backup does not know counts too: it goes back to the advice.
    for (const key of new Set([...Object.keys(current.settings), ...Object.keys(incoming)]) as Set<keyof AppSettings>) {
      // Not a choice of the user: the import decides these at the moment of writing (backupApply.ts), so they do not
      // count here.
      if (key === 'lastExportedAt' || key === 'lastBackupLogs') continue;
      if (!sameContent(current.settings[key], incoming[key])) {
        settingsChanges.push({ key, current: current.settings[key], incoming: incoming[key] });
      }
    }
    if (backup.goalEngineConfig) meta.goalEngineConfig = backup.goalEngineConfig;
    if (backup.adviceResponses) meta.adviceResponses = backup.adviceResponses;
    if (backup.missedTraining) meta[MISSED_MEMORY_KEY] = backup.missedTraining;
    if (backup.replacedRowsArchive) meta[REPLACED_ROWS_ARCHIVE_KEY] = backup.replacedRowsArchive;
    if (backup.routePlan) meta[ROUTE_PLAN_KEY] = backup.routePlan;
    if (backup.soloPlan) meta[SOLO_PLAN_KEY] = backup.soloPlan;
    // With the fields the import replaces the list; without them the device keeps its own, because a missing field is
    // never "no places". A route stays only with its place. When the places of the device could not be read, a file
    // with only routes changes nothing, because there is no list to hold them against.
    const fromFile = placesBesideDamage(backup, current);
    const places = fromFile.places ?? current.places;
    if ((fromFile.places || fromFile.savedRoutes) && places) {
      const before = fromFile.savedRoutes ?? current.savedRoutes ?? [];
      const routes = routesOfPlaces(before, places);
      if (fromFile.places) meta[PLACES_KEY] = places;
      if (fromFile.savedRoutes || routes.length !== before.length) meta[SAVED_ROUTES_KEY] = routes;
    }
  }
  diffByCategory.push({
    category: 'app_settings',
    action: settingsAction,
    toAdd: 0,
    toReplace: settingsChanges.length,
    toSkipDuplicate: 0,
    toRemove: 0,
    missingInBackup: missing('app_settings'),
    ...stays('app_settings'),
    conflicts: [],
  });

  return {
    diffByCategory,
    settingsChanges,
    effective,
    resolved: {
      program: resolvedProgram,
      templates: templatesResolved,
      plannedSessions: plannedSessionsResolved,
      sessionLogs: sessionLogsResolved,
      trainingGoals: trainingGoalsResolved,
      goalMilestones: goalMilestonesResolved,
      goalMilestoneProgress: goalMilestoneProgressResolved,
      capabilityEvidence: capabilityEvidenceResolved,
      injuryNotes: injuryNotesResolved,
      strengthProgramStrategies: strategiesResolved,
      strengthProgramRecommendations: recommendationsResolved,
      planChangeProposals: proposalsResolved,
      settings: resolvedSettings,
      meta,
    },
  };
}

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

// The choice per sport is merged, and the one on this device wins. When a sport here is not on "Vaste dag", the next
// planning round removes the open rows that still stand on their own day; what was moved, skipped or logged stays. The
// note tells this in the preview, so that it never happens silently.
function fixedSportImportNote(backup: Pick<NormalizedBackupData, 'plannedSessions' | 'settings'>, current: Partial<AppSettings>): string | undefined {
  const sports = [...new Set(backup.plannedSessions.filter((s) => s.fixed).map((s) => s.fixed!.sport))];
  if (sports.length === 0) return undefined;
  const merged = { ...(backup.settings?.sportHandling ?? {}), ...(current.sportHandling ?? {}) };
  const notFixed = sports.filter((s) => merged[s]?.role !== 'fixed');
  const names = (list: string[]) => list.map((s) => anySportDefinition(s as AnySportId).label.toLowerCase()).join(' en ');
  if (notFixed.length === 0) return `Deze back-up heeft vaste afspraken voor ${names(sports)}. Ze komen terug zoals ze waren.`;
  return `Deze back-up heeft vaste afspraken voor ${names(notFixed)}, maar op deze telefoon staat die sport niet op Vaste dag. Die keuze blijft; de volgende planningsronde haalt de open afspraken weg en zegt dat. Wat je verplaatste, oversloeg of logde blijft staan.`;
}

/**
 * Skill goals travel with the goals and are added, also with 'replace'; what is on this device stays
 * (engine/goals/skillGoal.ts#mergeSkillStores).
 */
export function skillGoalImportNote(skillGoals: SkillGoalStore | undefined, goalsAction: CategoryAction): string | undefined {
  if (!skillGoals || (goalsAction !== 'merge' && goalsAction !== 'replace')) return undefined;
  const n = skillGoals.goals.filter((g) => !g.removedAt).length;
  if (n === 0) return undefined;
  // With a general calisthenics goal among them "vaardigheid" is not true.
  if (skillGoals.goals.some((g) => !g.removedAt && g.general)) {
    return `Deze back-up heeft ${n === 1 ? 'één calisthenicsdoel' : `${n} calisthenicsdoelen`}. ${n === 1 ? 'Het komt' : 'Ze komen'} erbij; wat op dit toestel staat blijft. Ascend toont één algemeen doel tegelijk.`;
  }
  return `Deze back-up heeft ${n === 1 ? 'één vaardigheid' : `${n} vaardigheden`}. Ze ${n === 1 ? 'komt' : 'komen'} erbij; vaardigheden en gehaalde stappen op dit toestel blijven staan.`;
}

/** Holds only when the settings are replaced, where the places belong. An empty list in the file clears them. */
export function placesImportNote(
  backup: Pick<NormalizedBackupData, 'places' | 'savedRoutes'>,
  settingsAction: CategoryAction | undefined,
): string | undefined {
  if (settingsAction !== 'replace') return undefined;
  if (backup.places) {
    const n = backup.places.length;
    const r = backup.places.length === 0 ? 0 : routesOfPlaces(backup.savedRoutes ?? [], backup.places).length;
    if (n === 0) return 'Deze back-up heeft geen plekken. Je plekken en hun routes gaan weg.';
    const what = `${n === 1 ? 'één plek' : `${n} plekken`}${backup.savedRoutes ? `, ${r === 1 ? 'één route' : `${r} routes`}` : ''}`;
    const kept = backup.savedRoutes ? '' : ' Routes bij een plek die blijft, blijven staan.';
    return `Je plekken worden vervangen door die uit de back-up (${what}).${kept}`;
  }
  if (backup.savedRoutes) return 'De routes bij je plekken worden vervangen door die uit de back-up. Je plekken blijven staan; een route zonder plek vervalt.';
  return 'Je plekken blijven zoals ze zijn.';
}

/** What the import does with your own training places. Undefined when the file holds none: then nothing changes. */
function ownSpotsImportNote(incoming: readonly OwnSpotRow[] | undefined, current: readonly OwnSpotRow[] = []): string | undefined {
  if (!incoming) return undefined;
  const after = mergeOwnSpotRows(current, incoming);
  const added = spotsOfRows(after).length - spotsOfRows(current).length;
  return placesText.own.fromBackup(added, stableJson(after) !== stableJson(current));
}

export async function buildImportPreview(
  backup: NormalizedBackupData,
  categorySelections: Partial<Record<BackupDataCategory, CategoryAction>>,
  planPolicy: PlanPolicy | undefined,
): Promise<ImportPreview> {
  const current = await loadCurrentData();
  const { diffByCategory, settingsChanges, effective } = computeDiff(current, backup, categorySelections, planPolicy);

  const recordCounts: Partial<Record<BackupDataCategory, number>> = {
    program_and_templates: backup.templates.length,
    training_history: backup.sessionLogs.length,
    planned_schedule: backup.plannedSessions.length,
    objectives_and_milestones: backup.trainingGoals.length + backup.goalMilestones.length + backup.goalMilestoneProgress.length,
    capability_evidence: backup.capabilityEvidence.length,
    injuries: backup.injuryNotes.length,
    app_settings: Object.keys(backup.settings).length,
  };

  const ageMs = Date.now() - new Date(backup.createdAt).getTime();
  const restoreDateWarning =
    Number.isFinite(ageMs) && ageMs > THIRTY_DAYS_MS
      ? 'Deze back-up is meer dan 30 dagen oud. Je planning en instellingen gaan terug naar die stand.'
      : undefined;
  const logsSinceBackup = logsNotInBackup(current.sessionLogs, backup.sessionLogs);
  // Nothing of the planning in the file comes back when the one on the device stays because of damage.
  const planLeft = planPolicy === 'restore_backup_plan' && effective.planned_schedule === 'keep_current';
  const fixedSportNote = planLeft ? undefined : fixedSportImportNote(backup, current.settings);
  const skillGoalNote = skillGoalImportNote(backup.skillGoals, effective.objectives_and_milestones);
  const ownSpotsNote = ownSpotsImportNote(backup.ownSpots, current.ownSpots);
  const fromFile = placesBesideDamage(backup, current);
  // "Your places stay as they are" right above a line about added training places reads as a contradiction.
  const placesNote = ownSpotsNote && !fromFile.places && !fromFile.savedRoutes ? undefined : placesImportNote(fromFile, effective.app_settings);

  return {
    backupMeta: {
      createdAt: backup.createdAt,
      backupSchemaVersion: backup.sourceBackupSchemaVersion,
      recordCounts,
      hasTrainingPlan: backup.program !== null,
      isFromOlderVersion: backup.sourceBackupSchemaVersion < CURRENT_BACKUP_SCHEMA_VERSION,
      restoreDateWarning,
      logsSinceBackup,
      skippedInvalid: backup.skippedInvalid,
      ...(backup.skippedStreams ? { skippedStreams: backup.skippedStreams } : {}),
      ...(fixedSportNote ? { fixedSportNote } : {}),
      ...(skillGoalNote ? { skillGoalNote } : {}),
      ...(placesNote ? { placesNote } : {}),
      ...(ownSpotsNote ? { ownSpotsNote } : {}),
    },
    diffByCategory,
    settingsChanges,
  };
}

/**
 * By id, not by time: a log can have a `completedAt` from before the backup (a Forge session of an earlier day, the
 * watch, MacroFactor) and still be saved after it.
 */
export function logsNotInBackup(current: readonly { id: string }[], inBackup: readonly { id: string }[]): number {
  const ids = new Set(inBackup.map((l) => l.id));
  return current.filter((l) => !ids.has(l.id)).length;
}

// A milestone has one line (storage/goals/milestoneClearing.ts). A line in the file is left out when the device has one
// for that milestone under another id, and of two lines in the file the first counts. The preview then counts what is
// written; the store checks again inside the write (databaseBackupWrites.ts).
function oneLinePerMilestone(incoming: GoalMilestoneProgress[], current: GoalMilestoneProgress[]): GoalMilestoneProgress[] {
  const onDevice = new Map(current.map((p) => [`${p.goalId}|${p.milestoneId}`, p.id]));
  const seen = new Set<string>();
  return incoming.filter((p) => {
    const key = `${p.goalId}|${p.milestoneId}`;
    const mine = onDevice.get(key);
    if ((mine !== undefined && mine !== p.id) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
