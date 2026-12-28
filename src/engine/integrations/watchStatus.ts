// "Sent" means written to the agenda of intervals.icu, which passes it on to Garmin Connect and the watch: ASCEND
// cannot see the watch itself. The status compares what the training is now (its fingerprint) with what was last
// written. 'stale' changed after it was sent, 'pending' is near and not sent yet, 'later' is still too far away,
// 'failed' waits after a failed attempt, and 'none' never goes to a watch, or is done or past.

import type { HeartRateSettings } from '../body/heartRateZones';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import { addDays, formatDateNL, toISODate, weekdayLongNL } from '../../utils/dates';
import type { RacePaces } from '../running/racePaces';
import type { WatchHrPlan } from './watchHeartRate';
import { buildWatchWorkout, watchSportOf, WATCH_DAYS, type TrackedWorkout, type WatchNamePrefix, type WatchSport } from './watchWorkout';
import { formatClock } from '../../utils/clock';
import type { Beats } from './watchBeats';
import { watchText } from '../../text/watch';

export type WatchStatusKind = 'none' | 'unlinked' | 'sent' | 'stale' | 'pending' | 'later' | 'failed';

export interface WatchStatus {
  kind: WatchStatusKind;
  /** For 'sent': when ASCEND wrote it (ISO timestamp), when known. */
  sentAt?: string;
  /** For 'later': the day it starts going to the watch (ISO date). */
  goesOn?: string;
  /** For 'failed': the short reason. */
  reason?: string;
  /**
   * The kind of workout this training wants on the watch now, and the kind last written for it. Both are set only when
   * one of them is not the workout of the training itself. They differ between a change of the way of training and the
   * next round.
   */
  wants?: WatchSport;
  wrote?: WatchSport;
  /** For 'sent': intervals.icu made other beats of it than ASCEND meant. */
  offBeats?: { want: Beats; got: Beats };
}

export interface WatchStatusContext {
  /** There is a link with intervals.icu and the switch is on. */
  linked: boolean;
  items: Record<string, TrackedWorkout>;
  /** The last successful round, and what the last failed attempt said. */
  syncedAt?: string;
  lastError?: string;
  today: string;
  program?: Program | null;
  paces?: RacePaces;
  /** From here on every choice must be the one the send uses, or the fingerprint differs. */
  namePrefix?: WatchNamePrefix;
  hr?: WatchHrPlan;
  places?: Record<string, string>;
  placeWorkout?: boolean;
  walkHr?: HeartRateSettings;
  shortTest?: { ids: ReadonlySet<string>; paceSecKm: number };
  /** The ids of planned sessions that have a log. */
  logged: Set<string>;
}

export function watchStatusFor(session: PlannedSession, template: SessionTemplate, ctx: WatchStatusContext): WatchStatus {
  if (session.status === 'skipped' || ctx.logged.has(session.id) || session.scheduledDate < ctx.today) return { kind: 'none' };
  const workout = buildWatchWorkout(session, template, ctx.program, ctx.paces, { namePrefix: ctx.namePrefix, hr: ctx.hr, places: ctx.places, placeWorkout: ctx.placeWorkout, walkHr: ctx.walkHr, ...(ctx.shortTest ? { shortTest: ctx.shortTest } : {}) });
  if (!workout) return { kind: 'none' };
  if (!ctx.linked) return { kind: 'unlinked' };

  const tracked = ctx.items[session.id];
  // Named only when it is not the workout of the training itself.
  const own = watchSportOf(template);
  const wrote = tracked ? (tracked.type ?? own) : undefined;
  const kinds = workout.type !== own || (wrote && wrote !== own) ? { wants: workout.type, ...(wrote ? { wrote } : {}) } : {};
  if (tracked && tracked.fingerprint === workout.fingerprint && tracked.date === workout.date) {
    const offBeats = tracked.check?.status === 'off' ? { offBeats: { want: tracked.check.want, got: tracked.check.got } } : {};
    return { kind: 'sent', sentAt: tracked.sentAt ?? ctx.syncedAt, ...kinds, ...offBeats };
  }
  if (workout.date > addDays(ctx.today, WATCH_DAYS - 1)) {
    return { kind: 'later', goesOn: addDays(workout.date, -(WATCH_DAYS - 1)), ...kinds };
  }
  if (ctx.lastError) return { kind: 'failed', reason: shortWatchError(ctx.lastError), ...kinds };
  return { kind: tracked ? 'stale' : 'pending', ...kinds };
}

/** The long messages of integrations/intervals/connection.ts in a few words. The full text stays on the Garmin page. */
export function shortWatchError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('geen verbinding')) return 'geen verbinding';
  if (m.includes('herkent je api-sleutel niet')) return 'sleutel niet herkend';
  if (m.includes('geen toegang tot deze athlete-id')) return 'athlete-id klopt niet';
  if (m.includes('geen trainingen in je agenda zetten')) return 'sleutel mag niet schrijven';
  if (m.includes('even te wachten')) return 'intervals.icu vraagt te wachten';
  if (m.includes('storing')) return 'storing bij intervals.icu';
  if (m.includes('nam de training niet aan')) return 'niet aangenomen';
  if (m.includes('begrijpt')) return 'onverwacht antwoord';
  if (m.includes('koppeling niet lezen')) return 'koppeling onleesbaar';
  if (m.includes('planning niet lezen')) return 'planning onleesbaar';
  return 'reden onbekend';
}

/** In the time of the device. */
export function formatClockTime(date: Date): string {
  return formatClock(date);
}

/**
 * "om 19:04", "gisteren om 19:04" or "op 20 oktober om 19:04". With `todayWord` the first reads "vandaag om 19:04", for
 * a sentence of its own.
 */
export function sentWhen(sentAt: string, today: string, todayWord = false): string {
  const d = new Date(sentAt);
  if (Number.isNaN(d.getTime())) return '';
  const day = toISODate(d);
  const time = formatClockTime(d);
  if (day === today) return todayWord ? `vandaag om ${time}` : `om ${time}`;
  if (day === addDays(today, -1)) return `gisteren om ${time}`;
  return `op ${formatDateNL(day)} om ${time}`;
}

/** "morgen", "binnenkort" or "op zaterdag 21 november". */
export function goesOnWhen(goesOn: string | undefined, today: string): string {
  const on = goesOn ?? today;
  return on === addDays(today, 1) ? 'morgen' : on <= today ? 'binnenkort' : `op ${weekdayLongNL(on)} ${formatDateNL(on)}`;
}

type WatchStatusAction = 'send' | 'retry' | 'link';

export interface WatchStatusLine {
  text: string;
  action?: WatchStatusAction;
  actionLabel?: string;
}

export function watchStatusLine(status: WatchStatus, today: string): WatchStatusLine | undefined {
  switch (status.kind) {
    case 'none':
      return undefined;
    case 'unlinked':
      return { text: 'Naar je horloge sturen?', action: 'link' };
    case 'sent': {
      if (status.offBeats) return { text: watchText.threshold.offBeats(...status.offBeats.got, ...status.offBeats.want) };
      const when = status.sentAt ? sentWhen(status.sentAt, today) : '';
      return { text: when ? `Verstuurd naar je horloge ${when}` : 'Verstuurd naar je horloge' };
    }
    case 'stale':
      return { text: 'Wijziging nog niet verstuurd', action: 'send', actionLabel: 'Nu versturen' };
    case 'pending':
      return { text: 'Nog niet op je horloge', action: 'send', actionLabel: 'Nu versturen' };
    case 'later': {
      return { text: `Gaat ${goesOnWhen(status.goesOn, today)} naar je horloge` };
    }
    case 'failed':
      return { text: `Niet gelukt: ${status.reason ?? 'de reden is onbekend'}`, action: 'retry', actionLabel: 'Opnieuw' };
  }
}

export interface WatchOverview {
  // Trainings of today and later that are written to the agenda.
  count: number;
  // The last successful round (ISO timestamp).
  lastRoundAt?: string;
}

export function watchOverview(items: Record<string, TrackedWorkout>, syncedAt: string | undefined, today: string): WatchOverview {
  return { count: Object.values(items).filter((t) => t.date >= today).length, lastRoundAt: syncedAt };
}

export function watchOverviewText(overview: WatchOverview, today: string): string {
  const count =
    overview.count === 0
      ? 'Er staat nu niets klaar voor je horloge.'
      : overview.count === 1
        ? '1 training staat klaar voor je horloge.'
        : `${overview.count} trainingen staan klaar voor je horloge.`;
  const round = overview.lastRoundAt ? sentWhen(overview.lastRoundAt, today, true) : '';
  return round ? `${count} Laatste ronde ${round}.` : `${count} Nog geen ronde geweest.`;
}
