import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecoveryMetricsRepo, SettingsRepo, wipeAllData } from './database';
import { cleanSettings } from './backupClean';
import { migrateHeartRateHistory } from './migrations';
import { saveConnection } from './externalActivities';
import { cleanSourceAnchors, getSourceAnchors, patchSettings, syncSourceAnchors } from './sourceAnchors';
import { SessionLogsRepo } from './database';
import type { SessionLog } from '../models/training';
import { typeAnchor } from '../engine/heartAnchors';
import { addDays, todayISO } from '../utils/dates';

// Nagemaakte gegevens en een nagemaakte fetch: geen echte sleutel, geen echt getal.
const asFetch = (f: unknown) => f as unknown as typeof fetch;
const sportSettings = (lthr: number, maxHr: number) => vi.fn(async () => new Response(JSON.stringify([{ types: ['Run'], lthr, max_hr: maxHr }]), { status: 200 }));
const link = () => saveConnection({ athleteId: 'i12345', apiKey: 'nagemaakte-sleutel-0123' });

describe('de ronde voor de getallen van je bronnen (I-424 stap 2)', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('leest de bron ook als de zones niet naar je horloge gaan, en stelt je maximum bij met een regel in het verloop', async () => {
    await link();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 } });
    const fetchImpl = sportSettings(150, 194);
    const result = await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) });
    expect(result).toEqual({ changed: true, maxChanged: true });
    expect(await getSourceAnchors()).toMatchObject({ source: 'intervals.icu', lthr: 150, maxHr: 194 });
    const settings = await SettingsRepo.get();
    // De drempel van de bron wordt nooit overgenomen.
    expect(settings.heartRate).toEqual({ lthr: 170, maxHr: 194 });
    expect(settings.heartRateHistory?.at(-1)).toMatchObject({ field: 'maxHr', value: 194, source: 'intervals.icu', auto: true });
    // Binnen een kwartier vraagt hij de bron niet opnieuw.
    await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('bij Alleen tonen wordt gelezen en niets veranderd; bij Uit wordt niet gelezen', async () => {
    await link();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 }, sourceAnchors: 'show' });
    const fetchImpl = sportSettings(172, 199);
    expect(await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).toEqual({ changed: false, maxChanged: false });
    expect((await getSourceAnchors())?.maxHr).toBe(199);
    expect((await SettingsRepo.get()).heartRate).toEqual({ lthr: 170, maxHr: 190 });
    await SettingsRepo.set({ sourceAnchors: 'off' });
    await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl), force: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('een bron die niet antwoordt laat staan wat er stond en verandert niets', async () => {
    await link();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 } });
    await syncSourceAnchors({ fetchImpl: asFetch(sportSettings(172, 191)) });
    const down = vi.fn(async () => new Response('', { status: 500 }));
    expect(await syncSourceAnchors({ fetchImpl: asFetch(down), force: true })).toEqual({ changed: false, maxChanged: false });
    expect(await getSourceAnchors()).toMatchObject({ maxHr: 191, failed: true });
    expect((await SettingsRepo.get()).heartRate?.maxHr).toBe(190);
  });

  it('zonder koppeling vult hij je rusthartslag toch uit je ochtenden', async () => {
    const today = todayISO();
    await RecoveryMetricsRepo.putAll(Array.from({ length: 16 }, (_, i) => ({ id: `health-connect:${addDays(today, -i)}`, date: addDays(today, -i), restingHeartRate: 50 + (i % 2), source: 'import' as const })));
    const fetchImpl = vi.fn();
    expect(await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).toEqual({ changed: true, maxChanged: false });
    expect(fetchImpl).not.toHaveBeenCalled();
    const settings = await SettingsRepo.get();
    expect(settings.heartRate?.restingHr).toBe(51);
    expect(settings.heartRateHistory).toEqual([{ field: 'restingHr', value: 51, source: 'ochtenden', measuredOn: today, changedOn: today, auto: true }]);
    // Een tweede ronde schrijft niets nieuws.
    expect((await syncSourceAnchors()).changed).toBe(false);
  });

  it('wat je typt terwijl de bron nog antwoordt blijft staan, met je regel in het verloop', async () => {
    await link();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 } });
    // Het venster: de gebruiker schrijft tussen het lezen van de bron en het schrijven van de ronde.
    const fetchImpl = vi.fn(async () => {
      const now = await SettingsRepo.get();
      await SettingsRepo.set(typeAnchor(now, 'lthr', 168, todayISO(), 'labtest', todayISO())!);
      return new Response(JSON.stringify([{ types: ['Run'], lthr: 150, max_hr: 194 }]), { status: 200 });
    });
    expect((await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).maxChanged).toBe(true);
    const settings = await SettingsRepo.get();
    expect(settings.heartRate).toEqual({ lthr: 168, maxHr: 194 });
    const history = settings.heartRateHistory ?? [];
    expect(history.some((e) => e.field === 'lthr' && e.value === 168 && e.source === 'labtest')).toBe(true);
    expect(history.at(-1)).toMatchObject({ field: 'maxHr', value: 194, auto: true });
  });

  it('een maximum dat je in dat venster zelf als labwaarde zet wordt niet overschreven', async () => {
    await link();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 } });
    const fetchImpl = vi.fn(async () => {
      await SettingsRepo.set(typeAnchor(await SettingsRepo.get(), 'maxHr', 188, todayISO(), 'labtest', todayISO())!);
      return new Response(JSON.stringify([{ types: ['Run'], max_hr: 194 }]), { status: 200 });
    });
    expect(await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).toEqual({ changed: false, maxChanged: false });
    const settings = await SettingsRepo.get();
    expect(settings.heartRate?.maxHr).toBe(188);
    expect(settings.heartRateHistory?.at(-1)).toMatchObject({ value: 188, source: 'labtest' });
  });

  it('een geslaagde lezing zonder getal wist het laatst bekende getal niet en verandert niets', async () => {
    await link();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 }, sourceAnchors: 'show' });
    await syncSourceAnchors({ fetchImpl: asFetch(sportSettings(172, 194)) });
    const empty = vi.fn(async () => new Response(JSON.stringify([{ types: ['Ride'], lthr: 160, max_hr: 180 }]), { status: 200 }));
    await SettingsRepo.set({ sourceAnchors: 'auto' });
    expect(await syncSourceAnchors({ fetchImpl: asFetch(empty), force: true })).toEqual({ changed: false, maxChanged: false });
    const kept = await getSourceAnchors();
    expect(kept).toMatchObject({ source: 'intervals.icu', lthr: 172, maxHr: 194 });
    expect(kept?.failed).toBeUndefined();
    // Het oude getal van de bron is deze ronde niet gelezen: je maximum beweegt er niet op.
    expect((await SettingsRepo.get()).heartRate?.maxHr).toBe(190);
  });

  it('een blad met een oude kopie dat vlak na een ronde typt, schrijft de regel van de ronde niet weg', async () => {
    await link();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 } });
    // Het blad hield deze kopie vast toen het openging.
    const stale = await SettingsRepo.get();
    await syncSourceAnchors({ fetchImpl: asFetch(sportSettings(172, 194)) });
    // Gebouwd uit de kopie zou het de regel van de ronde en je maximum terugschrijven.
    const wrong = typeAnchor(stale, 'lthr', 168, todayISO())!;
    expect(wrong.heartRateHistory.some((e) => e.field === 'maxHr' && e.auto)).toBe(false);
    // Gebouwd uit wat er nu staat (zoals het blad het nu doet) blijft de regel staan.
    expect(await patchSettings((s) => typeAnchor(s, 'lthr', 168, todayISO()))).toBe(true);
    const settings = await SettingsRepo.get();
    expect(settings.heartRate).toEqual({ lthr: 168, maxHr: 194 });
    const history = settings.heartRateHistory ?? [];
    expect(history.some((e) => e.field === 'maxHr' && e.value === 194 && e.auto)).toBe(true);
    expect(history.at(-1)).toMatchObject({ field: 'lthr', value: 168, source: 'zelf' });
  });

  it('wat op het toestel staat wordt opgeschoond bij het lezen', () => {
    expect(cleanSourceAnchors({ source: 'intervals.icu', maxHr: 191.4, lthr: 'x', failed: 1 })).toEqual({ source: 'intervals.icu', maxHr: 191, lthr: undefined, readAt: undefined, triedAt: undefined });
    expect(cleanSourceAnchors({ maxHr: 191 })).toBeUndefined();
    expect(cleanSourceAnchors('rommel')).toBeUndefined();
  });
});

describe('de nieuwe velden in een back-up', () => {
  it('een regel voor je rusthartslag met auto en against komt heel terug', () => {
    const rows = [
      { field: 'restingHr', value: 52, source: 'ochtenden', measuredOn: '2026-12-12', changedOn: '2026-12-13', auto: true },
      { field: 'restingHr', value: 47, source: 'zelf', changedOn: '2026-12-13', against: 52 },
      { field: 'restingHr', value: 47, source: 'zelf', changedOn: '2026-12-13', against: 900, auto: 'ja' },
    ];
    const out = migrateHeartRateHistory(rows);
    expect(out.skipped).toBe(0);
    expect(out.list).toEqual([rows[0], rows[1], { field: 'restingHr', value: 47, source: 'zelf', changedOn: '2026-12-13' }]);
  });

  it('een onbekende keuze valt weg en telt; een oude back-up zonder deze velden blijft zoals hij was', () => {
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

// Nagemaakte lopen met een borstband en een tijd per hartslag (geen echte getallen).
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

describe('de ronde met je eigen lopen (I-424 stap 3)', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('stelt je maximum bij naar twee lopen met borstband, zonder koppeling, met een regel in het verloop', async () => {
    const today = todayISO();
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 } });
    await SessionLogsRepo.put(strapRun('a', addDays(today, -30), 196));
    await SessionLogsRepo.put(strapRun('b', addDays(today, -10), 195));
    const fetchImpl = vi.fn();
    expect(await syncSourceAnchors({ fetchImpl: asFetch(fetchImpl) })).toEqual({ changed: true, maxChanged: true });
    expect(fetchImpl).not.toHaveBeenCalled();
    const settings = await SettingsRepo.get();
    expect(settings.heartRate).toEqual({ lthr: 170, maxHr: 196 });
    expect(settings.heartRateHistory?.at(-1)).toMatchObject({ field: 'maxHr', value: 196, source: 'eigen logs', measuredOn: addDays(today, -30), auto: true });
    // Een tweede ronde schrijft niets nieuws.
    expect((await syncSourceAnchors()).changed).toBe(false);
  });

  it('doet niets bij Alleen tonen of Uit, en laat je lopen met rust als de bron uit staat maar je lopen aan', async () => {
    const today = todayISO();
    await SessionLogsRepo.put(strapRun('a', addDays(today, -30), 196));
    await SessionLogsRepo.put(strapRun('b', addDays(today, -10), 195));
    await SettingsRepo.set({ heartRate: { lthr: 170, maxHr: 190 }, ownMaxHr: 'show' });
    expect((await syncSourceAnchors()).changed).toBe(false);
    await SettingsRepo.set({ ownMaxHr: 'auto', sourceAnchors: 'off' });
    expect(await syncSourceAnchors()).toEqual({ changed: true, maxChanged: true });
    expect((await SettingsRepo.get()).heartRate?.maxHr).toBe(196);
  });

  it('een onbekende keuze valt weg bij het inlezen van een back-up en telt', () => {
    const skipped = { n: 0 };
    expect(cleanSettings({ ownMaxHr: 'altijd' }, skipped)).toEqual({});
    expect(skipped.n).toBe(1);
    const fine = { n: 0 };
    expect(cleanSettings({ ownMaxHr: 'show' }, fine)).toEqual({ ownMaxHr: 'show' });
    expect(fine.n).toBe(0);
  });
});
