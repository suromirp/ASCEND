import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MetaRepo, RecoveryMetricsRepo, SettingsRepo, wipeAllData } from '../core/database';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, listSnapshots } from '../integrations/backupApply';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { buildImportPreview } from '../integrations/backupPreview';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { clearConnection, getWatchState, saveConnection, setWatchUse } from '../integrations/externalActivities';
import { clearWellness, getRecoveryMetrics, syncWellness, tidyDoubleMornings } from '../integrations/wellness';
import { archivedMornings } from './morningArchive';
import { missingBootSteps, runBootMigrations } from '../core/bootMigrations';
import { BOOT_MIGRATIONS } from '../../engine/core/bootWatch';
import { dayRecord } from '../../engine/body/wellnessCheck';
import { filterRecovery } from '../../engine/integrations/watchUse';
import type { RecoveryMetric } from '../../models/metrics';
import { addDays } from '../../utils/dates';

// Made-up mornings and a made-up old backup.

const TODAY = '2026-11-20';
const CONNECTION = { athleteId: 'i12345', apiKey: 'nagemaakte-sleutel-0123' };

const fetched = (date: string, extra: Partial<RecoveryMetric> = {}): RecoveryMetric => ({ id: `intervals.icu:${date}`, date, source: 'import', restingHeartRate: 50, hrv: 60, sleepMinutes: 440, sleepScore: 82, ...extra });
const sourceless = (date: string, extra: Partial<RecoveryMetric> = {}): RecoveryMetric => ({ id: `import:${date}`, date, source: 'import', restingHeartRate: 58, sleepMinutes: 300, ...extra });
// As an old file has them: without id, without source.
const oldRow = (date: string, numbers: Partial<RecoveryMetric> = { restingHeartRate: 58, sleepMinutes: 300 }) => ({ date, ...numbers });

async function oldBackup(mornings: unknown[]) {
  const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
  envelope.payload.mornings = mornings;
  return envelope;
}

async function planFor(payload: unknown) {
  const backup = normalizeBackupToCurrentModel(payload);
  const selections = { ...defaultActionsForMode('full_restore'), app_settings: 'replace' as const };
  const policy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, selections, policy);
  const snapshot = await createPreImportSnapshot();
  return { backup, plan: createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id) };
}

async function importEnvelope(payload: unknown) {
  const { backup, plan } = await planFor(payload);
  await applyImportPlan(backup, plan);
}

// The answer of intervals.icu to the question about the mornings.
const wellnessFetch = (rows: unknown[], status = 200) => vi.fn(async () => new Response(JSON.stringify(rows), { status })) as unknown as typeof fetch;
const row = (date: string, extra: Record<string, unknown> = {}) => ({ id: date, restingHR: 50, hrv: 60, sleepSecs: 440 * 60, sleepScore: 82, ...extra });

const stored = async () => (await RecoveryMetricsRepo.getAll()).map((m) => m.id).sort();

beforeEach(async () => {
  await wipeAllData();
});

describe('an old back-up without an id per morning', () => {
  it('replayed: beside a fetched morning there is no second one, and the day shows the fetched one', async () => {
    // Two rows for one day would show a mix: resting heart rate and sleep from the file, HRV and score from the
    // watch.
    await RecoveryMetricsRepo.putAll([fetched('2026-11-10')]);
    await importEnvelope(await oldBackup([oldRow('2026-11-10')]));
    const all = await getRecoveryMetrics();
    expect(all.map((m) => m.id)).toEqual(['intervals.icu:2026-11-10']);
    expect(dayRecord('2026-11-10', all)).toEqual(fetched('2026-11-10'));
  });

  it('stays importable: on an empty device the mornings come back as mornings without a source', async () => {
    const envelope = await oldBackup([oldRow('2026-11-10'), oldRow('2026-11-11')]);
    await wipeAllData();
    await importEnvelope(envelope);
    expect(await stored()).toEqual(['import:2026-11-10', 'import:2026-11-11']);
    expect(dayRecord('2026-11-10', await getRecoveryMetrics())).toMatchObject({ restingHeartRate: 58, sleepMinutes: 300 });
  });

  it('a number only the file has is not lost, and the fetched morning is read first', async () => {
    await RecoveryMetricsRepo.putAll([fetched('2026-11-10', { hrv: undefined })]);
    await importEnvelope(await oldBackup([oldRow('2026-11-10', { restingHeartRate: 58, hrv: 71 })]));
    const all = await getRecoveryMetrics();
    expect(all.map((m) => m.id)).toEqual(['intervals.icu:2026-11-10', 'import:2026-11-10']);
    // One morning on the screen: the resting heart rate of the watch, the HRV from the file.
    expect(dayRecord('2026-11-10', all)).toMatchObject({ id: 'intervals.icu:2026-11-10', restingHeartRate: 50, hrv: 71 });
  });

  it('an error halfway through the import: nothing written, the copy for Ongedaan maken stays', async () => {
    await RecoveryMetricsRepo.putAll([fetched('2026-11-10'), sourceless('2026-11-09')]);
    const before = await RecoveryMetricsRepo.getAll();
    const { backup, plan } = await planFor(await oldBackup([oldRow('2026-11-08'), oldRow('2026-11-07')]));
    // The second morning cannot be stored; the first is already in the queue by then.
    (backup.mornings![1] as unknown as Record<string, unknown>).hrv = () => 'geen kloon';
    await expect(applyImportPlan(backup, plan)).rejects.toThrow();
    expect(await RecoveryMetricsRepo.getAll()).toEqual(before);
    expect((await listSnapshots()).map((s) => s.id)).toContain(plan.preImportSnapshotId);
  });
});

describe('fetching after an old back-up', () => {
  it('the day itself: today\'s morning from the file gives way to the watch\'s', async () => {
    await importEnvelope(await oldBackup([oldRow(TODAY)]));
    expect(await stored()).toEqual([`import:${TODAY}`]);
    const result = await syncWellness(CONNECTION, { fetchImpl: wellnessFetch([row(TODAY)]), today: TODAY });
    expect(result).toEqual({ status: 'ok', days: 1, today: true });
    const all = await getRecoveryMetrics();
    expect(all.map((m) => m.id)).toEqual([`intervals.icu:${TODAY}`]);
    expect(dayRecord(TODAY, all)).toMatchObject({ restingHeartRate: 50, sleepMinutes: 440 });
  });

  it('the day itself, watch still without sleep: the number from the file fills in until the watch has it', async () => {
    await RecoveryMetricsRepo.putAll([sourceless(TODAY)]);
    await syncWellness(CONNECTION, { fetchImpl: wellnessFetch([row(TODAY, { sleepSecs: undefined, sleepScore: undefined })]), today: TODAY });
    expect(dayRecord(TODAY, await getRecoveryMetrics())).toMatchObject({ id: `intervals.icu:${TODAY}`, restingHeartRate: 50, sleepMinutes: 300 });
    await syncWellness(CONNECTION, { fetchImpl: wellnessFetch([row(TODAY)]), today: TODAY });
    expect(await stored()).toEqual([`intervals.icu:${TODAY}`]);
  });

  it('a row of mornings in a vacation: one per day, also where the watch gave nothing', async () => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(TODAY, -8 + i));
    await importEnvelope(await oldBackup(days.map((d) => oldRow(d))));
    // Three days without the watch: the source gives nothing for them.
    const given = [days[0], days[1], days[5], days[6]];
    await syncWellness(CONNECTION, { fetchImpl: wellnessFetch(given.map((d) => row(d))), today: TODAY });
    const all = await getRecoveryMetrics();
    expect(all).toHaveLength(7);
    expect(new Set(all.map((m) => m.date)).size).toBe(7);
    for (const d of days) expect(dayRecord(d, all)!.id).toBe(given.includes(d) ? `intervals.icu:${d}` : `import:${d}`);
  });

  it.each([
    ['een verlopen sleutel', () => wellnessFetch([], 401)],
    ['een bron die tijdelijk stuk is', () => wellnessFetch([], 500)],
    ['geen netwerk', () => vi.fn(async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch],
    ['een antwoord dat geen lijst is', () => vi.fn(async () => new Response('<html>storing</html>', { status: 200 })) as unknown as typeof fetch],
  ])('%s never removes anything', async (_name, makeFetch) => {
    await RecoveryMetricsRepo.putAll([sourceless(TODAY), sourceless(addDays(TODAY, -1), { hrv: 66 }), fetched(addDays(TODAY, -1), { hrv: undefined })]);
    const before = await RecoveryMetricsRepo.getAll();
    const result = await syncWellness(CONNECTION, { fetchImpl: makeFetch(), today: TODAY });
    expect(result.status).toBe('error');
    expect(await RecoveryMetricsRepo.getAll()).toEqual(before);
  });

  it('a round without mornings (the source gives an empty list) removes nothing', async () => {
    await RecoveryMetricsRepo.putAll([sourceless(TODAY), sourceless(addDays(TODAY, -1))]);
    const result = await syncWellness(CONNECTION, { fetchImpl: wellnessFetch([]), today: TODAY });
    expect(result).toEqual({ status: 'ok', days: 0, today: false });
    expect(await stored()).toEqual([`import:${addDays(TODAY, -1)}`, `import:${TODAY}`]);
  });
});

describe('a duplicate morning already in storage', () => {
  const seed = () => RecoveryMetricsRepo.putAll([
    sourceless('2026-11-10'), fetched('2026-11-10'),
    sourceless('2026-11-11', { hrv: 66 }), fetched('2026-11-11', { hrv: undefined }),
    sourceless('2026-11-12'),
    { id: 'manual:2026-11-13', date: '2026-11-13', source: 'manual', restingHeartRate: 49 }, fetched('2026-11-13'),
    sourceless('2026-11-14'), { id: 'health-connect:2026-11-14', date: '2026-11-14', source: 'health-connect', restingHeartRate: 52, sleepMinutes: 400 },
  ]);
  const after = ['health-connect:2026-11-14', 'import:2026-11-11', 'import:2026-11-12', 'intervals.icu:2026-11-10', 'intervals.icu:2026-11-11', 'intervals.icu:2026-11-13', 'manual:2026-11-13'];

  it('is removed on opening, once, and only where it adds nothing', async () => {
    await seed();
    expect(BOOT_MIGRATIONS.map((m) => m.id)).toContain('tidyDoubleMornings');
    expect(missingBootSteps()).toEqual([]);
    await runBootMigrations({ build: 'test-1' });
    expect(await stored()).toEqual(after);
    // A second start reads or writes nothing here.
    await RecoveryMetricsRepo.putAll([sourceless('2026-11-10')]);
    await runBootMigrations({ build: 'test-1' });
    expect(await stored()).toContain('import:2026-11-10');
    // A new version of the app looks again.
    await runBootMigrations({ build: 'test-2' });
    expect(await stored()).toEqual(after);
  });

  it('the step itself: says how many were removed and does nothing after that', async () => {
    await seed();
    expect(await tidyDoubleMornings()).toBe(2);
    expect(await tidyDoubleMornings()).toBe(0);
    expect(await stored()).toEqual(after);
  });
});

// A morning without a source belongs to the user, not to the connection. It only goes away when it is covered.
describe('ontkoppelen', () => {
  const manual: RecoveryMetric = { id: 'manual:2026-11-12', date: '2026-11-12', source: 'manual', restingHeartRate: 49, hrv: 70 };
  const health: RecoveryMetric = { id: 'health-connect:2026-11-13', date: '2026-11-13', source: 'health-connect', sleepMinutes: 400 };
  const seed = () => RecoveryMetricsRepo.putAll([
    fetched('2026-11-10', { bodyBattery: 60 }), sourceless('2026-11-10'),
    sourceless('2026-11-11'),
    manual, sourceless('2026-11-12', { sleepMinutes: undefined }),
    health,
  ]);
  // The day with a fetched morning loses it when disconnecting; the morning from the file stays.
  const afterOff = ['health-connect:2026-11-13', 'import:2026-11-10', 'import:2026-11-11', 'manual:2026-11-12'];

  it('with "Ochtendgetallen in back-up" on: the kept fetched morning covers, the rest stays', async () => {
    await seed();
    await clearWellness();
    expect(await stored()).toEqual(['health-connect:2026-11-13', 'import:2026-11-11', 'intervals.icu:2026-11-10', 'manual:2026-11-12']);
    const all = await RecoveryMetricsRepo.getAll();
    expect(all.find((m) => m.id === 'intervals.icu:2026-11-10')!.bodyBattery).toBeUndefined();
    expect(all.find((m) => m.id === manual.id)).toEqual(manual);
    expect(all.find((m) => m.id === 'import:2026-11-11')).toEqual(sourceless('2026-11-11'));
  });

  it('with that setting off: only the fetched mornings are removed, a morning without a source stays', async () => {
    await SettingsRepo.set({ morningInBackup: false });
    await seed();
    await clearWellness();
    // The last import: row was already covered by what was entered by hand; it is the only one that goes away.
    expect(await stored()).toEqual(afterOff);
    const all = await RecoveryMetricsRepo.getAll();
    expect(all.find((m) => m.id === 'import:2026-11-10')).toEqual(sourceless('2026-11-10'));
    expect(all.find((m) => m.id === manual.id)).toEqual(manual);
  });

  it('via the button Ontkoppelen (clearConnection) the same way runs', async () => {
    await SettingsRepo.set({ morningInBackup: false });
    await saveConnection(CONNECTION);
    await seed();
    await clearConnection();
    expect(await stored()).toEqual(afterOff);
    expect(await MetaRepo.get('wellnessCoveredFrom')).toBeUndefined();
  });

  it('turning off "Ochtendgetallen in back-up" never names a morning without a source, with or without a connection', async () => {
    await seed();
    await RecoveryMetricsRepo.putAll([sourceless('2025-01-10'), fetched('2025-01-10')]);
    const without = await archivedMornings(TODAY);
    expect(without.linked).toBe(false);
    expect(without.list.map((m) => m.id).sort()).toEqual(['intervals.icu:2025-01-10', 'intervals.icu:2026-11-10']);
    await saveConnection(CONNECTION);
    const linked = await archivedMornings(TODAY);
    expect(linked.linked).toBe(true);
    expect(linked.list.map((m) => m.id)).toEqual(['intervals.icu:2025-01-10']);
  });
});

describe('the limit of 400 days', () => {
  // This day lies well before the limit; the source no longer gives that day.
  const OLD = '2025-01-10';
  const seed = () => RecoveryMetricsRepo.putAll([sourceless(OLD, { hrv: 66 }), fetched(OLD, { hrv: undefined }), sourceless('2025-01-11')]);

  it('with "Ochtendgetallen in back-up" off: the fetched morning goes, the one without a source stays as it was', async () => {
    await SettingsRepo.set({ morningInBackup: false });
    await seed();
    const result = await syncWellness(CONNECTION, { fetchImpl: wellnessFetch([row(TODAY)]), today: TODAY });
    expect(result.status).toBe('ok');
    expect(await stored()).toEqual(['import:2025-01-10', 'import:2025-01-11', `intervals.icu:${TODAY}`]);
    expect((await RecoveryMetricsRepo.getAll()).find((m) => m.id === `import:${OLD}`)).toEqual(sourceless(OLD, { hrv: 66 }));
  });

  it('with that setting on: both stay, because the one without a source has a number the other lacks', async () => {
    await seed();
    await syncWellness(CONNECTION, { fetchImpl: wellnessFetch([row(TODAY)]), today: TODAY });
    expect(await stored()).toEqual(['import:2025-01-10', 'import:2025-01-11', 'intervals.icu:2025-01-10', `intervals.icu:${TODAY}`]);
  });
});

describe('turning off a kind under "Wat ASCEND van je horloge gebruikt"', () => {
  const OLD = '2025-01-10';
  const shown = async (date: string) => dayRecord(date, filterRecovery(await getRecoveryMetrics(), (await getWatchState()).use));

  it('leaves the storage of a morning without a source the same, the day does not show the kind, and turning it on brings it back', async () => {
    const onlyHrv: RecoveryMetric = { id: `import:${OLD}`, date: OLD, source: 'import', hrv: 66 };
    const mixed = sourceless('2026-11-10', { hrv: 71 });
    await RecoveryMetricsRepo.putAll([onlyHrv, mixed, fetched('2026-11-12')]);
    await setWatchUse({ hrv: false });
    const all = await RecoveryMetricsRepo.getAll();
    expect(all.find((m) => m.id === onlyHrv.id)).toEqual(onlyHrv);
    expect(all.find((m) => m.id === mixed.id)).toEqual(mixed);
    // A fetched morning does lose the kind in storage: the source delivers it again.
    expect(all.find((m) => m.id === 'intervals.icu:2026-11-12')!.hrv).toBeUndefined();
    // The screen reads through the filter (useWellness, useRecoveryMetrics, useInfluence).
    expect(await shown(OLD)).toBeUndefined();
    expect(await shown('2026-11-10')).toEqual({ ...mixed, hrv: undefined });
    expect((await shown('2026-11-10'))!.hrv).toBeUndefined();
    await setWatchUse({ hrv: true });
    expect(await shown(OLD)).toEqual(onlyHrv);
    expect((await shown('2026-11-10'))!.hrv).toBe(71);
  });

  it('sleep off: then too the morning without a source stays whole in storage and in the back-up', async () => {
    await RecoveryMetricsRepo.putAll([sourceless('2026-11-10')]);
    await setWatchUse({ sleep: false });
    expect(await RecoveryMetricsRepo.getAll()).toEqual([sourceless('2026-11-10')]);
    expect((await shown('2026-11-10'))!.sleepMinutes).toBeUndefined();
    expect((JSON.parse(JSON.stringify(await buildBackupEnvelope())) as { payload: { mornings: unknown } }).payload.mornings).toEqual([{ id: 'import:2026-11-10', date: '2026-11-10', source: 'import', restingHeartRate: 58, sleepMinutes: 300 }]);
  });
});

// An import writes a morning without a source whole, also with a kind switched off. Reading filters.
describe('importing a back-up with a kind off', () => {
  const OLD = '2025-01-10';
  const shown = async (date: string) => dayRecord(date, filterRecovery(await getRecoveryMetrics(), (await getWatchState()).use));
  const byId = async (id: string) => (await RecoveryMetricsRepo.getAll()).find((m) => m.id === id);
  const whole: RecoveryMetric = { id: `import:${OLD}`, date: OLD, source: 'import', restingHeartRate: 58, hrv: 66, sleepMinutes: 300 };

  it('an old file (mornings without id): the morning without a source arrives whole in storage, the day does not show the kind, turning it on brings it back', async () => {
    await setWatchUse({ hrv: false });
    await importEnvelope(await oldBackup([oldRow(OLD, { restingHeartRate: 58, hrv: 66, sleepMinutes: 300 })]));
    expect(await byId(`import:${OLD}`)).toEqual(whole);
    // Reading filters: the day has no HRV as long as that kind is off.
    expect((await shown(OLD))!.hrv).toBeUndefined();
    expect((await shown(OLD))!.restingHeartRate).toBe(58);
    await setWatchUse({ hrv: true });
    expect(await shown(OLD)).toEqual(whole);
  });

  it('a morning without a source with only the turned-off kind no longer drops on import', async () => {
    await setWatchUse({ hrv: false });
    await importEnvelope(await oldBackup([oldRow(OLD, { hrv: 66 })]));
    expect(await stored()).toEqual([`import:${OLD}`]);
    expect(await shown(OLD)).toBeUndefined();
    await setWatchUse({ hrv: true });
    expect((await shown(OLD))!.hrv).toBe(66);
  });

  it('sleep off: sleep duration and sleep score stay in storage and go into the next back-up again', async () => {
    await setWatchUse({ sleep: false });
    await importEnvelope(await oldBackup([oldRow(OLD, { restingHeartRate: 58, sleepMinutes: 300, sleepScore: 70 })]));
    expect(await byId(`import:${OLD}`)).toEqual({ id: `import:${OLD}`, date: OLD, source: 'import', restingHeartRate: 58, sleepMinutes: 300, sleepScore: 70 });
    expect((await shown(OLD))!.sleepMinutes).toBeUndefined();
    const again = JSON.parse(JSON.stringify(await buildBackupEnvelope())) as { payload: { mornings: unknown[] } };
    expect(again.payload.mornings).toEqual([{ id: `import:${OLD}`, date: OLD, source: 'import', restingHeartRate: 58, sleepMinutes: 300, sleepScore: 70 }]);
  });

  it('a morning with a source from the file does lose the turned-off kind: the source delivers it again', async () => {
    await setWatchUse({ hrv: false });
    await importEnvelope(await oldBackup([fetched('2026-11-12'), { id: 'intervals.icu:2026-11-13', date: '2026-11-13', source: 'import', hrv: 61 }, oldRow(OLD, { hrv: 66 })]));
    expect((await byId('intervals.icu:2026-11-12'))!.hrv).toBeUndefined();
    expect((await byId('intervals.icu:2026-11-12'))!.restingHeartRate).toBe(50);
    // Only the kind that is switched off: that morning with a source does not come in, the one without a source does.
    expect(await stored()).toEqual([`import:${OLD}`, 'intervals.icu:2026-11-12']);
  });

  it('the day itself: a morning without a source from today arrives whole, and a fetched one from today comes first on reading', async () => {
    await RecoveryMetricsRepo.putAll([fetched(TODAY, { sleepMinutes: undefined, sleepScore: undefined, hrv: undefined })]);
    await setWatchUse({ hrv: false });
    await importEnvelope(await oldBackup([oldRow(TODAY, { restingHeartRate: 58, hrv: 66 })]));
    // It has a number (HRV) that the fetched one lacks, so it stays whole as an addition.
    expect(await byId(`import:${TODAY}`)).toEqual({ id: `import:${TODAY}`, date: TODAY, source: 'import', restingHeartRate: 58, hrv: 66 });
    expect((await shown(TODAY))!.restingHeartRate).toBe(50);
    expect((await shown(TODAY))!.hrv).toBeUndefined();
  });

  it('an error halfway: no morning written, the copy from before the import stays', async () => {
    await setWatchUse({ hrv: false });
    await RecoveryMetricsRepo.putAll([sourceless('2026-11-10')]);
    const { backup, plan } = await planFor(await oldBackup([oldRow(OLD, { hrv: 66 })]));
    (backup.mornings![0] as unknown as Record<string, unknown>).note = () => 'geen kloon';
    await expect(applyImportPlan(backup, plan)).rejects.toThrow('Er is niets gewijzigd');
    expect(await RecoveryMetricsRepo.getAll()).toEqual([sourceless('2026-11-10')]);
    expect((await getWatchState()).use.hrv).toBe(false);
    expect((await listSnapshots()).some((s) => s.id === plan.preImportSnapshotId)).toBe(true);
  });
});

describe('cleaning up in one transaction', () => {
  it('does not read and delete in two separate steps', async () => {
    await RecoveryMetricsRepo.putAll([sourceless('2026-11-10'), fetched('2026-11-10'), sourceless('2026-11-11')]);
    const read = vi.spyOn(RecoveryMetricsRepo, 'getAll');
    const wipe = vi.spyOn(RecoveryMetricsRepo, 'deleteMany');
    try {
      expect(await tidyDoubleMornings()).toBe(1);
      expect(read).not.toHaveBeenCalled();
      expect(wipe).not.toHaveBeenCalled();
    } finally {
      read.mockRestore();
      wipe.mockRestore();
    }
    expect(await stored()).toEqual(['import:2026-11-11', 'intervals.icu:2026-11-10']);
  });
});

// The import only filters what pruneWellness touches too (intervals.icu and Health Connect).
describe('import with a kind turned off', () => {
  it('keeps manual:, garmin: and macrofactor: and drops intervals.icu: of that kind', async () => {
    await setWatchUse({ hrv: false });
    const row = (id: string, date: string) => ({ id, date, source: 'import', restingHeartRate: 50, hrv: 60 });
    await importEnvelope(await oldBackup([
      row('manual:2026-11-01', '2026-11-01'),
      row('garmin:2026-11-02', '2026-11-02'),
      row('macrofactor:2026-11-03', '2026-11-03'),
      row('intervals.icu:2026-11-04', '2026-11-04'),
      row('health-connect:2026-11-05', '2026-11-05'),
      { id: 'import:2026-11-06', date: '2026-11-06', source: 'import', restingHeartRate: 50, hrv: 60 },
    ]));
    const all = await RecoveryMetricsRepo.getAll();
    const byId = new Map(all.map((m) => [m.id, m]));
    for (const id of ['manual:2026-11-01', 'garmin:2026-11-02', 'macrofactor:2026-11-03', 'import:2026-11-06']) expect(byId.get(id)?.hrv).toBe(60);
    for (const id of ['intervals.icu:2026-11-04', 'health-connect:2026-11-05']) expect(byId.get(id)?.hrv).toBeUndefined();
  });
});

