import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecoveryMetricsRepo, SettingsRepo, wipeAllData, SessionLogsRepo } from '../core/database';
import { cleanSettings } from './backupClean/cleanSettings';
import { migrateHeartRateHistory } from '../core/migrations';
import { saveConnection } from './externalActivities';
import { cleanSourceAnchors, getSourceAnchors, patchSettings, setHeartMode, syncSourceAnchors } from './sourceAnchors';
import type { SessionLog } from '../../models/training';
import { testRun } from '../../test/fixtures/thresholdRuns';
import { typeAnchor } from '../../engine/body/heartAnchors';
import { addDays, todayISO } from '../../utils/dates';

// Made-up data and a made-up fetch: no real key and no real number.
const asFetch = (f: unknown) => f as unknown as typeof fetch;
const sportSettings = (lthr: number, maxHr: number) => vi.fn(async () => new Response(JSON.stringify([{ types: ['Run'], lthr, max_hr: maxHr }]), { status: 200 }));
// A maximum that came from intervals.icu, because only such a number follows the source.
const followed = { heartRate: { lthr: 170, maxHr: 190 }, heartRateHistory: [{ field: 'maxHr' as const, value: 190, source: 'intervals.icu' as const, measuredOn: '2026-01-01', changedOn: '2026-01-01', auto: true as const }] };
const link = () => saveConnection({ athleteId: 'i12345', apiKey: 'nagemaakte-sleutel-0123' });

describe('the round for the numbers of your sources', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('reads the source also when the zones do not go to your watch, and adjusts your maximum with a line in the history', async () => {
    await link();
    await SettingsRepo.set(followed);
    const fetchImpl = sportSettings(150, 194);
    const result = await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) });
    expect(result).toEqual({ changed: true, zonesChanged: true });
    expect(await getSourceAnchors()).toMatchObject({ source: 'intervals.icu', lthr: 150, maxHr: 194 });
    const settings = await SettingsRepo.get();
    // The threshold of the source is never taken over.
    expect(settings.heartRate).toEqual({ lthr: 170, maxHr: 194 });
    expect(settings.heartRateHistory?.at(-1)).toMatchObject({ field: 'maxHr', value: 194, source: 'intervals.icu', auto: true });
    // Within a quarter of an hour it does not ask the source again.
    await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('a maximum you set yourself is not overwritten and the source is not even read; an empty one gets a start', async () => {
    await link();
    const fetchImpl = sportSettings(172, 199);
    await SettingsRepo.set({ ...followed, ownMaxHr: 'off' });
    expect(await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).toEqual({ changed: false, zonesChanged: false });
    // On Automatisch, but typed by you: the source has no say in it either.
    await SettingsRepo.set({ ...followed, heartRateHistory: [], ownMaxHr: 'auto' });
    expect((await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).changed).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
    await SettingsRepo.set({ heartRate: {}, heartRateHistory: [] });
    expect(await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).toEqual({ changed: true, zonesChanged: true });
    expect((await SettingsRepo.get()).heartRate).toEqual({ maxHr: 199 });
  });

  it('a source that does not answer leaves what was there and changes nothing', async () => {
    await link();
    await SettingsRepo.set(followed);
    await syncSourceAnchors({ fetchImpl: asFetch(sportSettings(172, 191)) });
    const down = vi.fn(async () => new Response('', { status: 500 }));
    expect(await syncSourceAnchors({ fetchImpl: asFetch(down), force: true })).toEqual({ changed: false, zonesChanged: false });
    expect(await getSourceAnchors()).toMatchObject({ maxHr: 191, failed: true });
    expect((await SettingsRepo.get()).heartRate?.maxHr).toBe(190);
  });

  it('without a connection it still fills your resting heart rate from your mornings', async () => {
    const today = todayISO();
    await RecoveryMetricsRepo.putAll(Array.from({ length: 16 }, (_, i) => ({ id: `health-connect:${addDays(today, -i)}`, date: addDays(today, -i), restingHeartRate: 50 + (i % 2), source: 'import' as const })));
    const fetchImpl = vi.fn();
    expect(await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).toEqual({ changed: true, zonesChanged: false });
    expect(fetchImpl).not.toHaveBeenCalled();
    const settings = await SettingsRepo.get();
    expect(settings.heartRate?.restingHr).toBe(51);
    expect(settings.heartRateHistory).toEqual([{ field: 'restingHr', value: 51, source: 'ochtenden', measuredOn: today, changedOn: today, auto: true }]);
    // A second round writes nothing new.
    expect((await syncSourceAnchors()).changed).toBe(false);
  });

  it('what you type while the source is still answering stays, with your line in the history', async () => {
    await link();
    await SettingsRepo.set(followed);
    // The user writes between the reading of the source and the writing of the round.
    const fetchImpl = vi.fn(async () => {
      const now = await SettingsRepo.get();
      await SettingsRepo.set(typeAnchor(now, 'lthr', 168, todayISO(), 'labtest', todayISO())!);
      return new Response(JSON.stringify([{ types: ['Run'], lthr: 150, max_hr: 194 }]), { status: 200 });
    });
    expect((await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).zonesChanged).toBe(true);
    const settings = await SettingsRepo.get();
    expect(settings.heartRate).toEqual({ lthr: 168, maxHr: 194 });
    const history = settings.heartRateHistory ?? [];
    expect(history.some((e) => e.field === 'lthr' && e.value === 168 && e.source === 'labtest')).toBe(true);
    expect(history.at(-1)).toMatchObject({ field: 'maxHr', value: 194, auto: true });
  });

  it('a maximum that you set yourself as a lab value in that window is not overwritten', async () => {
    await link();
    await SettingsRepo.set(followed);
    const fetchImpl = vi.fn(async () => {
      await SettingsRepo.set(typeAnchor(await SettingsRepo.get(), 'maxHr', 188, todayISO(), 'labtest', todayISO())!);
      return new Response(JSON.stringify([{ types: ['Run'], max_hr: 194 }]), { status: 200 });
    });
    expect(await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).toEqual({ changed: false, zonesChanged: false });
    const settings = await SettingsRepo.get();
    expect(settings.heartRate?.maxHr).toBe(188);
    expect(settings.heartRateHistory?.at(-1)).toMatchObject({ value: 188, source: 'labtest' });
  });

  it('a successful reading without a number does not clear the last known number and changes nothing', async () => {
    await link();
    await SettingsRepo.set(followed);
    await syncSourceAnchors({ fetchImpl: asFetch(sportSettings(172, 191)) });
    const empty = vi.fn(async () => new Response(JSON.stringify([{ types: ['Ride'], lthr: 160, max_hr: 180 }]), { status: 200 }));
    expect(await syncSourceAnchors({ fetchImpl: asFetch(empty), force: true })).toEqual({ changed: false, zonesChanged: false });
    const kept = await getSourceAnchors();
    expect(kept).toMatchObject({ source: 'intervals.icu', lthr: 172, maxHr: 191 });
    expect(kept?.failed).toBeUndefined();
    // The old number of the source was not read in this round, so the maximum does not move on it.
    expect((await SettingsRepo.get()).heartRate?.maxHr).toBe(190);
  });

  it('a sheet with an old copy that types right after a round does not write away the line of the round', async () => {
    await link();
    await SettingsRepo.set(followed);
    // The sheet held on to this copy when it opened.
    const stale = await SettingsRepo.get();
    await syncSourceAnchors({ fetchImpl: asFetch(sportSettings(172, 194)) });
    // Built from the copy, it would write away the line of the round and the maximum.
    const wrong = typeAnchor(stale, 'lthr', 168, todayISO())!;
    expect(wrong.heartRateHistory.some((e) => e.field === 'maxHr' && e.value === 194)).toBe(false);
    // Built from what is stored now, as the sheet does, the line stays.
    expect(await patchSettings((s) => typeAnchor(s, 'lthr', 168, todayISO()))).toBe(true);
    const settings = await SettingsRepo.get();
    expect(settings.heartRate).toEqual({ lthr: 168, maxHr: 194 });
    const history = settings.heartRateHistory ?? [];
    expect(history.some((e) => e.field === 'maxHr' && e.value === 194 && e.auto)).toBe(true);
    expect(history.at(-1)).toMatchObject({ field: 'lthr', value: 168, source: 'zelf' });
  });

  it('what is on the device is cleaned up on reading', () => {
    expect(cleanSourceAnchors({ source: 'intervals.icu', maxHr: 191.4, lthr: 'x', failed: 1 })).toEqual({ source: 'intervals.icu', maxHr: 191, lthr: undefined, readAt: undefined, triedAt: undefined });
    expect(cleanSourceAnchors({ maxHr: 191 })).toBeUndefined();
    expect(cleanSourceAnchors('rommel')).toBeUndefined();
  });
});

describe('the new fields in a backup', () => {
  it('a line for your resting heart rate with auto and against comes back whole', () => {
    const rows = [
      { field: 'restingHr', value: 52, source: 'ochtenden', measuredOn: '2026-12-12', changedOn: '2026-12-13', auto: true },
      { field: 'restingHr', value: 47, source: 'zelf', changedOn: '2026-12-13', against: 52 },
      { field: 'restingHr', value: 47, source: 'zelf', changedOn: '2026-12-13', against: 900, auto: 'ja' },
    ];
    const out = migrateHeartRateHistory(rows);
    expect(out.skipped).toBe(0);
    expect(out.list).toEqual([rows[0], rows[1], { field: 'restingHr', value: 47, source: 'zelf', changedOn: '2026-12-13' }]);
  });

  it('an unknown choice drops out and is counted; an old backup without these fields stays as it was', () => {
    const skipped = { n: 0 };
    expect(cleanSettings({ sourceAnchors: 'altijd', anchorNoticeSeen: 12, sourceMaxApplied: 'x' }, skipped)).toEqual({});
    expect(skipped.n).toBe(3);
    const part = { n: 0 };
    expect(cleanSettings({ sourceMaxApplied: { 'intervals.icu': 193, horloge: 'hoog' } }, part)).toEqual({ sourceMaxApplied: { 'intervals.icu': 193 } });
    expect(part.n).toBe(1);
    const fine = { n: 0 };
    expect(cleanSettings({ sourceAnchors: 'show', anchorNoticeSeen: 'maxHr:intervals.icu:193:2026-12-13' }, fine)).toEqual({ sourceAnchors: 'show', anchorNoticeSeen: 'maxHr:intervals.icu:193:2026-12-13' });
    expect(cleanSettings({ heartRate: { lthr: 170, maxHr: 190, restingHr: 50 } }, fine)).toEqual({ heartRate: { lthr: 170, maxHr: 190, restingHr: 50 } });
    expect(fine.n).toBe(0);
  });
});

// Made-up runs with a chest strap and a time per heart rate.
const strapRun = (id: string, day: string, top: number): SessionLog =>
  ({
    id,
    templateId: 't',
    type: 'cardio',
    completedDate: day,
    completedAt: `${day}T08:00:00.000Z`,
    detail: { quality: { chestStrapSeen: true, heartRateCoveragePct: 99, movingSec: 1800 } },
    hrTime: { version: 1, wholeKm: 5, wholeMinutes: 30, builtAt: `${day}T09:00:00.000Z`, bins: [[150, 600], [top, 12]] },
  }) as unknown as SessionLog;

describe('the round with your own runs', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('adjusts your maximum to two runs with a chest strap, without a connection, with a line in the history', async () => {
    const today = todayISO();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 } });
    await SessionLogsRepo.put(strapRun('a', addDays(today, -30), 196));
    await SessionLogsRepo.put(strapRun('b', addDays(today, -10), 195));
    const fetchImpl = vi.fn();
    expect(await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).toEqual({ changed: true, zonesChanged: true });
    expect(fetchImpl).not.toHaveBeenCalled();
    const settings = await SettingsRepo.get();
    expect(settings.heartRate).toEqual({ lthr: 170, maxHr: 196 });
    expect(settings.heartRateHistory?.at(-1)).toMatchObject({ field: 'maxHr', value: 196, source: 'eigen logs', measuredOn: addDays(today, -30), auto: true });
    // A second round writes nothing new.
    expect((await syncSourceAnchors()).changed).toBe(false);
  });

  it('does nothing when you set your maximum yourself, whatever you chose for your resting heart rate', async () => {
    const today = todayISO();
    await SessionLogsRepo.put(strapRun('a', addDays(today, -30), 196));
    await SessionLogsRepo.put(strapRun('b', addDays(today, -10), 195));
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 }, ownMaxHr: 'show' });
    expect((await syncSourceAnchors()).changed).toBe(false);
    await SettingsRepo.set({ ownMaxHr: 'auto', sourceAnchors: 'off' });
    expect(await syncSourceAnchors()).toEqual({ changed: true, zonesChanged: true });
    expect((await SettingsRepo.get()).heartRate?.maxHr).toBe(196);
  });

  it('a test run sets your threshold by itself, without a connection and without a question', async () => {
    const today = todayISO();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 195 } });
    await SessionLogsRepo.put(testRun('t', today, 180));
    expect(await syncSourceAnchors()).toEqual({ changed: true, zonesChanged: true });
    const settings = await SettingsRepo.get();
    expect(settings.heartRate).toEqual({ lthr: 176, maxHr: 195 });
    expect(settings.heartRateHistory?.at(-1)).toMatchObject({ field: 'lthr', source: 'testloop', measuredOn: today, auto: true });
    expect((await syncSourceAnchors()).changed).toBe(false);
  });

  it('Zelf ingesteld keeps your number; Automatisch looks at your runs at once', async () => {
    const today = todayISO();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 195 } });
    expect(await setHeartMode('lthr', false)).toEqual({ changed: true, zonesChanged: false });
    await SessionLogsRepo.put(testRun('t', today, 180));
    await syncSourceAnchors();
    await patchSettings((s) => typeAnchor(s, 'lthr', 165, today));
    expect((await SettingsRepo.get()).heartRate?.lthr).toBe(165);
    expect(await setHeartMode('lthr', true)).toEqual({ changed: true, zonesChanged: true });
    expect((await SettingsRepo.get()).heartRate?.lthr).toBe(176);
  });

  it('an unknown choice drops out on reading a backup and is counted', () => {
    const skipped = { n: 0 };
    expect(cleanSettings({ ownMaxHr: 'altijd' }, skipped)).toEqual({});
    expect(skipped.n).toBe(1);
    const fine = { n: 0 };
    expect(cleanSettings({ ownMaxHr: 'show' }, fine)).toEqual({ ownMaxHr: 'show' });
    expect(fine.n).toBe(0);
  });
});
