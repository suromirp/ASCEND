// What to propose for activities from outside. It proposes only: an import makes a new log, and a log
// with the same externalId means do nothing. An activity that belongs to a training typed in by hand is
// no proposal; matching those is a separate step (engine/integrations/watchAlign.ts).

import type { PlannedSession, SessionLog, SessionTemplate } from '../../../models/training';
import { isOnDay } from '../../history/dayCorrection';
import { logSport, templateSport } from '../../history/sports';
import { countedSportOfTemplate } from '../../history/sportTemplate';
import { sportOfLog } from '../../history/sportOfLog';
import { hasRole, isTestOrRace } from '../../planning/templateRoles';
import type { Program } from '../../../models/program';
import {
  fitIssueText,
  hardEffort,
  isEasyRun,
  isShortFor,
  isWalkLike,
  paceSecKm,
  wholeMinutes,
  type FitContext,
  type FitIssue,
  type MeasuredRun,
} from '../activityFit';
import { type ExternalActivity, activityDate, isImportable } from './externalActivity';
import { type PlannedMatch, plannedMinutes, templatesForKind, customIdOfType, proposeMatch, durationIsClose } from './plannedMatch';
import { KIND_SPORT, pairWithManualLogs, clean } from './activityDraft';

export interface ImportFit extends FitContext {
  program?: Program | null;
}

export function measuredOf(activity: ExternalActivity): MeasuredRun {
  return {
    minutes: activity.durationSec / 60,
    km: activity.distanceM !== undefined && activity.distanceM > 0 ? activity.distanceM / 1000 : undefined,
    avgHr: activity.avgHeartRate,
    treadmill: activity.treadmill,
    gainM: activity.elevationGainM,
    day: activityDate(activity),
  };
}

// A run at walking pace becomes a walk; only the kind changes, never what the watch measured. `runMatch` prevents it
// for a training that is not an easy run (hills with walking back) and for walking and jogging (role `start_only`),
// which is at walking pace on purpose. As a walk it would not count for the brake after the start
// (engine/planning/substitutions.ts#recentSessionMaxima).
function effectiveActivity(activity: ExternalActivity, fit: ImportFit | undefined, runMatch?: PlannedMatch): ExternalActivity {
  if (!fit || fit.kindCheck === false || activity.kind !== 'run' || activity.countedSport || activity.otherType) return activity;
  if (runMatch && (hasRole(runMatch.template, 'start_only') || !isEasyRun(runMatch.template, runMatch.session.scheduledDate, fit.program))) return activity;
  return isWalkLike(measuredOf(activity), fit.easyPace) ? { ...activity, kind: 'hike' } : activity;
}

// The template for a hard run that is not planned: first one with blocks (role `blocks`), then moderate before high,
// then the id. Never a hill or descent training, because a flat run is no hill interval. Never the position in the
// list: templates from storage come in key order.
const HARD_INTENSITY_RANK: Record<string, number> = { moderate: 0, high: 1 };
export function hardRunTemplate(templates: SessionTemplate[]): SessionTemplate | undefined {
  const rank = (t: SessionTemplate) => [hasRole(t, 'blocks') ? 0 : 1, HARD_INTENSITY_RANK[t.baseStressProfile?.intensity ?? ''] ?? 9] as const;
  return templates
    .filter((t) => templateSport(t) === 'running' && (rank(t)[1] < 9) && !hasRole(t, 'hills') && !hasRole(t, 'descent') && !isTestOrRace(t) && !t.customSport && !countedSportOfTemplate(t))
    .sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1] || a.id.localeCompare(b.id))[0];
}

export function hardOnEasyMatch(activity: ExternalActivity, match: PlannedMatch, fit: ImportFit | undefined) {
  if (!fit || activity.kind !== 'run') return undefined;
  if (!isEasyRun(match.template, match.session.scheduledDate, fit.program)) return undefined;
  return hardEffort(measuredOf(activity), fit);
}

function fitIssueOf(activity: ExternalActivity, original: ExternalActivity, match: PlannedMatch | undefined, template: SessionTemplate | undefined, fit: ImportFit | undefined, hardLoose: ReturnType<typeof hardEffort>): FitIssue | undefined {
  if (activity !== original && template) return { kind: 'walk', pace: paceSecKm(measuredOf(original)) ?? 0, as: template.name };
  if (hardLoose && template) return { kind: 'hard-loose', judgment: hardLoose, as: template.name };
  if (!match) return undefined;
  const minutes = wholeMinutes(activity.durationSec);
  const planned = plannedMinutes(match);
  if (isShortFor(minutes, planned)) return { kind: 'short', minutes, planned, name: match.template.name };
  // A flat run at walking pace that stayed a run gets a line and the choice stays yours. For walking and jogging that
  // pace is the purpose, so it gets none.
  if (activity.kind === 'run' && isWalkLike(measuredOf(activity), fit?.easyPace) && !hasRole(match.template, 'start_only')) return { kind: 'walk-match', pace: paceSecKm(measuredOf(activity)) ?? 0 };
  const hard = hardOnEasyMatch(activity, match, fit);
  if (hard) return { kind: 'hard', judgment: hard, name: match.template.name };
  return undefined;
}

export function fallbackTemplate(activity: ExternalActivity, templates: SessionTemplate[]): SessionTemplate | undefined {
  const pool = templatesForKind(activity.kind, templates, activity.countedSport, activity.otherType);
  const byId = (id: string) => pool.find((t) => t.id === id);
  // The derived template exists only while the sport counts.
  if (activity.countedSport || activity.otherType) return pool[0];
  switch (activity.kind) {
    case 'run':
      return byId('tpl_easy_run') ?? pool[0];
    case 'ride':
      return byId('tpl_bike') ?? pool[0];
    case 'strength':
      return pool[0];
    case 'hike':
      // "Herstel" only when the list has no "Wandeling".
      return ((activity.elevationGainM ?? 0) >= 300 ? byId('tpl_mountain_hike') : byId('tpl_walk') ?? byId('tpl_herstel')) ?? pool.find((t) => t.type === 'hiking') ?? pool[0];
    default:
      return undefined;
  }
}

export interface ImportProposal {
  activity: ExternalActivity;
  match?: PlannedMatch;
  template?: SessionTemplate;
  /** A log made by hand on the same day that is already paired with another activity. Only a hint on the card. */
  similarLog?: SessionLog;
  /**
   * The activity as the watch gave it, when `activity` holds it with another kind (a run at walking pace as a walk).
   */
  original?: ExternalActivity;
  fitNote?: string;
}

/**
 * Only for the hint on a card: proposeImport itself never offers an activity that is paired with a log made by hand.
 */
export function findSimilarLog(activity: ExternalActivity, logs: SessionLog[]): SessionLog | undefined {
  const day = activityDate(activity);
  const minutes = activity.durationSec / 60;
  return logs.find((l) => {
    if (l.externalId || !isOnDay(l, day)) return false;
    const own = sportOfLog(l);
    if (activity.otherType || own.customSport) {
      if (!activity.otherType || own.customSport !== customIdOfType(activity.otherType)) return false;
    } else if (activity.countedSport || own.countedSport) {
      if (own.countedSport !== activity.countedSport) return false;
    } else if (activity.kind === 'strength') {
      if (l.type !== 'strength') return false;
    } else if (logSport(l) !== KIND_SPORT[activity.kind]) return false;
    return Math.abs(l.durationMinutes - minutes) <= Math.max(10, minutes * 0.25);
  });
}

/**
 * Undefined when the kind has no place here or the activity already has a log. `matchedIds` holds the activities paired
 * with a log made by hand; it is worked out over all activities, so that two runs on one day pair up together. Without
 * it only this activity is looked at.
 */
export function proposeImport(
  original: ExternalActivity,
  planned: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  matchedIds?: Set<string>,
  places?: Readonly<Record<string, string>>,
  fit?: ImportFit & { exclude?: ReadonlySet<string> },
): ImportProposal | undefined {
  if (!isImportable(original)) return undefined;
  if (logs.some((l) => l.externalId === original.externalId)) return undefined;
  const matched = matchedIds ?? new Set(pairWithManualLogs([original], logs).map((p) => p.activity.externalId));
  if (matched.has(original.externalId)) return undefined;
  const matchOf = (a: ExternalActivity) => {
    const found = proposeMatch(a, planned, templates, logs, places, fit?.exclude);
    // A hard run is not the calm long run of the next day.
    if (!found || found.session.scheduledDate === activityDate(a) || !hardOnEasyMatch(a, found, fit)) return found;
    return proposeMatch(a, planned, templates, logs, places, new Set([...(fit?.exclude ?? []), found.session.id]));
  };
  const runMatch = original.kind === 'run' ? matchOf(original) : undefined;
  const activity = effectiveActivity(original, fit, runMatch);
  const match = activity === original && original.kind === 'run' ? runMatch : matchOf(activity);
  const hardLoose = !match && fit && fit.kindCheck !== false && activity.kind === 'run' ? hardEffort(measuredOf(activity), fit) : undefined;
  const hardTemplate = hardLoose ? hardRunTemplate(templates) : undefined;
  const template = match?.template ?? hardTemplate ?? fallbackTemplate(activity, templates);
  // A sport that does not count has no template to save it under, so there is no proposal.
  if ((activity.countedSport || activity.otherType) && !template) return undefined;
  const issue = fitIssueOf(activity, original, match, template, fit, hardTemplate ? hardLoose : undefined);
  return clean({
    activity,
    match,
    template,
    similarLog: findSimilarLog(activity, logs),
    original: activity !== original ? original : undefined,
    fitNote: issue ? fitIssueText(issue) : undefined,
  });
}

// A close duration first, then the day of the training itself (a run a day early never takes it), then the smallest difference, then the first of the day.
function claimRank(p: ImportProposal): [number, number, number, string] {
  const minutes = p.activity.durationSec / 60;
  const planned = p.match ? plannedMinutes(p.match) : 0;
  return [durationIsClose(minutes, planned) ? 0 : 1, p.match?.session.scheduledDate === activityDate(p.activity) ? 0 : 1, Math.abs(minutes - planned), p.activity.start];
}
function compareRank(a: ImportProposal, b: ImportProposal): number {
  const [ca, da, ga, sa] = claimRank(a);
  const [cb, db, gb, sb] = claimRank(b);
  return ca - cb || da - db || ga - gb || sa.localeCompare(sb);
}

/**
 * Newest day first, and within a day first what belongs to a planned training. When two activities point at the same
 * training the best fitting one keeps it (claimRank); the other looks further or stays loose, with a line that says
 * why.
 */
export function pendingProposals(
  activities: ExternalActivity[],
  dismissedIds: string[],
  planned: PlannedSession[],
  templates: SessionTemplate[],
  logs: SessionLog[],
  places?: Readonly<Record<string, string>>,
  fit?: ImportFit,
): ImportProposal[] {
  const dismissed = new Set(dismissedIds);
  const matchedIds = new Set(pairWithManualLogs(activities, logs).map((p) => p.activity.externalId));
  const open = activities.filter((a) => !dismissed.has(a.externalId));
  const exclude = new Map<string, Set<string>>();
  // Without `fit` nothing is tested; only a training that another activity holds is left out.
  const propose = (a: ExternalActivity) => proposeImport(a, planned, templates, logs, matchedIds, places, fit ? { ...fit, exclude: exclude.get(a.externalId) } : { kindCheck: false, exclude: exclude.get(a.externalId) });
  let proposals = open.map(propose).filter((p): p is ImportProposal => !!p);
  const lostTo = new Map<string, string>();
  // Every round one activity keeps each training. A double that is left after the last round simply stands there twice.
  for (let round = 0; round < 4; round++) {
    const bySession = new Map<string, ImportProposal[]>();
    for (const p of proposals) if (p.match) bySession.set(p.match.session.id, [...(bySession.get(p.match.session.id) ?? []), p]);
    const losers = [...bySession.values()].filter((g) => g.length > 1).flatMap((g) => {
      const [winner, ...rest] = [...g].sort(compareRank);
      // The note speaks of the same day, so a run of another day gets none.
      return rest.map((p) => ({ p, session: winner.match!.session.id, name: activityDate(p.activity) === activityDate(winner.activity) ? winner.match!.template.name : undefined }));
    });
    if (losers.length === 0) break;
    for (const { p, session, name } of losers) {
      const id = p.activity.externalId;
      exclude.set(id, new Set([...(exclude.get(id) ?? []), session]));
      if (name) lostTo.set(id, name);
    }
    const again = new Set(losers.map((l) => l.p.activity.externalId));
    proposals = proposals.map((p) => (again.has(p.activity.externalId) ? propose(p.original ?? p.activity) : p)).filter((p): p is ImportProposal => !!p);
  }
  proposals = proposals.map((p) => {
    const name = lostTo.get(p.activity.externalId);
    return name && !p.match && !p.fitNote ? { ...p, fitNote: fitIssueText({ kind: 'other-fits', name }) } : p;
  });
  return proposals.sort((a, b) => {
    const da = activityDate(a.activity);
    const db = activityDate(b.activity);
    if (da !== db) return db.localeCompare(da);
    if (!!a.match !== !!b.match) return a.match ? -1 : 1;
    return b.activity.start.localeCompare(a.activity.start);
  });
}
