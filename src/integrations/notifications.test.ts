import { afterEach, describe, expect, it, vi } from 'vitest';
import { MORNING_NOTICE_IDS, WEEK_NOTICE_ID, type ScheduledNotice } from '../engine/core/deviceNotices';
import { enableMorningNotice } from '../utils/morningNotice';
import { browserPort, notificationPort, setNotificationPort, syncTimedNotices, type NotificationPort } from './notifications';

// A made-up phone that remembers what was planned and cancelled.
function fakePort(timed = true) {
  const scheduled = new Map<number, ScheduledNotice>();
  const cancelled: number[] = [];
  const port: NotificationPort = {
    timed,
    permissions: async () => ({ timed, notifications: 'granted', exactAlarm: 'granted', healthConnect: 'soon' }),
    requestNotifications: async () => 'granted',
    requestExactAlarm: async () => 'granted',
    schedule: async (list) => {
      for (const n of list) scheduled.set(n.id, n);
    },
    cancel: async (ids) => {
      for (const id of ids) {
        cancelled.push(id);
        scheduled.delete(id);
      }
    },
    onTap: () => () => undefined,
  };
  return { port, scheduled, cancelled };
}

const notice = (id: number, at: number): ScheduledNotice => ({ id, at, title: 't', body: 'b', channel: 'ascend-meldingen' });

afterEach(() => {
  setNotificationPort(undefined);
  vi.unstubAllGlobals();
});

describe('the layer for notifications', () => {
  it('in the browser (and in tests) is the quiet layer without notifications on time', async () => {
    expect(notificationPort()).toBe(browserPort);
    expect(browserPort.timed).toBe(false);
    const p = await browserPort.permissions();
    expect(p.exactAlarm).toBe('unavailable');
    expect(p.healthConnect).toBe('unavailable');
  });

  it('has no permission to ask for in a browser that can never show a notice, as on an iPhone', async () => {
    const requestPermission = vi.fn(async () => 'granted');
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });
    vi.stubGlobal('ServiceWorkerRegistration', class {});
    expect(await enableMorningNotice()).toBe('no_background');
    expect(requestPermission).not.toHaveBeenCalled();
    expect((await browserPort.permissions()).notifications).toBe('unavailable');
    vi.stubGlobal('ServiceWorkerRegistration', undefined);
    expect((await browserPort.permissions()).notifications).toBe('unavailable');
  });

  it('asks in a browser that can wake the app', async () => {
    vi.stubGlobal('Notification', { permission: 'default' });
    vi.stubGlobal('ServiceWorkerRegistration', class { get periodicSync() { return {}; } });
    expect((await browserPort.permissions()).notifications).toBe('prompt');
  });

  it('can be replaced in a test', () => {
    const { port } = fakePort();
    setNotificationPort(port);
    expect(notificationPort()).toBe(port);
  });

  it('sets the fixed notifications again and removes what no longer belongs', async () => {
    const { port, scheduled, cancelled } = fakePort();
    await syncTimedNotices(port, [notice(MORNING_NOTICE_IDS[0], 1), notice(MORNING_NOTICE_IDS[1], 2), notice(WEEK_NOTICE_ID, 3)]);
    expect([...scheduled.keys()].sort()).toEqual([MORNING_NOTICE_IDS[0], MORNING_NOTICE_IDS[1], WEEK_NOTICE_ID].sort());
    await syncTimedNotices(port, [notice(MORNING_NOTICE_IDS[0], 5)]);
    expect([...scheduled.keys()]).toEqual([MORNING_NOTICE_IDS[0]]);
    expect(scheduled.get(MORNING_NOTICE_IDS[0])!.at).toBe(5);
    expect(cancelled).toContain(WEEK_NOTICE_ID);
  });

  it('does nothing on a device without notifications on time', async () => {
    const { port, scheduled, cancelled } = fakePort(false);
    await syncTimedNotices(port, [notice(WEEK_NOTICE_ID, 3)]);
    expect(scheduled.size).toBe(0);
    expect(cancelled).toEqual([]);
  });
});
