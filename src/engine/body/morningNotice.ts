// There is no server and no push: Chrome now and then wakes the service worker of the installed app (Periodic
// Background Sync), which then decides whether a notice comes. public/morning-notice-sw.js is outside the build and
// holds the same decision; morningNotice.test.ts runs that script on the same cases, so that the two stay equal.

import type { MorningCheckIn } from '../../models/checkIn';
import { cleanClock, clockMinutes, type HourRange } from '../../utils/clock';
import { pad } from '../../utils/pad';

export interface MorningNoticeSettings {
  enabled?: boolean;
  // "07:30", in the time of the device.
  time?: string;
  // The weather of the day in the notice. Absent means on.
  weather?: boolean;
}

export const DEFAULT_NOTICE_TIME = '07:30';
// From this hour it is no longer morning, so no notice comes.
export const NOTICE_HOURS: HourRange = { fromHour: 0, toHour: 10 };
const NOTICE_UNTIL_MINUTES = (NOTICE_HOURS.toHour + 1) * 60;

export const NOTICE_TITLE = 'Goedemorgen. Hoe voel je je?';
export const NOTICE_BODY = 'Tik om je ochtend in te vullen.';
export const NOTICE_TAG = 'ascend-ochtend';
/** Vandaag with the sheet open. */
export const NOTICE_LINK = '#/?actie=ochtend';
/** With the weather in the notice a tap opens Vandaag itself. */
export const NOTICE_DAY_LINK = '#/';

/** Reads defensively: a backup can come from an older or damaged version. */
export function resolveMorningNotice(raw: unknown): { enabled: boolean; time: string; weather: boolean } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { enabled: r.enabled === true, time: cleanClock(r.time, NOTICE_HOURS) ?? DEFAULT_NOTICE_TIME, weather: r.weather !== false };
}

/**
 * The part of the settings the decision needs. The service worker reads the weather apart, from homeLocation and the
 * stored weather.
 */
export interface NoticeInputSettings {
  overviews?: { morningCheckIn?: boolean };
  morningNotice?: MorningNoticeSettings;
  morningCheckIns?: Pick<MorningCheckIn, 'date'>[];
}

/** When a backup is read, only a valid switch and time stay. */
export function cleanMorningNotice(raw: unknown): { value: MorningNoticeSettings | undefined; dropped: number } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { value: undefined, dropped: 1 };
  const r = raw as Record<string, unknown>;
  const out: MorningNoticeSettings = {};
  let dropped = 0;
  if ('enabled' in r) {
    if (typeof r.enabled === 'boolean') out.enabled = r.enabled;
    else dropped++;
  }
  if ('time' in r) {
    const time = cleanClock(r.time, NOTICE_HOURS);
    if (time) out.time = time;
    else dropped++;
  }
  if ('weather' in r) {
    if (typeof r.weather === 'boolean') out.weather = r.weather;
    else dropped++;
  }
  for (const key of Object.keys(r)) if (key !== 'enabled' && key !== 'time' && key !== 'weather') dropped++;
  return { value: Object.keys(out).length > 0 ? out : undefined, dropped };
}

// The date of the device, as the rest of the app counts it.
function localDate(now: Date): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Chrome chooses when the service worker wakes, so the time that is set is the earliest moment, not the exact one. */
export function shouldNotifyMorning(p: { settings: NoticeInputSettings; lastNotified?: string; now: Date }): boolean {
  const notice = resolveMorningNotice(p.settings.morningNotice);
  if (!notice.enabled) return false;
  if (p.settings.overviews?.morningCheckIn === false) return false;
  const today = localDate(p.now);
  if ((p.settings.morningCheckIns ?? []).some((c) => c.date === today)) return false;
  if (p.lastNotified === today) return false;
  const minutes = p.now.getHours() * 60 + p.now.getMinutes();
  return minutes >= (clockMinutes(notice.time) as number) && minutes < NOTICE_UNTIL_MINUTES;
}

export interface NoticeEnvironment {
  notification: boolean;
  serviceWorker: boolean;
  periodicSync: boolean;
  installed: boolean;
  permission: 'granted' | 'denied' | 'default';
}

/**
 * 'unavailable': the browser cannot do it. 'not_installed': only in the installed app. 'blocked': notices are off for
 * ASCEND.
 */
export type NoticeSupport = 'ready' | 'blocked' | 'not_installed' | 'unavailable';

export function noticeSupport(env: NoticeEnvironment): NoticeSupport {
  if (!env.notification || !env.serviceWorker || !env.periodicSync) return 'unavailable';
  if (!env.installed) return 'not_installed';
  if (env.permission === 'denied') return 'blocked';
  return 'ready';
}

export const NOTICE_SUPPORT_TEXT: Record<Exclude<NoticeSupport, 'ready'>, string> = {
  unavailable: 'Je telefoon wekt de app niet op de achtergrond; je krijgt de vraag als je de app opent.',
  not_installed: 'Chrome wekt de app alleen op de achtergrond als hij op je beginscherm staat. Zet hem daar eerst neer; tot dan krijg je de vraag als je de app opent.',
  blocked: 'Meldingen staan voor ASCEND uit in je telefoon. Zet ze daar aan, dan kun je deze schakelaar gebruiken.',
};

/**
 * The phone says it can, but switching on failed: the permission question was closed without an answer, or the
 * registration was refused.
 */
export const NOTICE_NOT_DONE_TEXT = 'Aanzetten is niet gelukt. Kies Toestaan als je telefoon om meldingen vraagt, of zet ze voor ASCEND aan in je telefoon, en probeer het nog eens.';

/**
 * Notices are allowed, but Chrome refuses the background wake. Chrome only gives it to an installed app that is
 * opened often, and ASCEND cannot force it: without a server there is no other way.
 */
export const NOTICE_SYNC_REFUSED_TEXT = 'Meldingen mogen, maar Chrome wekt de app nog niet op de achtergrond. Chrome staat dat pas toe als je de app een tijd vaak opent. Probeer het over een paar dagen opnieuw; tot dan staat de vraag klaar als je de app opent.';

export function noticeProblemText(support: NoticeSupport | undefined, failure?: 'denied' | 'no_background' | 'sync_refused'): string {
  if (failure === 'sync_refused') return NOTICE_SYNC_REFUSED_TEXT;
  if (support === undefined) return NOTICE_SUPPORT_TEXT.unavailable;
  if (support === 'ready') return NOTICE_NOT_DONE_TEXT;
  return NOTICE_SUPPORT_TEXT[support];
}
