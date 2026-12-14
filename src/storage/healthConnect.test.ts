import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HealthSample, Workout } from '@capgo/capacitor-health';
import { MetaRepo, PlannedSessionsRepo, RecoveryMetricsRepo, SessionLogsRepo, SettingsRepo, wipeAllData } from './database';
import {
  HC_FETCH_HOURS,
  HC_RETRY_MINUTES,
  HEALTH_CONNECT_KEY,
  commitHealthRound,
  disableHealthConnect,
  enableHealthConnect,
  getHealthConnectState,
  syncHealthConnect,
  askHealthConnectWeight,
} from './healthConnect';
import { migrateHealthConnectState } from './migrations';
import { clearConnection, saveConnection, setWatchUse } from './externalActivities';
import type { HealthConnectState } from './healthConnect';
import { getRecoveryMetrics } from './wellness';
import { buildBackupEnvelope } from './backupExport';
import { HEALTH_KINDS, type HealthConnectPort, type HealthKind, type HealthSampleKind } from '../integrations/healthConnect';
import { offeredActivities } from '../engine/sourcePrecedence';
import { pendingProposals, type ExternalActivity } from '../engine/activityImport';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import type { RecoveryMetric } from '../models/metrics';
import type { LeavePeriod } from '../models/leave';

// Nagemaakte trainingen, nachten en plannen, geen echte persoon. De tijden in lokale tijd, zodat de
// test in elke tijdzone hetzelfde zegt.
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

describe('Health Connect aanzetten', () => {
  it('staat standaard uit en haalt dan niets op', async () => {
    expect((await getHealthConnectState()).enabled).toBe(false);
    expect(await syncHealthConnect({ port: fake(), now: NOW })).toEqual({ status: 'off' });
  });

  it('op het web: geen vraag en geen fout, alleen de uitkomst', async () => {
    const port = { ...fake(), inApp: false };
    expect(await enableHealthConnect({ port, now: NOW })).toEqual({ status: 'web' });
    expect((await getHealthConnectState()).enabled).toBe(false);
  });

  it('niet geinstalleerd of te oud: het blijft uit en er wordt niets gevraagd', async () => {
    const missing = fake({ available: 'not-installed' });
    expect(await enableHealthConnect({ port: missing, now: NOW })).toEqual({ status: 'not-installed' });
    expect(missing.asked).toBe(0);
    expect(await enableHealthConnect({ port: fake({ available: 'needs-update' }), now: NOW })).toEqual({ status: 'needs-update' });
    expect((await getHealthConnectState()).enabled).toBe(false);
  });

  it('geweigerd: het blijft uit', async () => {
    const port = fake({ askGives: [] });
    expect(await enableHealthConnect({ port, now: NOW })).toEqual({ status: 'denied' });
    expect(port.asked).toBe(1);
    expect((await getHealthConnectState()).enabled).toBe(false);
  });

  it('toegestaan: aan, en meteen een ronde', async () => {
    const port = fake({ workouts: [workout('w1', 21, 7, 40)], samples: { restingHeartRate: [rhr(21, 50)] } });
    const result = await enableHealthConnect({ port, now: NOW });
    expect(result).toMatchObject({ status: 'on', sync: { status: 'ok', activities: 1, mornings: 1 } });
    const state = await getHealthConnectState();
    expect(state.enabled).toBe(true);
    expect(state.activities.map((a) => [a.externalId, a.source])).toEqual([['health-connect:w1', 'health-connect']]);
    expect(await RecoveryMetricsRepo.getAll()).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', restingHeartRate: 50 }]);
  });
});

describe('een ronde', () => {
  async function turnOn(port: HealthConnectPort) {
    await enableHealthConnect({ port, now: NOW });
  }

  it('hoogstens eens per paar uur, tenzij je zelf vraagt', async () => {
    const port = fake({ workouts: [workout('w1', 21, 7, 40)] });
    await turnOn(port);
    expect(await syncHealthConnect({ port, now: later(1) })).toEqual({ status: 'too-soon' });
    expect(await syncHealthConnect({ port, now: later(1), force: true })).toMatchObject({ status: 'ok' });
    expect(await syncHealthConnect({ port, now: later(1 + HC_FETCH_HOURS) })).toMatchObject({ status: 'ok' });
  });

  it('een fout halverwege: alles of niets, wat er stond blijft staan', async () => {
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

  it('de transactie zelf: gaat een rij mis, dan blijven ook de stand en de andere rijen weg', async () => {
    const good: RecoveryMetric = { id: 'health-connect:2026-10-20', date: '2026-10-20', source: 'health-connect', hrv: 50 };
    const bad = { id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', hrv: () => 1 } as unknown as RecoveryMetric;
    const state = migrateHealthConnectState({ enabled: true, granted: ['sleep'] });
    await expect(commitHealthRound(() => state, [good, bad])).rejects.toBeTruthy();
    expect(await RecoveryMetricsRepo.getAll()).toEqual([]);
    expect(await MetaRepo.get(HEALTH_CONNECT_KEY)).toBeUndefined();
  });

  it('de transactie leest de stand zelf: staat hij uit, dan wordt er niets geschreven', async () => {
    const good: RecoveryMetric = { id: 'health-connect:2026-10-20', date: '2026-10-20', source: 'health-connect', hrv: 50 };
    const onlyWhenOn = (s: HealthConnectState) => (s.enabled ? { ...s, fetchedAt: NOW.toISOString() } : undefined);
    expect(await commitHealthRound(onlyWhenOn, [good])).toBe(false);
    expect(await RecoveryMetricsRepo.getAll()).toEqual([]);
    await MetaRepo.set(HEALTH_CONNECT_KEY, { enabled: true, granted: ['hrv'], activities: [] });
    expect(await commitHealthRound(onlyWhenOn, [good])).toBe(true);
    expect(await RecoveryMetricsRepo.getAll()).toEqual([good]);
  });

  it('een fout terwijl hij net is uitgezet: ook de foutregel wordt niet bewaard', async () => {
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

  it('met force na een lopende ronde komt er nog een eigen ronde', async () => {
    await turnOn(fake({ workouts: [workout('w1', 21, 7, 40)] }));
    let release: (w: Workout[]) => void = () => undefined;
    const slow = fake({ workouts: () => new Promise<Workout[]>((r) => (release = r)) });
    const first = syncHealthConnect({ port: slow, now: later(4) });
    const second = syncHealthConnect({ port: fake({ workouts: [workout('w2', 22, 7, 30)] }), now: later(4), force: true });
    // Zonder force krijg je gewoon de lopende ronde.
    expect(syncHealthConnect({ port: fake(), now: later(4) })).toBe(second);
    await new Promise((r) => setTimeout(r, 20));
    release([workout('w9', 22, 8, 30)]);
    expect(await first).toMatchObject({ status: 'ok' });
    expect(await second).toMatchObject({ status: 'ok' });
    expect((await getHealthConnectState()).activities.map((a) => a.externalId)).toEqual(['health-connect:w2']);
  });

  it('de keuzes slaap, rusthartslag en HRV gelden ook voor Health Connect', async () => {
    await setWatchUse({ restingHeartRate: false });
    const hrv: HealthSample = { dataType: 'heartRateVariability', value: 60, unit: 'millisecond', startDate: iso(21, 6), endDate: iso(21, 6) };
    await enableHealthConnect({ port: fake({ samples: { restingHeartRate: [rhr(21, 50), rhr(20, 51)], heartRateVariability: [hrv] } }), now: NOW });
    expect(await RecoveryMetricsRepo.getAll()).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', hrv: 60 }]);
    // Weer aan en dan een kind uit: wat er al stond gaat ook weg.
    await setWatchUse({ restingHeartRate: true });
    await syncHealthConnect({ port: fake({ samples: { restingHeartRate: [rhr(21, 50)], heartRateVariability: [hrv] } }), now: later(4), force: true });
    await setWatchUse({ hrv: false });
    expect(await RecoveryMetricsRepo.getAll()).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', restingHeartRate: 50 }]);
  });

  // Eén ochtend per dag (docs/beslissingen/2026-11-20-ochtend-dubbel.md en -ochtend-zonder-bron.md).
  describe('een ochtend zonder bron uit een oude back-up', () => {
    const covered: RecoveryMetric = { id: 'import:2026-10-21', date: '2026-10-21', source: 'import', restingHeartRate: 58 };
    const extra: RecoveryMetric = { id: 'import:2026-10-20', date: '2026-10-20', source: 'import', restingHeartRate: 57, hrv: 66 };
    const alone: RecoveryMetric = { id: 'import:2026-10-19', date: '2026-10-19', source: 'import', sleepMinutes: 300 };
    const ids = async () => (await RecoveryMetricsRepo.getAll()).map((m) => m.id).sort();
    const giving = () => fake({ samples: { restingHeartRate: [rhr(21, 50), rhr(20, 51)] } });

    it('een geslaagde ronde ruimt alleen de gedekte op', async () => {
      await turnOn(fake());
      await RecoveryMetricsRepo.putAll([covered, extra, alone]);
      expect(await syncHealthConnect({ port: giving(), now: later(4), force: true })).toMatchObject({ status: 'ok', mornings: 2 });
      // 21 oktober is gedekt; 20 oktober heeft een HRV die Health Connect niet gaf; 19 oktober staat alleen.
      expect(await ids()).toEqual(['health-connect:2026-10-20', 'health-connect:2026-10-21', 'import:2026-10-19', 'import:2026-10-20']);
      expect((await RecoveryMetricsRepo.getAll()).find((m) => m.id === extra.id)).toEqual(extra);
    });

    it('een mislukte ronde laat alles staan', async () => {
      await turnOn(giving());
      await RecoveryMetricsRepo.putAll([covered, extra, alone]);
      const before = await RecoveryMetricsRepo.getAll();
      const broken = fake({ samples: { restingHeartRate: async () => { throw new Error('Health Connect antwoordt niet'); } } });
      expect(await syncHealthConnect({ port: broken, now: later(4), force: true })).toMatchObject({ status: 'error' });
      expect(await RecoveryMetricsRepo.getAll()).toEqual(before);
    });

    it('een ronde terwijl Health Connect uit staat laat alles staan', async () => {
      await RecoveryMetricsRepo.putAll([covered, extra, alone, { id: 'manual:2026-10-21', date: '2026-10-21', source: 'manual', restingHeartRate: 49 }]);
      const before = await RecoveryMetricsRepo.getAll();
      expect(await syncHealthConnect({ port: giving(), now: later(4), force: true })).toEqual({ status: 'off' });
      expect(await RecoveryMetricsRepo.getAll()).toEqual(before);
    });

    it('intervals.icu ontkoppelen met Health Connect aan en "Ochtendgetallen in back-up" uit laat hem staan', async () => {
      await SettingsRepo.set({ morningInBackup: false });
      await turnOn(fake({ samples: { restingHeartRate: [rhr(18, 52)] } }));
      await saveConnection({ athleteId: 'i12345', apiKey: 'nagemaakte-sleutel-0123' });
      await RecoveryMetricsRepo.putAll([extra, alone, { id: 'intervals.icu:2026-10-20', date: '2026-10-20', source: 'import', restingHeartRate: 50, hrv: 60 }]);
      await clearConnection();
      expect(await ids()).toEqual(['health-connect:2026-10-18', 'import:2026-10-19', 'import:2026-10-20']);
      expect((await RecoveryMetricsRepo.getAll()).find((m) => m.id === extra.id)).toEqual(extra);
      // Ook de volgende ronde van Health Connect, die deze dagen niet geeft, haalt hem niet weg.
      await syncHealthConnect({ port: fake({ samples: { restingHeartRate: [rhr(18, 52)] } }), now: later(4), force: true });
      expect(await ids()).toEqual(['health-connect:2026-10-18', 'import:2026-10-19', 'import:2026-10-20']);
    });
  });

  it('een koppeling die verlopen is (alles ingetrokken): een zichtbare fout, de stand blijft aan en niets verdwijnt', async () => {
    await turnOn(fake({ workouts: [workout('w1', 21, 7, 40)] }));
    const result = await syncHealthConnect({ port: fake({ granted: [] }), now: later(4) });
    expect(result).toMatchObject({ status: 'error', kind: 'denied' });
    expect(result.status === 'error' && result.message).toMatch(/Geen toegang meer tot Health Connect/);
    const state = await getHealthConnectState();
    expect(state.enabled).toBe(true);
    expect(state.activities).toHaveLength(1);
  });

  it('tijdelijk kapot: na een half uur opnieuw, en dan gewoon weer', async () => {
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

  it('een time-out: een fout met een zin, en een antwoord dat later toch komt schrijft niets', async () => {
    await turnOn(fake({ workouts: [workout('w1', 21, 7, 40)] }));
    let release: (w: Workout[]) => void = () => undefined;
    const slow = fake({ workouts: () => new Promise<Workout[]>((r) => (release = r)) });
    const result = await syncHealthConnect({ port: slow, now: later(4), roundMs: 30 });
    expect(result).toMatchObject({ status: 'error', kind: 'timeout' });
    release([workout('w9', 22, 8, 30)]);
    await new Promise((r) => setTimeout(r, 20));
    expect((await getHealthConnectState()).activities.map((a) => a.externalId)).toEqual(['health-connect:w1']);
  });

  it('de dag zelf: een training die nog niet voorbij is komt niet mee, de ochtend van vandaag wordt later bijgewerkt', async () => {
    const running = workout('w-nu', 22, 9, 90);
    const port = fake({ workouts: [workout('w1', 22, 7, 40), running], samples: { restingHeartRate: [rhr(22, 52)] } });
    await turnOn(port);
    expect((await getHealthConnectState()).activities.map((a) => a.externalId)).toEqual(['health-connect:w1']);
    const afterwards = fake({ workouts: [workout('w1', 22, 7, 40), running], samples: { restingHeartRate: [rhr(22, 49)] } });
    await syncHealthConnect({ port: afterwards, now: later(HC_FETCH_HOURS) });
    expect((await getHealthConnectState()).activities.map((a) => a.externalId)).toEqual(['health-connect:w1', 'health-connect:w-nu']);
    expect((await RecoveryMetricsRepo.getAll()).find((m) => m.date === '2026-10-22')?.restingHeartRate).toBe(49);
  });

  it('uitgezet terwijl de ronde liep: er wordt niets bewaard', async () => {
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

describe('historie en planning blijven zoals ze waren', () => {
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

  it('een rij in een vakantie of tocht loopt via de gewone voorstellen; de planning en de logs veranderen niet', async () => {
    await SettingsRepo.set({ leavePeriods: [vacation, trek] });
    await PlannedSessionsRepo.put(trekDay);
    await SessionLogsRepo.put(icuLog);
    const before = { planned: await PlannedSessionsRepo.getAll(), logs: await SessionLogsRepo.getAll(), leave: (await SettingsRepo.get()).leavePeriods };

    const port = fake({
      workouts: [
        // Dezelfde loop als het log uit intervals.icu, twee minuten later begonnen.
        workout('dup', 18, 7, 41),
        // Een wandeling in de vakantie, en de bergtocht van de tocht.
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
    // De tochtdag: het voorstel hoort bij de geplande bergtocht van de tocht.
    expect(byId.get('health-connect:t1')?.match?.session.id).toBe('ps-trek');
    // De vakantie: niets gepland, dus een losse training zonder geplande sessie.
    expect(byId.get('health-connect:v1')?.match).toBeUndefined();
    expect(byId.get('health-connect:v1')?.template).toBeDefined();
  });

  it('uitzetten laat de logs staan; de ochtenden blijven alleen als ze in de back-up meegaan', async () => {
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

describe('de ochtenden naast die van intervals.icu', () => {
  it('intervals.icu gaat voor; Health Connect vult aan waar intervals.icu niets heeft', async () => {
    await RecoveryMetricsRepo.putAll([{ id: 'intervals.icu:2026-10-21', date: '2026-10-21', source: 'import', restingHeartRate: 46 }]);
    await enableHealthConnect({ port: fake({ samples: { restingHeartRate: [rhr(21, 50), rhr(20, 51)] } }), now: NOW });
    const list = await getRecoveryMetrics();
    expect(list.map((m) => m.id)).toEqual(['intervals.icu:2026-10-21', 'health-connect:2026-10-20', 'health-connect:2026-10-21']);
    expect(list.find((m) => m.date === '2026-10-21')?.restingHeartRate).toBe(46);
  });
});

describe('de back-up', () => {
  it('de stand van Health Connect gaat niet mee; een ochtend van Health Connect wel, als gewone ochtend', async () => {
    await enableHealthConnect({ port: fake({ workouts: [workout('w1', 21, 7, 40)], samples: { restingHeartRate: [rhr(21, 50)] } }), now: NOW });
    const envelope = await buildBackupEnvelope();
    expect(JSON.stringify(envelope)).not.toContain('"healthConnect"');
    expect(JSON.stringify(envelope)).not.toContain('health-connect:w1');
    expect((envelope.payload as { mornings?: RecoveryMetric[] }).mornings).toEqual([{ id: 'health-connect:2026-10-21', date: '2026-10-21', source: 'health-connect', restingHeartRate: 50 }]);
  });

  it('een oudere of beschadigde stand op het toestel leest als uit', () => {
    expect(migrateHealthConnectState(undefined)).toEqual({ enabled: false, granted: [], activities: [] });
    expect(migrateHealthConnectState({ enabled: 'ja', granted: ['sleep', 'weight', 'steps'], fetchedAt: 'kapot', lastError: { kind: 'onbekend', message: 'x' }, activities: [{ externalId: 'intervals.icu:i1', start: '2026-10-20T07:00:00', durationSec: 60, kind: 'run' }, null] })).toEqual({ enabled: false, granted: ['sleep', 'weight'], activities: [] });
  });
});

// Nagemaakte wegingen (docs/beslissingen/2026-11-04-gewicht-uit-health-connect.md).
const weighing = (d: number, h: number, kg: number): HealthSample => ({ dataType: 'weight', value: kg, unit: 'kilogram', startDate: iso(d, h), endDate: iso(d, h), sourceId: 'com.example.scale' });
const fatSample = (d: number, h: number, pct: number): HealthSample => ({ dataType: 'bodyFat', value: pct, unit: 'percent', startDate: iso(d, h), endDate: iso(d, h), sourceId: 'com.example.scale' });

describe('gewicht uit Health Connect', () => {
  it('komt in de gewone wegingen met de bron health-connect, de eerste weging van de dag, met vetpercentage', async () => {
    const port = fake({ samples: { weight: [weighing(20, 7, 82.4), weighing(20, 21, 83.6), weighing(21, 7, 82.2), weighing(21, 8, 400)], bodyFat: [fatSample(20, 7, 18.4)] } });
    const result = await enableHealthConnect({ port, now: NOW });
    expect(result).toMatchObject({ status: 'on', sync: { status: 'ok', weights: 2 } });
    expect((await SettingsRepo.get()).weightEntries).toEqual([
      { date: '2026-10-20', kg: 82.4, source: 'health-connect', basis: 'scale', fatPct: 18.4 },
      { date: '2026-10-21', kg: 82.2, source: 'health-connect', basis: 'scale' },
    ]);
  });

  it('een eigen gewicht van dezelfde dag blijft staan en gaat voor', async () => {
    await SettingsRepo.set({ weightEntries: [{ date: '2026-10-21', kg: 84, source: 'manual' }] });
    await enableHealthConnect({ port: fake({ samples: { weight: [weighing(21, 7, 82.2)] } }), now: NOW });
    expect((await SettingsRepo.get()).weightEntries).toEqual([
      { date: '2026-10-21', kg: 84, source: 'manual' },
      { date: '2026-10-21', kg: 82.2, source: 'health-connect', basis: 'scale' },
    ]);
  });

  it('een tweede ronde met dezelfde weging schrijft niets nieuws', async () => {
    const port = fake({ samples: { weight: [weighing(21, 7, 82.2)] } });
    await enableHealthConnect({ port, now: NOW });
    expect(await syncHealthConnect({ port, now: later(1), force: true })).toMatchObject({ status: 'ok', weights: 0 });
    expect((await SettingsRepo.get()).weightEntries).toHaveLength(1);
  });

  it('met "Gewicht uit Health Connect" uit wordt het niet gelezen', async () => {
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

  it('zonder toestemming voor gewicht: de rest komt binnen, gewicht niet', async () => {
    const port = fake({ granted: ['restingHeartRate'], askGives: ['restingHeartRate'], samples: { restingHeartRate: [rhr(21, 50)], weight: [weighing(21, 7, 82.2)] } });
    await enableHealthConnect({ port, now: NOW });
    expect((await SettingsRepo.get()).weightEntries).toBeUndefined();
    expect(await RecoveryMetricsRepo.getAll()).toHaveLength(1);
  });

  it('uitgezet terwijl de ronde liep: ook geen gewicht', async () => {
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

  it('uitzetten laat het gewicht staan: het is jouw meting', async () => {
    await enableHealthConnect({ port: fake({ samples: { weight: [weighing(21, 7, 82.2)] } }), now: NOW });
    await disableHealthConnect();
    expect((await SettingsRepo.get()).weightEntries).toHaveLength(1);
  });

  it('het gewicht gaat mee in de back-up, zoals elk gewicht', async () => {
    await enableHealthConnect({ port: fake({ samples: { weight: [weighing(21, 7, 82.2)] } }), now: NOW });
    const envelope = await buildBackupEnvelope();
    expect(JSON.stringify(envelope)).toContain('"source":"health-connect","basis":"scale"');
  });

  it('nog eens vragen: wie Health Connect al aan had, kan het gewicht alsnog toestaan', async () => {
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

describe('wat een ronde per soort opleverde', () => {
  it('een antwoord zoals de weegschaalapp het schrijft: gewicht met vetpercentage komt goed binnen', async () => {
    const port = fake({ samples: { weight: [weighing(20, 7, 82.4)], bodyFat: [fatSample(20, 7, 18.4)] } });
    await enableHealthConnect({ port, now: NOW });
    const [entry] = (await SettingsRepo.get()).weightEntries ?? [];
    expect(entry).toMatchObject({ date: '2026-10-20', kg: 82.4, source: 'health-connect', fatPct: 18.4 });
  });

  it('onthoudt per soort wat er binnenkwam, met het gewicht als dagen met een weging', async () => {
    const port = fake({ workouts: [workout('w1', 21, 7, 40)], samples: { restingHeartRate: [rhr(21, 50)], weight: [weighing(20, 7, 82.4), weighing(20, 21, 83.6), weighing(21, 7, 82.2)] } });
    const result = await enableHealthConnect({ port, now: NOW });
    expect(result).toMatchObject({ status: 'on', sync: { status: 'ok', found: { activities: 1, mornings: 1, weight: 2 } } });
    expect((await getHealthConnectState()).lastRound).toEqual({ activities: 1, mornings: 1, weight: 2 });
  });

  it('een ronde zonder nieuwe wegingen telt toch wat er stond', async () => {
    const port = fake({ samples: { weight: [weighing(21, 7, 82.2)] } });
    await enableHealthConnect({ port, now: NOW });
    expect(await syncHealthConnect({ port, now: later(4) })).toMatchObject({ status: 'ok', weights: 0, found: { weight: 1 } });
  });

  it('niets gevonden is 0, geen toestemming is denied, schakelaar uit is off', async () => {
    await enableHealthConnect({ port: fake(), now: NOW });
    expect((await getHealthConnectState()).lastRound).toEqual({ activities: 0, mornings: 0, weight: 0 });

    const noWeight = fake({ granted: ['workouts', 'sleep'], samples: { weight: [weighing(21, 7, 82.2)] } });
    await syncHealthConnect({ port: noWeight, now: later(4) });
    expect((await getHealthConnectState()).lastRound?.weight).toBe('denied');

    await SettingsRepo.set({ weightFromHealthConnect: false });
    await syncHealthConnect({ port: fake(), now: later(8) });
    expect((await getHealthConnectState()).lastRound?.weight).toBe('off');
  });

  it('een plugin die halverwege faalt laat de vorige ronde en de wegingen staan', async () => {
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

  it('uitzetten wist de regels', async () => {
    await enableHealthConnect({ port: fake(), now: NOW });
    await disableHealthConnect();
    expect((await getHealthConnectState()).lastRound).toBeUndefined();
  });

  it('een oude stand zonder het veld, of met een kapot veld, leest zonder regels', () => {
    expect(migrateHealthConnectState({ enabled: true, granted: ['weight'], activities: [] }).lastRound).toBeUndefined();
    expect(migrateHealthConnectState({ enabled: true, granted: [], activities: [], lastRound: { activities: 'veel', mornings: 1, weight: 2 } }).lastRound).toBeUndefined();
    expect(migrateHealthConnectState({ enabled: true, granted: [], activities: [], lastRound: { activities: 1, mornings: 2, weight: 'denied' } }).lastRound).toEqual({ activities: 1, mornings: 2, weight: 'denied' });
  });

  it('zonder de Android-app (browser) blijft het stil', async () => {
    const web = { ...fake(), inApp: false };
    await MetaRepo.set(HEALTH_CONNECT_KEY, { enabled: true, granted: [], activities: [] });
    expect(await syncHealthConnect({ port: web, now: NOW })).toEqual({ status: 'web' });
    expect((await getHealthConnectState()).lastRound).toBeUndefined();
  });
});

// I-444: het gewicht uit Health Connect kwam pas na uit en aan zetten. Naspelen met een nagemaakte poort.
describe('gewicht dat later beschikbaar komt (I-444)', () => {
  it('toestemming voor gewicht komt na een ronde zonder: de volgende keer terug in de app haalt het op, niet pas na drie uur', async () => {
    const before: HealthKind[] = ['workouts', 'distance', 'sleep', 'restingHeartRate', 'heartRateVariability'];
    await enableHealthConnect({ port: fake({ granted: before, askGives: before, samples: { weight: [weighing(21, 7, 82.2)] } }), now: NOW });
    expect((await getHealthConnectState()).lastRound?.weight).toBe('denied');
    // Intussen sta je gewicht toe in Health Connect zelf; een uur later kom je terug in de app.
    const allowed = fake({ samples: { weight: [weighing(21, 7, 82.2)] } });
    expect(await syncHealthConnect({ port: allowed, now: later(1) })).toMatchObject({ status: 'ok', weights: 1, found: { weight: 1 } });
    expect((await SettingsRepo.get()).weightEntries).toHaveLength(1);
  });

  it('zonder toestemming blijft het bij te vroeg, en zonder nieuwe ronde', async () => {
    const before: HealthKind[] = ['workouts', 'sleep'];
    await enableHealthConnect({ port: fake({ granted: before, askGives: before }), now: NOW });
    expect(await syncHealthConnect({ port: fake({ granted: before }), now: later(1) })).toEqual({ status: 'too-soon' });
  });

  it('een poort waarvan granted() hangt of gooit na denied: too-soon, geen ronde blijft hangen', async () => {
    const before: HealthKind[] = ['workouts', 'sleep'];
    await enableHealthConnect({ port: fake({ granted: before, askGives: before }), now: NOW });
    const throwing = { ...fake({ granted: before }), granted: async (): Promise<HealthKind[]> => { throw new Error('kapot'); } };
    expect(await syncHealthConnect({ port: throwing, now: later(1) })).toEqual({ status: 'too-soon' });
    vi.useFakeTimers();
    try {
      const hanging = { ...fake({ granted: before }), granted: () => new Promise<HealthKind[]>(() => undefined) };
      const pending = syncHealthConnect({ port: hanging, now: later(1) });
      await vi.advanceTimersByTimeAsync(6_000);
      expect(await pending).toEqual({ status: 'too-soon' });
    } finally {
      vi.useRealTimers();
    }
    // Er hangt niets meer: een volgende ronde met een gewone poort loopt gewoon.
    expect(await syncHealthConnect({ port: fake({ granted: before }), now: later(1), force: true })).toMatchObject({ status: 'ok' });
  });

  it('met gewicht uit in de instellingen telt een eerdere weigering niet', async () => {
    const before: HealthKind[] = ['workouts', 'sleep'];
    await enableHealthConnect({ port: fake({ granted: before, askGives: before }), now: NOW });
    await SettingsRepo.set({ weightFromHealthConnect: false });
    expect(await syncHealthConnect({ port: fake(), now: later(1) })).toEqual({ status: 'too-soon' });
  });
});
