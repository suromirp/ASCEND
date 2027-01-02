import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ActivityStreamsRepo, SessionLogsRepo, SettingsRepo, wipeAllData } from '../core/database';
import { saveConnection, setWatchUse } from '../integrations/externalActivities';
import { attachActivityDetail, attachDetailToStoredLog, forgetFailures, wantsDetail } from './activityDetail';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel, parseBackupText } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { CURRENT_BACKUP_SCHEMA_VERSION } from '../integrations/backupTypes';
import { migrateActivityDetail, migrateLogDetail } from '../core/migrations';
import { buildActivityDetail } from '../../engine/history/activityDetail';
import { grantRouteConsent } from '../route/routeProposal';
import { asProviderAnswer, makeStreams } from '../../test/fixtures/runStreams';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import type { ActivityDetail } from '../../models/activityDetail';
import { FIT_START, fitFile, fitMessage, type RawField } from '../../test/fitTestKit';
import type { SessionLog } from '../../models/training';
import { addDays, todayISO } from '../../utils/dates';

const asFetch = (f: unknown) => f as unknown as typeof fetch;
const day = addDays(todayISO(), -2);

const ACTIVITY: ExternalActivity = {
  externalId: 'intervals.icu:i4711',
  source: 'garmin',
  start: `${day}T08:12:03`,
  kind: 'run',
  durationSec: 2400,
  distanceM: 6600,
  elevationGainM: 12,
  treadmill: false,
  streamsAvailable: ['time', 'distance', 'heartRate', 'speed', 'altitude', 'cadence', 'position'],
};

function logFor(activity: ExternalActivity, extra: Partial<SessionLog> = {}): SessionLog {
  return {
    id: 'log_1',
    templateId: 'tpl_easy_run',
    type: 'cardio',
    sport: 'running',
    completedDate: day,
    completedAt: `${day}T08:52:03.000Z`,
    variant: 'custom',
    durationMinutes: 40,
    externalId: activity.externalId,
    source: 'garmin',
    ...extra,
  };
}

const streams = makeStreams({ minutes: 40, pace: 360, hr: 145, cadence: 86, start: { lat: 52.37, lon: 4.9 } });

const WEATHER = {
  hourly: {
    time: [`${day}T08:00`, `${day}T09:00`],
    temperature_2m: [10, 12],
    apparent_temperature: [8, 11],
    relative_humidity_2m: [85, 80],
    precipitation: [0, 0],
    wind_speed_10m: [12, 14],
    wind_gusts_10m: [20, 24],
  },
};

function requests() {
  return vi.fn(async (url: string) => {
    if (String(url).includes('open-meteo')) return new Response(JSON.stringify(WEATHER), { status: 200 });
    return new Response(JSON.stringify(asProviderAnswer(streams)), { status: 200 });
  });
}
const count = (f: ReturnType<typeof requests>, part: string) => f.mock.calls.filter((c) => String(c[0]).includes(part)).length;

describe('which activities get a profile', () => {
  it('a run or tocht with series that ASCEND uses, not a ride or strength or one without series', () => {
    expect(wantsDetail(ACTIVITY)).toBe(true);
    expect(wantsDetail({ ...ACTIVITY, kind: 'hike' })).toBe(true);
    expect(wantsDetail({ ...ACTIVITY, kind: 'ride' })).toBe(false);
    expect(wantsDetail({ ...ACTIVITY, kind: 'strength' })).toBe(false);
    expect(wantsDetail({ ...ACTIVITY, streamsAvailable: [] })).toBe(false);
    expect(wantsDetail({ ...ACTIVITY, streamsAvailable: undefined })).toBe(false);
  });
});

describe('fetching the profile after the save', () => {
  beforeEach(async () => {
    await wipeAllData();
    await saveConnection({ athleteId: 'i12345', apiKey: 'geheime-sleutel-0123' });
    await SessionLogsRepo.put(logFor(ACTIVITY));
  });

  it('keeps no loose series when the log was taken away while the series were on their way', async () => {
    // Undoing the fetch of older runs (undoOldRuns) while the series are on their way.
    const f = vi.fn(async (url: string) => {
      if (String(url).includes('open-meteo')) return new Response(JSON.stringify(WEATHER), { status: 200 });
      await SessionLogsRepo.delete('log_1');
      return new Response(JSON.stringify(asProviderAnswer(streams)), { status: 200 });
    });
    await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(f) });
    expect(count(f, '/streams.json')).toBe(1);
    expect(await ActivityStreamsRepo.get('log_1')).toBeUndefined();
    expect(await SessionLogsRepo.getAll()).toEqual([]);
  });

  it('makes one request for the series and one for the weather, and keeps a profile of 48 pieces', async () => {
    const f = requests();
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(f) })).toBe('attached');
    expect(count(f, '/streams.json')).toBe(1);
    expect(count(f, 'open-meteo')).toBe(1);
    // The weather lookup only knows a place rounded to two decimals.
    const weatherUrl = String(f.mock.calls.find((c) => String(c[0]).includes('open-meteo'))![0]);
    expect(weatherUrl).toContain('latitude=52.37');
    expect(weatherUrl).toContain('longitude=4.9');

    const log = (await SessionLogsRepo.getAll())[0];
    expect(log.detail?.slices).toHaveLength(48);
    expect(log.detail?.conditions).toMatchObject({ source: 'lookup', tempC: 10 });
    // The log is otherwise exactly as it was.
    expect({ ...log, detail: undefined, runDetail: undefined, hrTime: undefined }).toEqual({ ...logFor(ACTIVITY), detail: undefined, runDetail: undefined, hrTime: undefined });
    expect(log.hrTime?.bins).toEqual([[145, 2400]]);
    // No track in the profile, and no key.
    const text = JSON.stringify(log.detail);
    expect(text).not.toContain('52.37');
    expect(text).not.toContain('geheime');
  });

  it('lays the elevation map along the track and saves only the calibration pair, without the track', async () => {
    await grantRouteConsent();
    const f = requests();
    const asked: number[] = [];
    const heights = vi.fn(async (points: { lat: number; lon: number }[]) => {
      asked.push(points.length);
      return { ok: true as const, points: points.map((p, i) => ({ ...p, ele: 5 + (i % 40 < 20 ? i % 40 : 40 - (i % 40)) })), height: { source: 'mapterhorn' as const, kind: 'lidar' as const } };
    });
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(f), heights })).toBe('attached');
    expect(heights).toHaveBeenCalledTimes(1);
    const log = (await SessionLogsRepo.getAll())[0];
    expect(log.heightCheck).toMatchObject({ version: 1, source: 'mapterhorn', kind: 'lidar', watchGainM: 12 });
    expect(log.heightCheck!.modelGainM).toBeGreaterThan(100);
    expect(log.heightCheck!.line).toHaveLength(log.runDetail!.line.n);
    // Without builtAt: that time comes from the real clock and can hold 52.3 by chance.
    expect(JSON.stringify({ ...log.heightCheck, builtAt: undefined })).not.toContain('52.3');
    // A second time asks for nothing more.
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(requests()), heights })).toBe('skipped');
    expect(heights).toHaveBeenCalledTimes(1);
  });

  it('without yes to the first route question no tiles go out', async () => {
    const heights = vi.fn();
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(requests()), heights })).toBe('attached');
    expect(heights).not.toHaveBeenCalled();
    expect((await SessionLogsRepo.getAll())[0].heightCheck).toBeUndefined();
  });

  it('with Hoogte ijken on Uit no tiles go out', async () => {
    await grantRouteConsent();
    await SettingsRepo.set({ routeHeightCheck: 'off' });
    const heights = vi.fn();
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(requests()), heights })).toBe('attached');
    expect(heights).not.toHaveBeenCalled();
    expect((await SessionLogsRepo.getAll())[0].heightCheck).toBeUndefined();
  });

  it('a second time does nothing: the log already has its profile', async () => {
    const f = requests();
    await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(f) });
    const g = requests();
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(g) })).toBe('skipped');
    expect(g).not.toHaveBeenCalled();
  });

  it('without the weather switch it makes no weather request, and keeps the profile', async () => {
    await SettingsRepo.set({ runInsight: { weather: false } });
    const f = requests();
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(f) })).toBe('attached');
    expect(count(f, 'open-meteo')).toBe(0);
    expect((await SessionLogsRepo.getAll())[0].detail?.conditions).toBeUndefined();
  });

  it('on a treadmill there is no weather to look up', async () => {
    const treadmill = { ...ACTIVITY, treadmill: true };
    const f = requests();
    expect(await attachActivityDetail(treadmill, { fetchImpl: asFetch(f) })).toBe('attached');
    expect(count(f, 'open-meteo')).toBe(0);
  });

  it('a weather failure does not cost the profile', async () => {
    const f = vi.fn(async (url: string) => (String(url).includes('open-meteo') ? new Response('{}', { status: 500 }) : new Response(JSON.stringify(asProviderAnswer(streams)), { status: 200 })));
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(f) })).toBe('attached');
    expect((await SessionLogsRepo.getAll())[0].detail?.conditions).toBeUndefined();
  });

  it('a failing request leaves the log as it was', async () => {
    const f = vi.fn(async () => new Response('{}', { status: 500 }));
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(f) })).toBe('failed');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(logFor(ACTIVITY));
  });

  it('with the details switch off nothing is requested', async () => {
    await setWatchUse({ details: false });
    const f = requests();
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(f) })).toBe('skipped');
    expect(f).not.toHaveBeenCalled();
    await setWatchUse({ details: true, activities: false });
    expect(await attachActivityDetail(ACTIVITY, { fetchImpl: asFetch(f) })).toBe('skipped');
    expect(f).not.toHaveBeenCalled();
  });

  it('without a log of that activity there is nothing to attach to', async () => {
    const f = requests();
    expect(await attachActivityDetail({ ...ACTIVITY, externalId: 'intervals.icu:i9' }, { fetchImpl: asFetch(f) })).toBe('skipped');
    expect(f).not.toHaveBeenCalled();
  });
});

describe('the profile never writes back an older copy of the log', () => {
  const detail = buildActivityDetail(streams, { source: 'garmin' })!;
  beforeEach(async () => {
    await wipeAllData();
  });

  it('a feeling given while the series were on their way stays', async () => {
    await SessionLogsRepo.put(logFor(ACTIVITY));
    // Another writer between the fetch and the attach (the feeling in the completion moment).
    const stored = (await SessionLogsRepo.getAll())[0];
    await SessionLogsRepo.put({ ...stored, subjectiveFeel: 'better' });
    expect(await attachDetailToStoredLog(stored.id, detail)).toBe(true);
    const after = (await SessionLogsRepo.getAll())[0];
    expect(after.subjectiveFeel).toBe('better');
    expect(after.detail).toBeTruthy();
  });

  it('a log that already has a profile, or is gone, is left alone', async () => {
    await SessionLogsRepo.put(logFor(ACTIVITY, { detail }));
    expect(await attachDetailToStoredLog('log_1', detail)).toBe(false);
    expect(await attachDetailToStoredLog('log_nope', detail)).toBe(false);
  });
});

describe('the profile in a backup', () => {
  const detail = buildActivityDetail(streams, { source: 'garmin', conditions: { tempC: 11, source: 'lookup' } })!;

  async function importEnvelope(payload: unknown) {
    const backup = normalizeBackupToCurrentModel(payload);
    const selections = { ...defaultActionsForMode('full_restore'), app_settings: 'replace' as const };
    const policy = defaultPlanPolicyForMode('full_restore');
    const preview = await buildImportPreview(backup, selections, policy);
    const snapshot = await createPreImportSnapshot();
    const plan = createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
    await applyImportPlan(backup, plan);
  }

  beforeEach(async () => {
    await wipeAllData();
  });

  it('travels with the log; the profile did not raise the backup schema (8 since the lean back-up)', async () => {
    await SessionLogsRepo.put(logFor(ACTIVITY, { detail }));
    const envelope = await buildBackupEnvelope();
    expect(CURRENT_BACKUP_SCHEMA_VERSION).toBe(8);
    expect(envelope.backupSchemaVersion).toBe(8);
    const file = parseBackupText(JSON.stringify(envelope));
    await wipeAllData();
    await importEnvelope(file);
    const restored = (await SessionLogsRepo.getAll()).find((l) => l.id === 'log_1')!;
    expect(restored.detail).toEqual(detail);
  });

  it('a backup from before the profile imports as it was', async () => {
    await SessionLogsRepo.put(logFor(ACTIVITY));
    const envelope = await buildBackupEnvelope();
    await wipeAllData();
    await importEnvelope(parseBackupText(JSON.stringify(envelope)));
    const restored = (await SessionLogsRepo.getAll()).find((l) => l.id === 'log_1')!;
    expect(restored).toEqual(logFor(ACTIVITY));
  });

  it('a damaged profile is dropped and the rest of the log is kept', async () => {
    await SessionLogsRepo.put(logFor(ACTIVITY, { detail }));
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    const logs = envelope.payload.sessionLogs as { id: string; detail?: { slices: unknown[] } }[];
    logs.find((l) => l.id === 'log_1')!.detail!.slices = logs.find((l) => l.id === 'log_1')!.detail!.slices.slice(0, 10);
    await wipeAllData();
    await importEnvelope(envelope);
    const restored = (await SessionLogsRepo.getAll()).find((l) => l.id === 'log_1')!;
    expect(restored.detail).toBeUndefined();
    expect(restored.durationMinutes).toBe(40);
    expect(restored.externalId).toBe(ACTIVITY.externalId);
  });

  it('the switches of the loopinzicht travel, only valid ones', async () => {
    await SettingsRepo.set({ runInsight: { weather: false, chestStrap: true, topics: { form: false } } });
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(envelope.payload.settings.runInsight).toEqual({ weather: false, chestStrap: true, topics: { form: false } });
    envelope.payload.settings.runInsight = { weather: 'nee', enabled: false, topics: { form: 'x', efficiency: false }, rommel: 1 };
    await wipeAllData();
    await importEnvelope(envelope);
    expect((await SettingsRepo.get()).runInsight).toEqual({ enabled: false, topics: { efficiency: false } });
  });
});

describe('reading a profile from a file', () => {
  const detail = buildActivityDetail(streams, { source: 'garmin' })!;
  const copy = () => JSON.parse(JSON.stringify(detail)) as ActivityDetail & Record<string, unknown>;

  it('keeps a whole profile exactly and forgets what it does not know', () => {
    expect(migrateActivityDetail(copy())).toEqual(detail);
    const extra = { ...copy(), track: [[1, 2]] };
    expect(migrateActivityDetail(extra)).toEqual(detail);
  });

  it('drops a profile that is not whole', () => {
    expect(migrateActivityDetail(undefined)).toBeUndefined();
    expect(migrateActivityDetail('x')).toBeUndefined();
    expect(migrateActivityDetail({ ...copy(), version: 2 })).toBeUndefined();
    expect(migrateActivityDetail({ ...copy(), sliceCount: 47 })).toBeUndefined();
    const bad = copy();
    (bad.slices[3] as unknown as { sec: unknown }).sec = 'veel';
    expect(migrateActivityDetail(bad)).toBeUndefined();
    const noQuality = copy();
    delete (noQuality as { quality?: unknown }).quality;
    expect(migrateActivityDetail(noQuality)).toBeUndefined();
  });

  it('keeps the profile when only its conditions are damaged', () => {
    const odd = { ...copy(), conditions: { tempC: 'warm', source: 'lookup' } };
    const out = migrateActivityDetail(odd)!;
    expect(out.conditions).toBeUndefined();
    expect(out.slices).toHaveLength(48);
  });

  it('leaves a log without the field alone and strips only the field from a damaged one', () => {
    const plain = logFor(ACTIVITY);
    expect(migrateLogDetail(plain)).toBe(plain);
    const damaged = { ...plain, detail: { version: 1 } } as unknown as SessionLog;
    const out = migrateLogDetail(damaged);
    expect('detail' in out).toBe(false);
    expect(out.externalId).toBe(ACTIVITY.externalId);
  });
});

describe('strap or wrist, from the original recording at the source', () => {
  const sensorMessage = (fields: RawField[]) => fitMessage(23, [[253, 'u32', FIT_START], ...fields]);
  const file = (...sensors: RawField[][]) => fitFile([...sensors.map(sensorMessage), fitMessage(18, [[2, 'u32', FIT_START]])]);
  const WRIST: RawField[] = [[1, 'u8', 10], [25, 'u8', 5]];
  const STRAP: RawField[] = [[1, 'u8', 120], [2, 'u16', 1], [4, 'u16', 3299], [25, 'u8', 1]];
  const answering = (answer: () => Response) => vi.fn(async (url: string) => {
    if (String(url).endsWith('/file')) return answer();
    if (String(url).includes('open-meteo')) return new Response(JSON.stringify(WEATHER), { status: 200 });
    return new Response(JSON.stringify(asProviderAnswer({ ...streams, stanceBalanceLeftPct: streams.timeSec.map(() => 50) })), { status: 200 });
  });
  const run = async (f: ReturnType<typeof requests>, options: { skipSensor?: boolean } = {}) => {
    await wipeAllData();
    forgetFailures();
    await saveConnection({ athleteId: 'i1', apiKey: 'k' });
    await setWatchUse({ activities: true, details: true });
    await SessionLogsRepo.put(logFor(ACTIVITY));
    const result = await attachActivityDetail({ ...ACTIVITY, streamsAvailable: [...ACTIVITY.streamsAvailable!, 'stanceBalance'] }, { fetchImpl: asFetch(f), ...options });
    return { result, quality: (await SessionLogsRepo.getAll())[0].detail?.quality, kept: (await ActivityStreamsRepo.get('log_1'))?.heartSensor, asked: count(f, '/file') };
  };

  it('the outcome goes on the log and with the series; a file that is missing leaves it to the balance', async () => {
    expect(await run(answering(() => new Response(file(WRIST) as BodyInit)))).toMatchObject({ result: 'attached', quality: { heartSensor: 'wrist' }, kept: 'wrist', asked: 1 });
    expect((await SessionLogsRepo.getAll())[0].detail?.quality.chestStrapSeen).toBeUndefined();
    expect(await run(answering(() => new Response(file(WRIST, STRAP) as BodyInit)))).toMatchObject({ quality: { heartSensor: 'strap', chestStrapSeen: true }, kept: 'strap' });
    const missing = await run(answering(() => new Response('', { status: 404 })));
    expect(missing).toMatchObject({ result: 'attached', quality: { chestStrapSeen: true }, kept: undefined });
    expect(missing.quality?.heartSensor).toBeUndefined();
  });
  it('series that were there before the answer get it too', async () => {
    const answer = answering(() => new Response(file(WRIST) as BodyInit));
    await run(answer);
    const { heartSensor: _gone, ...row } = (await ActivityStreamsRepo.get('log_1'))!;
    await ActivityStreamsRepo.put(row);
    const { detail: _detail, ...log } = (await SessionLogsRepo.getAll())[0];
    await SessionLogsRepo.put(log);
    await attachActivityDetail({ ...ACTIVITY, streamsAvailable: [...ACTIVITY.streamsAvailable!, 'stanceBalance'] }, { fetchImpl: asFetch(answer) });
    expect((await ActivityStreamsRepo.get('log_1'))?.heartSensor).toBe('wrist');
  });
  it('many older runs at once ask for no recording', async () => {
    expect(await run(answering(() => new Response(file(WRIST) as BodyInit)), { skipSensor: true })).toMatchObject({ quality: { chestStrapSeen: true }, asked: 0 });
  });
  it('comes back from a back-up, and a damaged one is dropped alone', () => {
    const detail = buildActivityDetail({ ...streams, heartSensor: 'strap' }, { source: 'garmin' })!;
    expect(migrateActivityDetail(detail)?.quality).toEqual(detail.quality);
    expect(migrateActivityDetail({ ...detail, quality: { ...detail.quality, heartSensor: 'arm' } })?.quality).toEqual({ ...detail.quality, heartSensor: undefined });
  });
});
