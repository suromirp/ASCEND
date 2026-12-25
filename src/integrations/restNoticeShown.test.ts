import { expect, it, vi } from 'vitest';
import { REST_NOTICE_ID } from '../engine/core/deviceNotices';

// The phone as the plugin behaves: cancelling drops only what is planned, and what already shows stays in the list.
const phone = vi.hoisted(() => ({ planned: new Set<number>(), shown: new Set<number>(), slow: 0 }));

vi.mock('@capacitor/core', async (original) => ({
  ...(await original<typeof import('@capacitor/core')>()),
  Capacitor: { getPlatform: () => 'android', isNativePlatform: () => true },
}));
vi.mock('@capacitor/local-notifications', async () => {
  const { fakeCapacitorPlugin } = await import('../test/capacitorProxy');
  const ids = (o: unknown) => (o as { notifications: { id: number }[] }).notifications.map((n) => n.id);
  return {
    LocalNotifications: fakeCapacitorPlugin({
      checkPermissions: () => new Promise((resolve) => setTimeout(() => resolve({ display: 'granted' }), phone.slow)),
      checkExactNotificationSetting: () => ({ exact_alarm: 'granted' }),
      schedule: (o) => { for (const id of ids(o)) phone.planned.add(id); },
      cancel: (o) => { for (const id of ids(o)) phone.planned.delete(id); },
      removeDeliveredNotifications: (o) => { for (const id of ids(o)) phone.shown.delete(id); },
    }),
  };
});

const rest = { id: REST_NOTICE_ID, at: 1, title: 't', body: 'b', channel: 'ascend-rust' as const };

it('a rest notice that already shows goes away with the rest, and a morning notice stays', async () => {
  const { notificationPort } = await import('./notifications');
  phone.shown = new Set([REST_NOTICE_ID, 2001]);
  await notificationPort().cancel([2001]);
  expect(phone.shown.has(2001)).toBe(true);
  await notificationPort().cancel([REST_NOTICE_ID], { shown: true });
  expect([...phone.shown]).toEqual([2001]);
});

it('cancelling right after planning still comes last', async () => {
  const { notificationPort } = await import('./notifications');
  phone.slow = 20;
  const port = notificationPort();
  void port.schedule([rest]);
  await port.cancel([REST_NOTICE_ID], { shown: true });
  expect([...phone.planned]).toEqual([]);
});
