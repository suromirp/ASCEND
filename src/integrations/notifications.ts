// Notifications on the device. In the Android app Capacitor's Local Notifications plans them at an exact moment, also
// with the screen off. In the browser this plans nothing and only reports what the browser says about permission; the
// morning notice of the PWA runs in utils/morningNotice.ts. engine/core/deviceNotices.ts decides what is planned and
// when.

import { Capacitor } from '@capacitor/core';
import { CREATINE_NOTICE_IDS } from '../engine/core/creatine';
import { MORNING_NOTICE_IDS, NOTICE_CHANNELS, WEEK_NOTICE_ID, type DevicePermissions, type PermissionState, type ScheduledNotice } from '../engine/core/deviceNotices';
import { withTimeout } from '../utils/withTimeout';

export interface NotificationPort {
  /** Whether notifications can come at a fixed moment, also with the screen off and the app in the background. */
  readonly timed: boolean;
  permissions(): Promise<DevicePermissions>;
  /** Gives back how the permission stands after asking. */
  requestNotifications(): Promise<PermissionState>;
  /** Opens Android's screen "Alarmen en herinneringen"; gives back how it stands after it. */
  requestExactAlarm(): Promise<PermissionState>;
  /** Plans or replaces (same id); skips silently while notifications are not allowed. */
  schedule(list: ScheduledNotice[]): Promise<void>;
  /** Drops what is planned. `shown` also takes away what the phone already shows, which cancelling alone leaves. */
  cancel(ids: number[], opts?: { shown?: boolean }): Promise<void>;
  /** A tap on a notification: the address in the app it points to. */
  onTap(handler: (link: string) => void): () => void;
}

// Time limits for a question to the phone. An Android screen lasts as long as the user stays in it, so that one is
// longer.
const ASK_MS = 4000;
const SETTINGS_MS = 120_000;

function browserPermission(): PermissionState {
  if (typeof Notification === 'undefined') return 'unavailable';
  return Notification.permission === 'default' ? 'prompt' : Notification.permission;
}

// Without a server the browser can only show a notice by waking the app itself (Periodic Background Sync). A browser
// without that, as on an iPhone, never shows one, so there is no permission to ask for either.
function browserCanNotify(): boolean {
  return typeof ServiceWorkerRegistration !== 'undefined' && 'periodicSync' in ServiceWorkerRegistration.prototype;
}

export const browserPort: NotificationPort = {
  timed: false,
  async permissions() {
    return { timed: false, notifications: browserCanNotify() ? browserPermission() : 'unavailable', exactAlarm: 'unavailable', healthConnect: 'unavailable' };
  },
  async requestNotifications() {
    if (typeof Notification === 'undefined') return 'unavailable';
    const answer = await withTimeout(Notification.requestPermission(), SETTINGS_MS).catch(() => Notification.permission);
    return answer === 'default' ? 'prompt' : answer;
  },
  async requestExactAlarm() {
    return 'unavailable';
  },
  async schedule() {},
  async cancel() {},
  onTap() {
    return () => undefined;
  },
};

type NotificationsModule = typeof import('@capacitor/local-notifications');
type Plugin = NotificationsModule['LocalNotifications'];

function toState(state: string | undefined): PermissionState {
  if (state === 'granted' || state === 'denied') return state;
  return state === undefined ? 'unavailable' : 'prompt';
}

function androidPort(): NotificationPort {
  // The plugin is loaded only when needed. The module in a promise, never the plugin itself: a plugin is a Proxy with a
  // method `then`.
  let mod: Promise<NotificationsModule> | undefined;
  const load = () => (mod ??= import('@capacitor/local-notifications'));
  let channels: Promise<void> | undefined;
  // Planning asks the phone more than cancelling does, so without a turn a cancel right after it would come first and
  // the notice would still stand.
  let last: Promise<void> = Promise.resolve();
  const inTurn = (job: () => Promise<void>): Promise<void> => {
    const mine = last.then(job);
    // A phone that never answers holds up what comes after it only for a while.
    last = withTimeout(mine, 2 * ASK_MS).catch(() => undefined);
    return mine;
  };
  const ensureChannels = () =>
    (channels ??= load().then(async (m) => {
      const p = m.LocalNotifications;
      for (const c of NOTICE_CHANNELS) {
        await p.createChannel({ id: c.id, name: c.name, description: c.description, importance: c.importance, vibration: c.vibration, visibility: 1, ...(c.sound ? { sound: c.sound } : {}) });
      }
    }).catch(() => {
      channels = undefined;
    }));

  async function exactState(p: Plugin): Promise<PermissionState> {
    try {
      return toState((await withTimeout(p.checkExactNotificationSetting(), ASK_MS)).exact_alarm);
    } catch {
      return 'unavailable';
    }
  }
  async function displayState(p: Plugin): Promise<PermissionState> {
    try {
      return toState((await withTimeout(p.checkPermissions(), ASK_MS)).display);
    } catch {
      return 'unavailable';
    }
  }

  return {
    timed: true,
    async permissions() {
      const p = (await load()).LocalNotifications;
      const [notifications, exactAlarm] = await Promise.all([displayState(p), exactState(p)]);
      // Health Connect has a row of its own at Koppelingen, where Android asks for the permission
      // (storage/integrations/healthConnect.ts), so it is not listed here.
      return { timed: true, notifications, exactAlarm, healthConnect: 'unavailable' };
    },
    async requestNotifications() {
      const p = (await load()).LocalNotifications;
      try {
        return toState((await withTimeout(p.requestPermissions(), SETTINGS_MS)).display);
      } catch {
        return displayState(p);
      }
    },
    async requestExactAlarm() {
      const p = (await load()).LocalNotifications;
      try {
        return toState((await withTimeout(p.changeExactNotificationSetting(), SETTINGS_MS)).exact_alarm);
      } catch {
        return exactState(p);
      }
    },
    schedule: (list) => inTurn(async () => {
      if (list.length === 0) return;
      const p = (await load()).LocalNotifications;
      // Never ask for permission or open a screen in the middle of a training: without permission this skips it, and
      // without an exact alarm it plans roughly on time.
      if ((await displayState(p)) !== 'granted') return;
      const exact = (await exactState(p)) === 'granted';
      await ensureChannels();
      await withTimeout(
        p.schedule({
          notifications: list.map((n) => ({
            id: n.id,
            title: n.title,
            body: n.body,
            ...(n.largeBody ? { largeBody: n.largeBody } : {}),
            channelId: n.channel,
            autoCancel: true,
            isExactNotification: exact,
            schedule: { at: new Date(n.at), allowWhileIdle: true },
            extra: n.link ? { link: n.link } : undefined,
          })),
        }),
        ASK_MS,
      ).catch(() => undefined);
    }),
    cancel: (ids, { shown = false } = {}) => inTurn(async () => {
      if (ids.length === 0) return;
      const p = (await load()).LocalNotifications;
      await withTimeout(p.cancel({ notifications: ids.map((id) => ({ id })) }), ASK_MS).catch(() => undefined);
      // Android matches on the id alone; the other fields only satisfy the type.
      if (shown) await withTimeout(p.removeDeliveredNotifications({ notifications: ids.map((id) => ({ id, title: '', body: '' })) }), ASK_MS).catch(() => undefined);
    }),
    onTap(handler) {
      let remove: (() => void) | undefined;
      let gone = false;
      void load().then((m) =>
        m.LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
          const link = (action.notification.extra as { link?: unknown } | undefined)?.link;
          if (typeof link === 'string') handler(link);
        }).then((h) => {
          if (gone) void h.remove();
          else remove = () => void h.remove();
        }),
      );
      return () => {
        gone = true;
        remove?.();
      };
    },
  };
}

/** First what no longer belongs goes, then the new list (the same id replaces the old one). */
export async function syncTimedNotices(port: NotificationPort, planned: ScheduledNotice[]): Promise<void> {
  if (!port.timed) return;
  const keep = new Set(planned.map((n) => n.id));
  await port.cancel([...MORNING_NOTICE_IDS, WEEK_NOTICE_ID, ...CREATINE_NOTICE_IDS].filter((id) => !keep.has(id)));
  await port.schedule(planned);
}

let current: NotificationPort | undefined;

export function notificationPort(): NotificationPort {
  current ??= Capacitor.getPlatform() === 'android' ? androidPort() : browserPort;
  return current;
}

/** For tests: a made-up port, or undefined for the real one. */
export function setNotificationPort(port: NotificationPort | undefined): void {
  current = port;
}
