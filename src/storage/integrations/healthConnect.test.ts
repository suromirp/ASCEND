import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HealthSample, Workout } from '@capgo/capacitor-health';
import { MetaRepo, PlannedSessionsRepo, RecoveryMetricsRepo, SessionLogsRepo, SettingsRepo, wipeAllData } from '../core/database';
import {
  HC_FETCH_MINUTES,
  HC_RETRY_MINUTES,
  HEALTH_CONNECT_KEY,
  commitHealthRound,
  disableHealthConnect,
  enableHealthConnect,
  getHealthConnectState,
  syncHealthConnect,
  askHealthConnectWeight,
} from './healthConnect';
import { migrateHealthConnectState } from '../core/migrations';
import { clearConnection, saveConnection, setWatchUse } from './externalActivities';
import type { HealthConnectState } from './healthConnect';
import { getRecoveryMetrics } from './wellness';
import { buildBackupEnvelope } from './backupExport';
import { HEALTH_KINDS, type HealthConnectPort, type HealthKind, type HealthSampleKind } from '../../integrations/healthConnect';
import { offeredActivities } from '../../engine/integrations/sourcePrecedence';
import { pendingProposals } from '../../engine/integrations/activityImport/proposeImport';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { RecoveryMetric } from '../../models/metrics';
import type { LeavePeriod } from '../../models/leave';

// Made-up trainings, nights and plans, no real person. Times are local, so that the test says the same in every time
// zone.
const at = (d: number, h: number, m = 0) => new Date(2026, 9, d, h, m);
const iso = (d: number, h: number, m = 0) => at(d, h, m).toISOString();
const NOW = at(22, 10);

function workout(id: string, d: number, h: number, minutes: number, type: Workout['workoutType'] = 'running'): Workout {
  return { workoutType: type, duration: minutes * 60, startDate: iso(d, h), endDate: new Date(at(d, h).getTime() + minutes * 60_000).toISOString(), platformId: id, sourceId: 'com.example.watch' };
}

const rhr = (d: number, v: number): HealthSample => ({ dataType: 'restingHeartRate', value: v, unit: 'bpm', startDate: iso(d, 6), endDate: iso(d, 6) });

interface FakeOptions {
  available?: 'ready' | 'not-installed' | 'needs-update';
  granted?: HealthKind[];
  askGives?: HealthKind[];
  workouts?: Workout[] | (() => Promise<Workout[]>);
  samples?: Partial<Record<HealthSampleKind, HealthSample[] | (() => Promise<HealthSample[]>)>>;
}

function fake(o: FakeOptions = {}): HealthConnectPort & { asked: number } {
  const port = {
    asked: 0,
    inApp: true,
    availability: async () => o.available ?? 'ready',
    granted: async () => o.granted ?? [...HEALTH_KINDS],
    request: async () => {
      port.asked++;
      return o.askGives ?? [...HEALTH_KINDS];
    },
    workouts: async () => (typeof o.workouts === 'function' ? o.workouts() : (o.workouts ?? [])),
    samples: async (kind: HealthSampleKind) => {
      const s = o.samples?.[kind];
      return typeof s === 'function' ? s() : (s ?? []);
    },
    openSettings: async () => undefined,
  };
  return port;
}

const later = (hours: number) => new Date(NOW.getTime() + hours * 3600_000);

beforeEach(async () => {
  await wipeAllData();
});

describe('turning Health Connect on', () => {
  it('is off by default and then fetches nothing', async () => {
    expect((await getHealthConnectState()).enabled).toBe(false);
    expect(await syncHealthConnect({ port: fake(), now: NOW })).toEqual({ status: 'off' });
  });

  it('on the web: no question and no error, only the outcome', async () => {
    const port = { ...fake(), inApp: false };
    expect(await enableHealthConnect({ port, now: NOW })).toEqual({ status: 'web' });
    expect((await getHealthConnectState()).enabled).toBe(false);
  });

  it('not installed or too old: it stays off and nothing is asked', async () => {
    const missing = fake({ available: 'not-installed' });
    expect(await enableHealthConnect({ port: missing, now: NOW })).toEqual({ status: 'not-installed' });
    expect(missing.asked).toBe(0);
    expect(await enableHealthConnect({ port: fake({ available: 'needs-update' }), now: NOW })).toEqual({ status: 'needs-update' });
    expect((await getHealthConnectState()).enabled).toBe(false);
  });

  it('refused: it stays off', async () => {
    const port = fake({ askGives: [] });
    expect(await enableHealthConnect({ port, now: NOW })).toEqual({ status: 'denied' });
    expect(port.asked).toBe(1);
    expect((await getHealthConnectState()).enabled).toBe(false);
  });

  it('allowed: on, and a round right away', async () => {
    const port = fake({ workouts: [workout('w1', 21, 7, 40)], samples: { restingHeartRate: [rhr(21, 50)] } });
    const result = await enableHealthConnect({ port, now: NOW });
    expect(result).toMatchObject({ status: 'on', sync: { status: 'ok', activities: 1, mornings: 1 } });
    const state = await getHealthConnectState();
    expect(state.enabled).toBe(true);
    expect(state.activities.map((a) => [a.externalId, a.source])).toEqual([['health-connect:w1', 'health-connect']]);
    expect(await RecoveryMetricsRepo.getAll()).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', restingHeartRate: 50 }]);
  });
});

describe('a round', () => {
  async function turnOn(port: HealthConnectPort) {
    await enableHealthConnect({ port, now: NOW });
  }

  it('at most once every 15 minutes, unless you ask yourself', async () => {
    const port = fake({ workouts: [workout('w1', 21, 7, 40)] });
    await turnOn(port);
    expect(await syncHealthConnect({ port, now: later(0.2) })).toEqual({ status: 'too-soon' });
    expect(await syncHealthConnect({ port, now: later(0.2), force: true })).toMatchObject({ status: 'ok' });
    expect(await syncHealthConnect({ port, now: later(0.2 + HC_FETCH_MINUTES / 60) })).toMatchObject({ status: 'ok' });
  });

  it('an error halfway: all or nothing, what was there stays', async () => {
    await turnOn(fake({ workouts: [workout('w1', 21, 7, 40)], samples: { restingHeartRate: [rhr(21, 50)] } }));
    const before = await RecoveryMetricsRepo.getAll();
    const broken = fake({
      workouts: [workout('w2', 22, 7, 30)],
      samples: {
        restingHeartRate: [rhr(22, 47)],
        sleep: async () => {
          throw new Error('Rate limited request quota has been exceeded');
        },
      },
    });
    const result = await syncHealthConnect({ port: broken, now: later(4) });
    expect(result).toMatchObject({ status: 'error', kind: 'failed' });
    const state = await getHealthConnectState();
    expect(state.activities.map((a) => a.externalId)).toEqual(['health-connect:w1']);
    expect(state.lastError?.kind).toBe('failed');
    expect(await RecoveryMetricsRepo.getAll()).toEqual(before);
  });

  it('the transaction itself: if a row goes wrong, the state and the other rows also stay away', async () => {
    const good: RecoveryMetric = { id: 'health-connect:2026-10-20', date: '2026-10-20', source: 'health-connect', hrv: 50 };
    const bad = { id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', hrv: () => 1 } as unknown as RecoveryMetric;
    const state = migrateHealthConnectState({ enabled: true, granted: ['sleep'] });
    await expect(commitHealthRound(() => state, [good, bad])).rejects.toBeTruthy();
    expect(await RecoveryMetricsRepo.getAll()).toEqual([]);
    expect(await MetaRepo.get(HEALTH_CONNECT_KEY)).toBeUndefined();
  });

  it('the transaction reads the state itself: if it is off, nothing is written', async () => {
    const good: RecoveryMetric = { id: 'health-connect:2026-10-20', date: '2026-10-20', source: 'health-connect', hrv: 50 };
    const onlyWhenOn = (s: HealthConnectState) => (s.enabled ? { ...s, fetchedAt: NOW.toISOString() } : undefined);
    expect(await commitHealthRound(onlyWhenOn, [good])).toBe(false);
    expect(await RecoveryMetricsRepo.getAll()).toEqual([]);
    await MetaRepo.set(HEALTH_CONNECT_KEY, { enabled: true, granted: ['hrv'], activities: [] });
    expect(await commitHealthRound(onlyWhenOn, [good])).toBe(true);
    expect(await RecoveryMetricsRepo.getAll()).toEqual([good]);
  });

  it('an error just after it was turned off: the error line is not kept either', async () => {
    await turnOn(fake());
    let fail: (e: Error) => void = () => undefined;
    const slow = fake({ workouts: () => new Promise<Workout[]>((_, r) => (fail = r)) });
    const round = syncHealthConnect({ port: slow, now: later(4) });
    await new Promise((r) => setTimeout(r, 10));
    await disableHealthConnect();
    fail(new Error('remote exception'));
    expect(await round).toMatchObject({ status: 'error' });
    const state = await getHealthConnectState();
    expect([state.enabled, state.lastError]).toEqual([false, undefined]);
  });

  it('with force after a running round there is still a round of its own', async () => {
    await turnOn(fake({ workouts: [workout('w1', 21, 7, 40)] }));
    let release: (w: Workout[]) => void = () => undefined;
    const slow = fake({ workouts: () => new Promise<Workout[]>((r) => (release = r)) });
    const first = syncHealthConnect({ port: slow, now: later(4) });
    const second = syncHealthConnect({ port: fake({ workouts: [workout('w2', 22, 7, 30)] }), now: later(4), force: true });
    // Without force the call gets the running round.
    expect(syncHealthConnect({ port: fake(), now: later(4) })).toBe(second);
    await new Promise((r) => setTimeout(r, 20));
    release([workout('w9', 22, 8, 30)]);
    expect(await first).toMatchObject({ status: 'ok' });
    expect(await second).toMatchObject({ status: 'ok' });
    expect((await getHealthConnectState()).activities.map((a) => a.externalId)).toEqual(['health-connect:w2']);
  });

  it('the choices sleep, resting heart rate and HRV also apply to Health Connect', async () => {
    await setWatchUse({ restingHeartRate: false });
    const hrv: HealthSample = { dataType: 'heartRateVariability', value: 60, unit: 'millisecond', startDate: iso(21, 6), endDate: iso(21, 6) };
    await enableHealthConnect({ port: fake({ samples: { restingHeartRate: [rhr(21, 50), rhr(20, 51)], heartRateVariability: [hrv] } }), now: NOW });
    expect(await RecoveryMetricsRepo.getAll()).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', hrv: 60 }]);
    // Switched on again and then one kind off: what was there goes too.
    await setWatchUse({ restingHeartRate: true });
    await syncHealthConnect({ port: fake({ samples: { restingHeartRate: [rhr(21, 50)], heartRateVariability: [hrv] } }), now: later(4), force: true });
    await setWatchUse({ hrv: false });
    expect(await RecoveryMetricsRepo.getAll()).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', restingHeartRate: 50 }]);
  });

  describe('a morning without a source from an old backup', () => {
    const covered: RecoveryMetric = { id: 'import:2026-10-21', date: '2026-10-21', source: 'import', restingHeartRate: 58 };
    const extra: RecoveryMetric = { id: 'import:2026-10-20', date: '2026-10-20', source: 'import', restingHeartRate: 57, hrv: 66 };
    const alone: RecoveryMetric = { id: 'import:2026-10-19', date: '2026-10-19', source: 'import', sleepMinutes: 300 };
    const ids = async () => (await RecoveryMetricsRepo.getAll()).map((m) => m.id).sort();
    const giving = () => fake({ samples: { restingHeartRate: [rhr(21, 50), rhr(20, 51)] } });

    it('a successful round cleans up only the covered ones', async () => {
      await turnOn(fake());
      await RecoveryMetricsRepo.putAll([covered, extra, alone]);
      expect(await syncHealthConnect({ port: giving(), now: later(4), force: true })).toMatchObject({ status: 'ok', mornings: 2 });
      // The last day is covered, the day before has an HRV that Health Connect did not give, and the first stands
      // alone.
      expect(await ids()).toEqual(['health-connect:2026-10-20', 'health-connect:2026-10-21', 'import:2026-10-19', 'import:2026-10-20']);
      expect((await RecoveryMetricsRepo.getAll()).find((m) => m.id === extra.id)).toEqual(extra);
    });

    it('a failed round leaves everything', async () => {
      await turnOn(giving());
      await RecoveryMetricsRepo.putAll([covered, extra, alone]);
      const before = await RecoveryMetricsRepo.getAll();
      const broken = fake({ samples: { restingHeartRate: async () => { throw new Error('Health Connect antwoordt niet'); } } });
      expect(await syncHealthConnect({ port: broken, now: later(4), force: true })).toMatchObject({ status: 'error' });
      expect(await RecoveryMetricsRepo.getAll()).toEqual(before);
    });

    it('a round while Health Connect is off leaves everything', async () => {
      await RecoveryMetricsRepo.putAll([covered, extra, alone, { id: 'manual:2026-10-21', date: '2026-10-21', source: 'manual', restingHeartRate: 49 }]);
      const before = await RecoveryMetricsRepo.getAll();
      expect(await syncHealthConnect({ port: giving(), now: later(4), force: true })).toEqual({ status: 'off' });
      expect(await RecoveryMetricsRepo.getAll()).toEqual(before);
    });

    it('disconnecting intervals.icu with Health Connect on and "Ochtendgetallen in back-up" off leaves it in place', async () => {
      await SettingsRepo.set({ morningInBackup: false });
      await turnOn(fake({ samples: { restingHeartRate: [rhr(18, 52)] } }));
      await saveConnection({ athleteId: 'i12345', apiKey: 'nagemaakte-sleutel-0123' });
      await RecoveryMetricsRepo.putAll([extra, alone, { id: 'intervals.icu:2026-10-20', date: '2026-10-20', source: 'import', restingHeartRate: 50, hrv: 60 }]);
      await clearConnection();
      expect(await ids()).toEqual(['health-connect:2026-10-18', 'import:2026-10-19', 'import:2026-10-20']);
      expect((await RecoveryMetricsRepo.getAll()).find((m) => m.id === extra.id)).toEqual(extra);
      // The next round of Health Connect, which does not give these days, does not remove it either.
      await syncHealthConnect({ port: fake({ samples: { restingHeartRate: [rhr(18, 52)] } }), now: later(4), force: true });
      expect(await ids()).toEqual(['health-connect:2026-10-18', 'import:2026-10-19', 'import:2026-10-20']);
    });
  });

  it('an expired connection (everything withdrawn): a visible error, the state stays on and nothing disappears', async () => {
    await turnOn(fake({ workouts: [workout('w1', 21, 7, 40)] }));
    const result = await syncHealthConnect({ port: fake({ granted: [] }), now: later(4) });
    expect(result).toMatchObject({ status: 'error', kind: 'denied' });
    expect(result.status === 'error' && result.message).toMatch(/Geen toegang meer tot Health Connect/);
    const state = await getHealthConnectState();
    expect(state.enabled).toBe(true);
    expect(state.activities).toHaveLength(1);
  });

  it('temporarily broken: again after half an hour, and then simply again', async () => {
    const port = fake({ workouts: [workout('w1', 21, 7, 40)] });
    await turnOn(port);
    const flaky = fake({
      workouts: async () => {
        throw new Error('remote exception');
      },
    });
    expect(await syncHealthConnect({ port: flaky, now: later(4) })).toMatchObject({ status: 'error', kind: 'failed' });
    expect(await syncHealthConnect({ port, now: later(4.2) })).toEqual({ status: 'too-soon' });
    expect(await syncHealthConnect({ port, now: new Date(later(4).getTime() + HC_RETRY_MINUTES * 60_000) })).toMatchObject({ status: 'ok' });
    expect((await getHealthConnectState()).lastError).toBeUndefined();
  });

  it('a timeout: an error with a sentence, and an answer that still comes later writes nothing', async () => {
    await turnOn(fake({ workouts: [workout('w1', 21, 7, 40)] }));
    let release: (w: Workout[]) => void = () => undefined;
    const slow = fake({ workouts: () => new Promise<Workout[]>((r) => (release = r)) });
    const result = await syncHealthConnect({ port: slow, now: later(4), roundMs: 30 });
    expect(result).toMatchObject({ status: 'error', kind: 'timeout' });
    release([workout('w9', 22, 8, 30)]);
    await new Promise((r) => setTimeout(r, 20));
    expect((await getHealthConnectState()).activities.map((a) => a.externalId)).toEqual(['health-connect:w1']);
  });

  it('the day itself: a training that is not over yet does not come along, this morning is updated later', async () => {
    const running = workout('w-nu', 22, 9, 90);
    const port = fake({ workouts: [workout('w1', 22, 7, 40), running], samples: { restingHeartRate: [rhr(22, 52)] } });
    await turnOn(port);
    expect((await getHealthConnectState()).activities.map((a) => a.externalId)).toEqual(['health-connect:w1']);
    const afterwards = fake({ workouts: [workout('w1', 22, 7, 40), running], samples: { restingHeartRate: [rhr(22, 49)] } });
    await syncHealthConnect({ port: afterwards, now: later(3) });
    expect((await getHealthConnectState()).activities.map((a) => a.externalId)).toEqual(['health-connect:w1', 'health-connect:w-nu']);
    expect((await RecoveryMetricsRepo.getAll()).find((m) => m.date === '2026-10-22')?.restingHeartRate).toBe(49);
  });

  it('turned off while the round was running: nothing is kept', async () => {
    await turnOn(fake());
    let release: (w: Workout[]) => void = () => undefined;
    const slow = fake({ workouts: () => new Promise<Workout[]>((r) => (release = r)) });
    const round = syncHealthConnect({ port: slow, now: later(4) });
    await new Promise((r) => setTimeout(r, 10));
    await disableHealthConnect();
    release([workout('w9', 22, 8, 30)]);
    expect(await round).toEqual({ status: 'off' });
    expect((await getHealthConnectState()).activities).toEqual([]);
  });
});

describe('history and planning stay as they were', () => {
  const { templates } = buildDefaultProgramData();
  const vacation: LeavePeriod = { id: 'leave-1', kind: 'no_training', startDate: '2026-10-19', endDate: '2026-10-20' };
  const trek: LeavePeriod = { id: 'leave-2', kind: 'trek', startDate: '2026-10-21', endDate: '2026-10-21', trek: { name: 'Proeftocht', terrain: 'mountain', tent: false } as LeavePeriod['trek'] };
  const trekDay: PlannedSession = { id: 'ps-trek', templateId: 'tpl_mountain_hike', scheduledDate: '2026-10-21', weekStartDate: '2026-10-19', status: 'planned', order: 0, leaveMark: { periodId: 'leave-2', role: 'placed', from: '2026-10-21' } } as PlannedSession;
  const icuLog: SessionLog = {
    id: 'log-icu',
    templateId: 'tpl_easy_run',
    type: 'cardio',
    completedDate: '2026-10-18',
    completedAt: new Date(at(18, 7).getTime() + 40 * 60_000).toISOString(),
    variant: 'custom',
    durationMinutes: 40,
    externalId: 'intervals.icu:i7',
    source: 'garmin',
  };

  it('a row in a vacation or trek goes through the ordinary proposals; the planning and the logs do not change', async () => {
    await SettingsRepo.set({ leavePeriods: [vacation, trek] });
    await PlannedSessionsRepo.put(trekDay);
    await SessionLogsRepo.put(icuLog);
    const before = { planned: await PlannedSessionsRepo.getAll(), logs: await SessionLogsRepo.getAll(), leave: (await SettingsRepo.get()).leavePeriods };

    const port = fake({
      workouts: [
        // The same run as the log from intervals.icu, started two minutes later.
        workout('dup', 18, 7, 41),
        // A walk in the holiday, and the mountain day of the trek.
        workout('v1', 20, 10, 60, 'walking'),
        workout('t1', 21, 8, 240, 'hiking'),
      ],
    });
    await enableHealthConnect({ port, now: NOW });

    expect(await PlannedSessionsRepo.getAll()).toEqual(before.planned);
    expect(await SessionLogsRepo.getAll()).toEqual(before.logs);
    expect((await SettingsRepo.get()).leavePeriods).toEqual(before.leave);

    const state = await getHealthConnectState();
    const offered = offeredActivities([], state.activities, before.logs);
    expect(offered.map((a: ExternalActivity) => a.externalId)).toEqual(['health-connect:v1', 'health-connect:t1']);
    const proposals = pendingProposals(offered, [], before.planned, templates, before.logs);
    const byId = new Map(proposals.map((p) => [p.activity.externalId, p]));
    // The proposal belongs to the planned mountain day of the trek.
    expect(byId.get('health-connect:t1')?.match?.session.id).toBe('ps-trek');
    // In the holiday nothing is planned, so it is a loose training without a planned session.
    expect(byId.get('health-connect:v1')?.match).toBeUndefined();
    expect(byId.get('health-connect:v1')?.template).toBeDefined();
  });

  it('turning off leaves the logs; the mornings only stay when they go along in the backup', async () => {
    await SessionLogsRepo.put({ ...icuLog, id: 'log-hc', externalId: 'health-connect:w1', source: 'health-connect' });
    await enableHealthConnect({ port: fake({ workouts: [workout('w2', 21, 7, 40)], samples: { restingHeartRate: [rhr(21, 50)] } }), now: NOW });
    await disableHealthConnect();
    expect((await SessionLogsRepo.getAll()).map((l) => l.id)).toEqual(['log-hc']);
    const state = await getHealthConnectState();
    expect([state.enabled, state.activities.length]).toEqual([false, 0]);
    expect((await RecoveryMetricsRepo.getAll()).map((m) => m.id)).toEqual(['health-connect:2026-10-21']);

    await SettingsRepo.set({ morningInBackup: false });
    await enableHealthConnect({ port: fake({ samples: { restingHeartRate: [rhr(21, 50)] } }), now: NOW });
    await disableHealthConnect();
    expect(await RecoveryMetricsRepo.getAll()).toEqual([]);
  });
});

describe('the mornings beside those of intervals.icu', () => {
  it('intervals.icu goes first; Health Connect fills in where intervals.icu has nothing', async () => {
    await RecoveryMetricsRepo.putAll([{ id: 'intervals.icu:2026-10-21', date: '2026-10-21', source: 'import', restingHeartRate: 46 }]);
    await enableHealthConnect({ port: fake({ samples: { restingHeartRate: [rhr(21, 50), rhr(20, 51)] } }), now: NOW });
    const list = await getRecoveryMetrics();
    expect(list.map((m) => m.id)).toEqual(['intervals.icu:2026-10-21', 'health-connect:2026-10-20', 'health-connect:2026-10-21']);
    expect(list.find((m) => m.date === '2026-10-21')?.restingHeartRate).toBe(46);
  });
});

describe('the backup', () => {
  it('the state of Health Connect does not go along; a morning from Health Connect does, as an ordinary morning', async () => {
    await enableHealthConnect({ port: fake({ workouts: [workout('w1', 21, 7, 40)], samples: { restingHeartRate: [rhr(21, 50)] } }), now: NOW });
    const envelope = await buildBackupEnvelope();
    expect(JSON.stringify(envelope)).not.toContain('"healthConnect"');
    expect(JSON.stringify(envelope)).not.toContain('health-connect:w1');
    expect((envelope.payload as { mornings?: RecoveryMetric[] }).mornings).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', restingHeartRate: 50 }]);
  });

  it('an older or damaged state on the device reads as off', () => {
    expect(migrateHealthConnectState(undefined)).toEqual({ enabled: false, granted: [], activities: [] });
    expect(migrateHealthConnectState({ enabled: 'ja', granted: ['sleep', 'weight', 'steps'], fetchedAt: 'kapot', lastError: { kind: 'onbekend', message: 'x' }, activities: [{ externalId: 'intervals.icu:i1', start: '2026-10-20T07:00:00', durationSec: 60, kind: 'run' }, null] })).toEqual({ enabled: false, granted: ['sleep', 'weight'], activities: [] });
  });
});

// Made-up weighings.
const weighing = (d: number, h: number, kg: number): HealthSample => ({ dataType: 'weight', value: kg, unit: 'kilogram', startDate: iso(d, h), endDate: iso(d, h), sourceId: 'com.example.scale' });
const fatSample = (d: number, h: number, pct: number): HealthSample => ({ dataType: 'bodyFat', value: pct, unit: 'percent', startDate: iso(d, h), endDate: iso(d, h), sourceId: 'com.example.scale' });

describe('weight from Health Connect', () => {
  it('lands in the ordinary weigh-ins with the source health-connect, the first weigh-in of the day, with fat percentage', async () => {
    const port = fake({ samples: { weight: [weighing(20, 7, 82.4), weighing(20, 21, 83.6), weighing(21, 7, 82.2), weighing(21, 8, 400)], bodyFat: [fatSample(20, 7, 18.4)] } });
    const result = await enableHealthConnect({ port, now: NOW });
    expect(result).toMatchObject({ status: 'on', sync: { status: 'ok', weights: 2 } });
    expect((await SettingsRepo.get()).weightEntries).toEqual([
      { date: '2026-10-20', kg: 82.4, source: 'health-connect', basis: 'scale', fatPct: 18.4 },
      { date: '2026-10-21', kg: 82.2, source: 'health-connect', basis: 'scale' },
    ]);
  });

  it('your own weight of the same day stays and goes first', async () => {
    await SettingsRepo.set({ weightEntries: [{ date: '2026-10-21', kg: 84, source: 'manual' }] });
    await enableHealthConnect({ port: fake({ samples: { weight: [weighing(21, 7, 82.2)] } }), now: NOW });
    expect((await SettingsRepo.get()).weightEntries).toEqual([
      { date: '2026-10-21', kg: 84, source: 'manual' },
      { date: '2026-10-21', kg: 82.2, source: 'health-connect', basis: 'scale' },
    ]);
  });

  it('a second round with the same weigh-in writes nothing new', async () => {
    const port = fake({ samples: { weight: [weighing(21, 7, 82.2)] } });
    await enableHealthConnect({ port, now: NOW });
    expect(await syncHealthConnect({ port, now: later(1), force: true })).toMatchObject({ status: 'ok', weights: 0 });
    expect((await SettingsRepo.get()).weightEntries).toHaveLength(1);
  });

  it('with "Gewicht uit Health Connect" off it is not read', async () => {
    await SettingsRepo.set({ weightFromHealthConnect: false });
    let asked = 0;
    const port = fake({
      samples: {
        weight: async () => {
          asked++;
          return [weighing(21, 7, 82.2)];
        },
      },
    });
    await enableHealthConnect({ port, now: NOW });
    expect(asked).toBe(0);
    expect((await SettingsRepo.get()).weightEntries).toBeUndefined();
  });

  it('without permission for weight: the rest comes in, weight does not', async () => {
    const port = fake({ granted: ['restingHeartRate'], askGives: ['restingHeartRate'], samples: { restingHeartRate: [rhr(21, 50)], weight: [weighing(21, 7, 82.2)] } });
    await enableHealthConnect({ port, now: NOW });
    expect((await SettingsRepo.get()).weightEntries).toBeUndefined();
    expect(await RecoveryMetricsRepo.getAll()).toHaveLength(1);
  });

  it('turned off while the round was running: no weight either', async () => {
    await enableHealthConnect({ port: fake(), now: NOW });
    const slow = fake({
      samples: {
        weight: async () => {
          await disableHealthConnect();
          return [weighing(21, 7, 82.2)];
        },
      },
    });
    expect(await syncHealthConnect({ port: slow, now: later(4), force: true })).toEqual({ status: 'off' });
    expect((await SettingsRepo.get()).weightEntries).toBeUndefined();
  });

  it('turning off leaves the weight: it is your measurement', async () => {
    await enableHealthConnect({ port: fake({ samples: { weight: [weighing(21, 7, 82.2)] } }), now: NOW });
    await disableHealthConnect();
    expect((await SettingsRepo.get()).weightEntries).toHaveLength(1);
  });

  it('the weight goes along in the backup, like every weight', async () => {
    await enableHealthConnect({ port: fake({ samples: { weight: [weighing(21, 7, 82.2)] } }), now: NOW });
    const envelope = await buildBackupEnvelope();
    expect(JSON.stringify(envelope)).toContain('"source":"health-connect","basis":"scale"');
  });

  it('ask once more: whoever already had Health Connect on can still allow the weight', async () => {
    const before: HealthKind[] = ['workouts', 'sleep'];
    const port = fake({ granted: before, askGives: before, samples: { weight: [weighing(21, 7, 82.2)] } });
    await enableHealthConnect({ port, now: NOW });
    expect(await askHealthConnectWeight({ port, now: later(1) })).toEqual({ status: 'denied' });
    const allowed = fake({ samples: { weight: [weighing(21, 7, 82.2)] } });
    expect(await askHealthConnectWeight({ port: allowed, now: later(1) })).toEqual({ status: 'ok', found: { activities: 0, mornings: 0, weight: 1 } });
    expect((await getHealthConnectState()).granted).toContain('weight');
    expect((await SettingsRepo.get()).weightEntries).toHaveLength(1);
  });
});

describe('what a round produced per kind', () => {
  it('an answer the way the scale app writes it: weight with fat percentage comes in fine', async () => {
    const port = fake({ samples: { weight: [weighing(20, 7, 82.4)], bodyFat: [fatSample(20, 7, 18.4)] } });
    await enableHealthConnect({ port, now: NOW });
    const [entry] = (await SettingsRepo.get()).weightEntries ?? [];
    expect(entry).toMatchObject({ date: '2026-10-20', kg: 82.4, source: 'health-connect', fatPct: 18.4 });
  });

  it('remembers per kind what came in, with the weight as days with a weigh-in', async () => {
    const port = fake({ workouts: [workout('w1', 21, 7, 40)], samples: { restingHeartRate: [rhr(21, 50)], weight: [weighing(20, 7, 82.4), weighing(20, 21, 83.6), weighing(21, 7, 82.2)] } });
    const result = await enableHealthConnect({ port, now: NOW });
    expect(result).toMatchObject({ status: 'on', sync: { status: 'ok', found: { activities: 1, mornings: 1, weight: 2 } } });
    expect((await getHealthConnectState()).lastRound).toEqual({ activities: 1, mornings: 1, weight: 2 });
  });

  it('a round without new weigh-ins still counts what was there', async () => {
    const port = fake({ samples: { weight: [weighing(21, 7, 82.2)] } });
    await enableHealthConnect({ port, now: NOW });
    expect(await syncHealthConnect({ port, now: later(4) })).toMatchObject({ status: 'ok', weights: 0, found: { weight: 1 } });
  });

  it('nothing found is 0, no permission is denied, switch off is off', async () => {
    await enableHealthConnect({ port: fake(), now: NOW });
    expect((await getHealthConnectState()).lastRound).toEqual({ activities: 0, mornings: 0, weight: 0 });

    const noWeight = fake({ granted: ['workouts', 'sleep'], samples: { weight: [weighing(21, 7, 82.2)] } });
    await syncHealthConnect({ port: noWeight, now: later(4) });
    expect((await getHealthConnectState()).lastRound?.weight).toBe('denied');

    await SettingsRepo.set({ weightFromHealthConnect: false });
    await syncHealthConnect({ port: fake(), now: later(8) });
    expect((await getHealthConnectState()).lastRound?.weight).toBe('off');
  });

  it('a plugin that fails halfway leaves the previous round and the weigh-ins', async () => {
    await enableHealthConnect({ port: fake({ samples: { weight: [weighing(21, 7, 82.2)] } }), now: NOW });
    const broken = fake({
      samples: {
        weight: async () => {
          throw new Error('kapot');
        },
      },
    });
    expect((await syncHealthConnect({ port: broken, now: later(4) })).status).toBe('error');
    const state = await getHealthConnectState();
    expect(state.lastRound).toEqual({ activities: 0, mornings: 0, weight: 1 });
    expect(state.lastError).toBeDefined();
    expect((await SettingsRepo.get()).weightEntries).toHaveLength(1);
  });

  it('turning off clears the lines', async () => {
    await enableHealthConnect({ port: fake(), now: NOW });
    await disableHealthConnect();
    expect((await getHealthConnectState()).lastRound).toBeUndefined();
  });

  it('an old state without the field, or with a broken field, reads without lines', () => {
    expect(migrateHealthConnectState({ enabled: true, granted: ['weight'], activities: [] }).lastRound).toBeUndefined();
    expect(migrateHealthConnectState({ enabled: true, granted: [], activities: [], lastRound: { activities: 'veel', mornings: 1, weight: 2 } }).lastRound).toBeUndefined();
    expect(migrateHealthConnectState({ enabled: true, granted: [], activities: [], lastRound: { activities: 1, mornings: 2, weight: 'denied' } }).lastRound).toEqual({ activities: 1, mornings: 2, weight: 'denied' });
  });

  it('without the Android app (browser) it stays silent', async () => {
    const web = { ...fake(), inApp: false };
    await MetaRepo.set(HEALTH_CONNECT_KEY, { enabled: true, granted: [], activities: [] });
    expect(await syncHealthConnect({ port: web, now: NOW })).toEqual({ status: 'web' });
    expect((await getHealthConnectState()).lastRound).toBeUndefined();
  });
});

// With a made-up port.
describe('weight that becomes available later', () => {
  it('permission for weight comes after a round without it: the next return to the app fetches it, not only at its next turn', async () => {
    const before: HealthKind[] = ['workouts', 'distance', 'sleep', 'restingHeartRate', 'heartRateVariability'];
    await enableHealthConnect({ port: fake({ granted: before, askGives: before, samples: { weight: [weighing(21, 7, 82.2)] } }), now: NOW });
    expect((await getHealthConnectState()).lastRound?.weight).toBe('denied');
    // Meanwhile weight is allowed in Health Connect itself; an hour later the user returns to the app.
    const allowed = fake({ samples: { weight: [weighing(21, 7, 82.2)] } });
    expect(await syncHealthConnect({ port: allowed, now: later(0.2) })).toMatchObject({ status: 'ok', weights: 1, found: { weight: 1 } });
    expect((await SettingsRepo.get()).weightEntries).toHaveLength(1);
  });

  it('without permission it stays at too early, and without a new round', async () => {
    const before: HealthKind[] = ['workouts', 'sleep'];
    await enableHealthConnect({ port: fake({ granted: before, askGives: before }), now: NOW });
    expect(await syncHealthConnect({ port: fake({ granted: before }), now: later(0.2) })).toEqual({ status: 'too-soon' });
  });

  it('a port whose granted() hangs or throws after denied: too-soon, no round keeps hanging', async () => {
    const before: HealthKind[] = ['workouts', 'sleep'];
    await enableHealthConnect({ port: fake({ granted: before, askGives: before }), now: NOW });
    const throwing = { ...fake({ granted: before }), granted: async (): Promise<HealthKind[]> => { throw new Error('kapot'); } };
    expect(await syncHealthConnect({ port: throwing, now: later(0.2) })).toEqual({ status: 'too-soon' });
    vi.useFakeTimers();
    try {
      const hanging = { ...fake({ granted: before }), granted: () => new Promise<HealthKind[]>(() => undefined) };
      const pending = syncHealthConnect({ port: hanging, now: later(0.2) });
      await vi.advanceTimersByTimeAsync(6_000);
      expect(await pending).toEqual({ status: 'too-soon' });
    } finally {
      vi.useRealTimers();
    }
    // Nothing hangs any more: a next round with an ordinary port just runs.
    expect(await syncHealthConnect({ port: fake({ granted: before }), now: later(0.2), force: true })).toMatchObject({ status: 'ok' });
  });

  it('with weight off in the settings an earlier refusal does not count', async () => {
    const before: HealthKind[] = ['workouts', 'sleep'];
    await enableHealthConnect({ port: fake({ granted: before, askGives: before }), now: NOW });
    await SettingsRepo.set({ weightFromHealthConnect: false });
    expect(await syncHealthConnect({ port: fake(), now: later(0.2) })).toEqual({ status: 'too-soon' });
  });
});
