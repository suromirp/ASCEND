// Notices when the watch goes silent while the link with intervals.icu works. That gives no error: the fetch succeeds,
// only nothing new comes along. It speaks only when it is clear: the last fetch is recent, and the newest morning or
// activity is some days old. For activities you must have trained as well, with a log typed in after the last activity.
// It changes nothing in the plan. The warning on Vandaag looks at intervals.icu only; the Briefing also counts Health
// Connect (sourceForSport).

import type { HealthConnectErrorKind, HealthKind } from '../../models/healthConnect';
import type { SessionLog } from '../../models/training';
import { addDays, formatDateNL, localDateOf } from '../../utils/dates';
import { fromIntervals } from '../history/logSource';
import { logSport, type Sport } from '../history/sports';
import type { ExternalActivity } from './activityImport/externalActivity';
import { sourcePrefix } from './sourcePrecedence';

const SILENT_DAYS = 3;

type SourceSilenceKind = 'mornings' | 'activities' | 'both';

export interface SourceSilence {
  kind: SourceSilenceKind;
  /** The first day without (ISO): the day after the last morning or activity. */
  since: string;
  text: string;
}

export interface SourceWatchInput {
  today: string;
  /** There is a link, and "Melden als je horloge stilvalt" is on. */
  linked: boolean;
  /** The last successful fetch (ISO timestamp). */
  fetchedAt?: string;
  activitiesOn: boolean;
  morningsOn: boolean;
  /** The days (ISO) of what came in from the sources that count here. */
  activityDays: readonly string[];
  morningDays: readonly string[];
  /** To see whether you trained while the watch sent nothing. */
  logs: readonly Pick<SessionLog, 'completedDate' | 'type' | 'externalId' | 'source' | 'sport' | 'cardioData' | 'outdoorData'>[];
}

const newest = (days: readonly string[]): string | undefined => days.reduce<string | undefined>((a, d) => (a === undefined || d > a ? d : a), undefined);

const isFresh = (fetchedAt: string | undefined, today: string): boolean => {
  const day = fetchedAt ? localDateOf(fetchedAt) : undefined;
  return !!day && day >= addDays(today, -1);
};

// A training typed in by hand that a watch could have measured.
const typedIn = (l: Pick<SessionLog, 'type' | 'externalId' | 'source'>): boolean =>
  l.type !== 'strength' && !fromIntervals(l as SessionLog) && (l.source === undefined || l.source === 'manual');

export function sourceSilence(input: SourceWatchInput): SourceSilence | undefined {
  const { today } = input;
  if (!input.linked || !isFresh(input.fetchedAt, today)) return undefined;
  const limit = addDays(today, -SILENT_DAYS);

  const lastMorning = input.morningsOn ? newest(input.morningDays.filter((d) => d <= today)) : undefined;
  const morningsSilent = lastMorning !== undefined && lastMorning <= limit;

  let activitiesSilent = false;
  const lastActivity = input.activitiesOn ? newest(input.activityDays.filter((d) => d <= today)) : undefined;
  if (lastActivity !== undefined && lastActivity <= limit) {
    const trained = input.logs.filter((l) => typedIn(l) && l.completedDate.slice(0, 10) > lastActivity && l.completedDate.slice(0, 10) <= today).length;
    const watchStillSent = lastMorning !== undefined && lastMorning > lastActivity;
    activitiesSilent = watchStillSent ? trained >= 1 : trained >= 2;
  }

  if (morningsSilent && activitiesSilent) {
    const since = addDays(lastMorning! < lastActivity! ? lastMorning! : lastActivity!, 1);
    return { kind: 'both', since, text: `Sinds ${formatDateNL(since)} komt er niets meer van je horloge binnen, terwijl de koppeling met intervals.icu werkt.` };
  }
  if (morningsSilent) {
    const since = addDays(lastMorning!, 1);
    return { kind: 'mornings', since, text: `Sinds ${formatDateNL(since)} komen er geen ochtendgetallen van je horloge meer binnen, terwijl de koppeling met intervals.icu werkt.` };
  }
  if (activitiesSilent) {
    const since = addDays(lastActivity!, 1);
    return { kind: 'activities', since, text: `Sinds ${formatDateNL(since)} komt er geen training van je horloge meer binnen, terwijl je wel trainde.` };
  }
  return undefined;
}

/** "Begrepen" holds for this silence. When something comes in and it falls silent again later, that is a new one. */
export const silenceKey = (s: SourceSilence): string => `${s.kind}:${s.since}`;

export interface HealthRoundInput {
  enabled: boolean;
  granted: readonly HealthKind[];
  fetchedAt?: string;
  lastError?: { kind: HealthConnectErrorKind };
  activities: readonly Pick<ExternalActivity, 'start' | 'kind'>[];
}

/** The days (ISO) on which Health Connect brought a run or a hike, with the last good round. */
export interface HealthLink {
  fetchedAt: string;
  runDays: string[];
  hikeDays: string[];
}

export interface WatchLink {
  /** intervals.icu. */
  linked: boolean;
  autoTick: boolean;
  activities: boolean;
  /** Absent when Health Connect cannot tick anything off. */
  health?: HealthLink;
}

// With these nothing more comes in until the user does something. A round that only failed or took too long is retried.
const HEALTH_BLOCKED: readonly HealthConnectErrorKind[] = ['web', 'denied', 'not-installed', 'needs-update'];

/** Undefined when Health Connect cannot tick anything off now: off, not allowed, or no good round since yesterday. */
export function healthLink(health: HealthRoundInput, logs: readonly SessionLog[], today: string): HealthLink | undefined {
  if (!health.enabled || !health.granted.includes('workouts') || !health.fetchedAt || !isFresh(health.fetchedAt, today)) return undefined;
  if (health.lastError && HEALTH_BLOCKED.includes(health.lastError.kind)) return undefined;
  const ownLogs = logs.filter((l) => l.externalId && sourcePrefix(l.externalId) === 'health-connect');
  const daysOf = (kind: 'run' | 'hike', sport: Sport) => [
    ...health.activities.filter((a) => a.kind === kind).map((a) => a.start.slice(0, 10)),
    ...ownLogs.filter((l) => logSport(l) === sport).map((l) => l.completedDate.slice(0, 10)),
  ];
  return { fetchedAt: health.fetchedAt, runDays: daysOf('run', 'running'), hikeDays: daysOf('hike', 'hiking') };
}

/**
 * The days that make Health Connect count for a training of this sport; none means it does not. Many phones record
 * walks in Health Connect without a watch behind it, so it counts for a run only once a run came in, and for a hike
 * only once a walk or hike did.
 */
export function healthDays(health: HealthLink | undefined, sport: Sport | undefined): readonly string[] {
  if (sport === 'running') return health?.runDays ?? [];
  return sport === 'hiking' ? (health?.hikeDays ?? []) : [];
}

/** What to watch for a training of this sport: intervals.icu, with Health Connect added when it counts. */
export function sourceForSport(source: SourceWatchInput, health: HealthLink | undefined, sport: Sport | undefined): SourceWatchInput {
  const days = healthDays(health, sport);
  if (!health || days.length === 0) return source;
  return {
    ...source,
    linked: true,
    fetchedAt: health.fetchedAt,
    activityDays: [...source.activityDays, ...days],
    // Health Connect gives the days of this sport only, so a padel match typed in says nothing about it.
    logs: source.logs.filter((l) => logSport(l) === sport),
    // The sentence about the mornings says that intervals.icu works.
    morningDays: source.linked && isFresh(source.fetchedAt, source.today) ? source.morningDays : [],
  };
}
