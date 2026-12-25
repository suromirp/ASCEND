// Only what is decided: when a notice comes, what it says, its channel and the permission it needs. Scheduling it,
// and knowing which device this is, is in integrations/notifications.ts.

import { cleanClock } from '../../utils/clock';
import { resolveMorningNotice, NOTICE_BODY, NOTICE_DAY_LINK, NOTICE_LINK, NOTICE_TITLE, type MorningNoticeSettings, type NoticeSupport } from '../body/morningNotice';
import type { RestAlert } from '../forge/program/strengthSettings/strengthChoices';
import type { WeekReview } from '../week/weekReview';
import { creatineText } from '../../text/creatine';
import { nl as creatineNl } from '../../text/creatine/nl';
import { elsewhereNotes, onlyElsewhereText } from '../week/weekGlance';
import { formatHoursMinutesNL, toISODate } from '../../utils/dates';

export const DEFAULT_WEEK_NOTICE_TIME = '19:00';

// The part of AppSettings that is read here. Absent is the advice: the end of the rest and the week notice are on,
// and the morning question is off until it is switched on.
export interface DeviceNoticeInput {
  restNotice?: boolean;
  weekNotice?: boolean;
  weekNoticeTime?: string;
  morningNotice?: MorningNoticeSettings;
  eveningBefore?: boolean;
  eveningNotice?: boolean;
  creatineReminder?: string;
}

export interface DeviceNoticeSettings {
  rest: boolean;
  week: boolean;
  weekTime: string;
  morning: { enabled: boolean; time: string; weather: boolean };
}

export function cleanWeekNoticeTime(raw: unknown): string | undefined {
  return cleanClock(raw);
}

export function resolveDeviceNotices(s: DeviceNoticeInput): DeviceNoticeSettings {
  return {
    rest: s.restNotice !== false,
    week: s.weekNotice !== false,
    weekTime: cleanWeekNoticeTime(s.weekNoticeTime) ?? DEFAULT_WEEK_NOTICE_TIME,
    morning: resolveMorningNotice(s.morningNotice),
  };
}

// Fixed numbers: a new schedule with the same number replaces the old one.
export const REST_NOTICE_ID = 1001;
export const MORNING_NOTICE_BASE_ID = 2001;
export const MORNING_NOTICE_DAYS = 7;
export const WEEK_NOTICE_ID = 3001;
export const MORNING_NOTICE_IDS = Array.from({ length: MORNING_NOTICE_DAYS }, (_, i) => MORNING_NOTICE_BASE_ID + i);

// On Android, sound and vibration belong to a channel and not to the notice. The end of the rest follows its own
// signal setting in Forge, which has a choice for vibration; the other notices follow the general vibration setting.
export type NoticeChannel = 'ascend-rust' | 'ascend-rust-geluid' | 'ascend-rust-tril' | 'ascend-rust-stil' | 'ascend-meldingen' | 'ascend-meldingen-stil' | 'ascend-creatine';

export interface ChannelSpec {
  id: NoticeChannel;
  name: string;
  description: string;
  // 2 is low (no sound), 3 is normal, 5 is highest (appears at the top of the screen).
  importance: 2 | 3 | 5;
  vibration: boolean;
  // A sound file in android/app/src/main/res/raw; when absent it is the sound of the phone.
  sound?: 'stil.wav';
}

export const NOTICE_CHANNELS: ChannelSpec[] = [
  { id: 'ascend-rust', name: 'Einde van de rust', description: 'Geluid en trillen als je rust in Forge om is.', importance: 5, vibration: true },
  { id: 'ascend-rust-geluid', name: 'Einde van de rust, alleen geluid', description: 'Geluid zonder trillen als je rust in Forge om is.', importance: 5, vibration: false },
  { id: 'ascend-rust-tril', name: 'Einde van de rust, alleen trillen', description: 'Trillen zonder geluid als je rust in Forge om is.', importance: 5, vibration: true, sound: 'stil.wav' },
  { id: 'ascend-rust-stil', name: 'Einde van de rust, stil', description: 'Een stille melding als je rust in Forge om is.', importance: 2, vibration: false },
  { id: 'ascend-meldingen', name: 'Meldingen', description: 'De ochtendvraag en de weekmelding op zondag.', importance: 3, vibration: true },
  { id: 'ascend-meldingen-stil', name: 'Meldingen zonder trillen', description: 'De ochtendvraag en de weekmelding, als Trillen uit staat.', importance: 3, vibration: false },
  { id: 'ascend-creatine', name: creatineNl.title, description: creatineNl.channelDescription, importance: 2, vibration: false },
];

export function restChannel(alert: RestAlert): NoticeChannel {
  if (alert === 'sound') return 'ascend-rust-geluid';
  if (alert === 'vibrate') return 'ascend-rust-tril';
  if (alert === 'off') return 'ascend-rust-stil';
  return 'ascend-rust';
}

export function generalChannel(haptics: boolean): NoticeChannel {
  return haptics ? 'ascend-meldingen' : 'ascend-meldingen-stil';
}

export interface ScheduledNotice {
  id: number;
  // Milliseconds since 1970.
  at: number;
  title: string;
  body: string;
  // The longer text when the notice is expanded.
  largeBody?: string;
  channel: NoticeChannel;
  // The address in the app that a tap on the notice opens.
  link?: string;
}

// With the screen on, the app takes over the signal this long before the end and cancels the notice, so that the
// phone does not vibrate twice.
export const REST_PREEMPT_MS = 1500;

export function restNotice(rest: { endsAt: number; name: string }, alert: RestAlert): ScheduledNotice {
  return {
    id: REST_NOTICE_ID,
    at: rest.endsAt,
    title: 'Je rust is voorbij',
    body: rest.name ? `Tijd voor je volgende set ${rest.name}.` : 'Tijd voor je volgende set.',
    channel: restChannel(alert),
  };
}

export function restNoticeStep(p: { endsAt: number | undefined; enabled: boolean; now: number }): 'schedule' | 'cancel' {
  return p.enabled && p.endsAt !== undefined && p.endsAt > p.now ? 'schedule' : 'cancel';
}

export function restNoticePreemptDelay(endsAt: number, now: number): number {
  return Math.max(0, endsAt - now - REST_PREEMPT_MS);
}

function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

// The coming mornings, each at the time of the morning question but never before "Ochtend begint om". Today drops out
// when it is already filled in or the moment has passed. Every start and every morning check schedules this again, so
// that a question that is answered never appears.
export function morningNoticeSchedule(p: {
  now: Date;
  enabled: boolean;
  time: string;
  morningFromMinutes: number;
  checkInOn: boolean;
  checkedIn: string[];
  haptics: boolean;
  // The weather sentence for that morning. With weather, a tap opens the first tab instead of the check-in.
  weatherFor?: (date: string, at: Date) => string | undefined;
}): ScheduledNotice[] {
  if (!p.enabled || !p.checkInOn) return [];
  const minutes = Math.max(minutesOf(p.time), p.morningFromMinutes);
  const done = new Set(p.checkedIn);
  const out: ScheduledNotice[] = [];
  for (let day = 0; out.length < MORNING_NOTICE_DAYS && day <= MORNING_NOTICE_DAYS; day++) {
    const at = new Date(p.now.getFullYear(), p.now.getMonth(), p.now.getDate() + day, Math.floor(minutes / 60), minutes % 60);
    if (at.getTime() <= p.now.getTime() || done.has(toISODate(at))) continue;
    const weather = p.weatherFor?.(toISODate(at), at);
    out.push({ id: MORNING_NOTICE_IDS[out.length], at: at.getTime(), title: NOTICE_TITLE, body: weather ?? NOTICE_BODY, channel: generalChannel(p.haptics), link: weather ? NOTICE_DAY_LINK : NOTICE_LINK });
  }
  return out;
}

// On Sunday after that time it is the Sunday after.
export function nextWeekNoticeAt(now: Date, time: string): Date {
  const minutes = minutesOf(time);
  const toSunday = (7 - now.getDay()) % 7;
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + toSunday, Math.floor(minutes / 60), minutes % 60);
  return at.getTime() > now.getTime() ? at : new Date(at.getFullYear(), at.getMonth(), at.getDate() + 7, at.getHours(), at.getMinutes());
}

const lowerFirst = (text: string) => (text ? text.charAt(0).toLowerCase() + text.slice(1) : text);

// The tip is the first line of the coach in the week review, so that the notice and the review say the same. A week
// without a plan and without a training gives no notice. The numbers count on the day of doing, as in the review.
export function weekNoticeText(review: WeekReview | null): { title: string; body: string; largeBody: string } | null {
  if (!review || (review.planned === 0 && review.done === 0 && !review.doneElsewhere)) return null;
  const notes = elsewhereNotes(review);
  const only = onlyElsewhereText(review);
  const count = only ?? [`${review.done} van ${review.planned} ${review.planned === 1 ? 'training' : 'trainingen'} gedaan`, notes.doneElsewhere, notes.fromElsewhere].filter(Boolean).join(', ');
  const body = only && review.minutes <= 0 ? `${only}.` : `${count}, ${formatHoursMinutesNL(review.minutes)}.`;
  const parts = [body];
  if (review.next) parts.push(`Volgende week: ${lowerFirst(review.next.title)}${review.next.key ? `, met ${review.next.key}` : ''}.`);
  if (review.advice[0]) parts.push(review.advice[0]);
  return { title: 'Je week in het kort', body, largeBody: parts.join(' ') };
}

export function weekNoticeSchedule(p: { now: Date; enabled: boolean; time: string; text: ReturnType<typeof weekNoticeText>; haptics: boolean }): ScheduledNotice | null {
  if (!p.enabled || !p.text) return null;
  return { id: WEEK_NOTICE_ID, at: nextWeekNoticeAt(p.now, p.time).getTime(), ...p.text, channel: generalChannel(p.haptics), link: '#/' };
}

// 'prompt': not asked yet. 'unavailable': does not exist on this device. 'soon': comes later.
export type PermissionState = 'granted' | 'denied' | 'prompt' | 'unavailable' | 'soon';

export interface DevicePermissions {
  // Whether this device can give a notice at a fixed moment, also with the screen off (the Android app).
  timed: boolean;
  notifications: PermissionState;
  exactAlarm: PermissionState;
  healthConnect: PermissionState;
}

// Read here as a plain value, so that engine/core/creatine.ts can build on this file.
const creatineOn = (s: DeviceNoticeInput) => s.creatineReminder === 'daily' || s.creatineReminder === 'training';

// In the browser only the morning question counts.
export function noticesNeed(s: DeviceNoticeInput, device: Pick<DevicePermissions, 'timed'>): { notifications: boolean; exactAlarm: boolean } {
  const n = resolveDeviceNotices(s);
  if (!device.timed) return { notifications: n.morning.enabled, exactAlarm: false };
  return { notifications: n.morning.enabled || n.rest || n.week || creatineOn(s), exactAlarm: n.rest };
}

export type PermissionId = 'meldingen' | 'wekker' | 'health';

export interface PermissionRow {
  id: PermissionId;
  title: string;
  line: string;
  value: 'Aan' | 'Uit' | 'Binnenkort';
  on: boolean;
  // Off while a chosen function needs it: an amber dot.
  warn: boolean;
  // There is a way to switch it on.
  canAsk: boolean;
}

const PERMISSION_TEXT: Record<PermissionId, { title: string; line: string }> = {
  meldingen: { title: 'Meldingen', line: 'De ochtendvraag en het einde van je rust' },
  wekker: { title: 'Exacte wekker', line: 'Het einde van je rust op de seconde' },
  health: { title: 'Health Connect', line: 'Trainingen, slaap, rusthartslag en HRV' },
};

export function permissionRows(p: DevicePermissions, need: { notifications: boolean; exactAlarm: boolean }): PermissionRow[] {
  const row = (id: PermissionId, state: PermissionState, needed: boolean): PermissionRow => {
    const soon = state === 'soon';
    const on = state === 'granted';
    return { id, ...PERMISSION_TEXT[id], value: soon ? 'Binnenkort' : on ? 'Aan' : 'Uit', on, warn: !on && !soon && needed, canAsk: !on && !soon };
  };
  const rows: PermissionRow[] = [];
  if (p.notifications !== 'unavailable') rows.push(row('meldingen', p.notifications, need.notifications));
  if (p.exactAlarm !== 'unavailable') rows.push(row('wekker', p.exactAlarm, need.exactAlarm));
  if (p.healthConnect !== 'unavailable') rows.push(row('health', p.healthConnect, false));
  return rows;
}

// `extraOff`: a permission that is not a row here but is off, such as protected storage in the browser.
export function permissionsSummary(rows: PermissionRow[], extraOff = 0): { value: string; warn: boolean } {
  const off = rows.filter((r) => !r.on && r.value !== 'Binnenkort').length + extraOff;
  return { value: off === 0 ? 'Alles aan' : `${off} ${off === 1 ? 'staat' : 'staan'} uit`, warn: rows.some((r) => r.warn) };
}

// The morning question works in the app unless notices for ASCEND were refused.
export function nativeNoticeSupport(notifications: PermissionState): NoticeSupport {
  return notifications === 'denied' ? 'blocked' : 'ready';
}

// As long as the phone has not answered (`device` is absent) it shows the stored choice without a dot. `morningOn`:
// the morning question really works (it is on and the phone can do it).
export function noticesBundleSummary(
  s: DeviceNoticeInput,
  device: DevicePermissions | undefined,
  morningOn: boolean,
): { value: string; dim?: boolean; dot?: 'warn'; sub?: string } {
  if (!device?.timed) {
    if (!creatineOn(s)) return morningOn ? { value: 'Ochtend aan' } : { value: 'Uit', dim: true };
    return { value: creatineText.bundleOn(morningOn ? creatineText.both(creatineText.morningName, creatineText.word) : creatineText.title) };
  }
  const n = resolveDeviceNotices(s);
  // Creatine counts only once it is on: it is off until asked for, so it does not turn "alle" into "3 van 4".
  // The notice of the evening before has a row while its card is on, and counts whenever that row is there.
  const evening = s.eveningBefore !== false;
  const count = [n.morning.enabled, n.rest, n.week, evening && s.eveningNotice === true, creatineOn(s)].filter(Boolean).length;
  const total = 3 + (evening ? 1 : 0) + (creatineOn(s) ? 1 : 0);
  if (count === 0) return { value: 'Uit', dim: true };
  const value = count === total ? `Alle ${total} aan` : `${count} van ${total} aan`;
  return device.notifications === 'granted' ? { value } : { value, dot: 'warn', sub: 'Toestemming voor meldingen staat uit' };
}

// Once, right after the first start, and only where timed notices exist (the app). Never in the browser, except in
// test mode.
export function shouldShowWelcome(p: { timed: boolean; seen: boolean; forced?: boolean }): boolean {
  return p.forced === true || (p.timed && !p.seen);
}

// The app and the website each have their own storage, so someone who used the website puts the backup back in the
// last step.
export type WelcomeStep = PermissionId | 'gegevens';

export function welcomeSteps(p: DevicePermissions, all = false): WelcomeStep[] {
  const steps: WelcomeStep[] = [];
  const open = (state: PermissionState) => state !== 'granted' && state !== 'unavailable';
  if (all || open(p.notifications)) steps.push('meldingen');
  if (all || open(p.exactAlarm)) steps.push('wekker');
  steps.push('health', 'gegevens');
  return steps;
}
