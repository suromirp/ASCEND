import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ensureDefaultTemplates, SessionLogsRepo, SettingsRepo, wipeAllData } from './database';
import { dismissActivity, getWatchState, saveConnection, setWatchUse } from './externalActivities';
import { addOldRuns, fetchOldRunDetails, lookForOldRuns, undoOldRuns } from './oldRuns';
import { migrateOldRunsMonths } from './migrations';
import type { SessionLog } from '../models/training';

// Nagemaakte lopen; niets hiervan hoort bij een echt persoon. Vandaag is in deze tests 7 december 2026.
const TODAY = '2026-12-07';

// Zo geeft intervals.icu een activiteit (integrations/intervalsIcu.ts).
const icu = (id: string, start: string, extra: Record<string, unknown> = {}) => ({
  id, start_date_local: start, type: 'Run', source: 'GARMIN_CONNECT', moving_time: 2400, elapsed_time: 2460, distance: 6500, total_elevation_gain: 20, average_heartrate: 140, ...extra,
});

function fetchWith(body: unknown[]) {
  return vi.fn(async (url: RequestInfo | URL) => new Response(JSON.stringify(String(url).includes('/activities') ? body : []), { status: 200 }));
}

const handLog: SessionLog = {
  id: 'log_hand', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2026-06-10', completedAt: '2026-06-10T19:00:00.000Z',
  variant: 'full', durationMinutes: 41, source: 'manual', cardioData: { durationMinutes: 41, distanceKm: 6.5, source: 'manual' },
};

describe('oudere lopen ophalen', () => {
  beforeEach(async () => {
    await wipeAllData();
    await ensureDefaultTemplates();
    await saveConnection({ athleteId: 'i99999', apiKey: 'nagemaakte-sleutel-0000' });
  });

  it('zegt het zonder koppeling, en als trainingen uit staan', async () => {
    await wipeAllData();
    expect((await lookForOldRuns({ today: TODAY })).status).toBe('not-connected');
    await saveConnection({ athleteId: 'i99999', apiKey: 'nagemaakte-sleutel-0000' });
    await setWatchUse({ activities: false });
    expect((await lookForOldRuns({ today: TODAY, fetchImpl: fetchWith([]) })).status).toBe('off');
  });

  it('vraagt de gekozen periode op tot voor de laatste week', async () => {
    await SettingsRepo.set({ oldRunsMonths: 6 });
    const fetchImpl = fetchWith([]);
    await lookForOldRuns({ today: TODAY, fetchImpl });
    const url = String(fetchImpl.mock.calls.find((c) => String(c[0]).includes('/activities'))?.[0]);
    expect(url).toContain('oldest=2026-06-07');
    expect(url).toContain('newest=2026-11-30');
  });

  it('voegt alleen nieuwe lopen toe, laat bestaande logs staan en schrijft niets dubbel', async () => {
    await SessionLogsRepo.put(handLog);
    const fetchImpl = fetchWith([
      icu('i1', '2026-06-10T07:00:00'),
      icu('i2', '2026-07-01T07:00:00'),
      icu('i3', '2026-07-02T07:00:00', { type: 'Ride' }),
      icu('i4', '2026-12-03T07:00:00'),
    ]);
    const look = await lookForOldRuns({ today: TODAY, fetchImpl });
    expect(look.status).toBe('ok');
    if (look.status !== 'ok') return;
    expect(look.plan.add.map((x) => x.activity.externalId)).toEqual(['intervals.icu:i2']);
    expect(look.plan.already).toBe(1);

    const first = await addOldRuns(look.plan);
    expect(first.added).toHaveLength(1);
    const logs = await SessionLogsRepo.getAll();
    expect(logs).toHaveLength(2);
    expect(logs.find((l) => l.id === 'log_hand')).toEqual(handLog);
    const made = logs.find((l) => l.externalId === 'intervals.icu:i2')!;
    expect(made.plannedSessionId).toBeUndefined();
    expect(made.completedDate).toBe('2026-07-01');
    expect((await getWatchState()).oldRuns).toMatchObject({ added: 1, from: look.plan.from });

    // Nog een keer Toevoegen met hetzelfde voorbeeld (twee tikken, twee tabbladen): er komt niets bij.
    const second = await addOldRuns(look.plan);
    expect(second).toEqual({ added: [], skipped: 1 });
    expect(await SessionLogsRepo.getAll()).toHaveLength(2);
  });

  it('laat weg waar je eerder Niet opslaan op zei', async () => {
    await dismissActivity('intervals.icu:i2');
    const look = await lookForOldRuns({ today: TODAY, fetchImpl: fetchWith([icu('i2', '2026-07-01T07:00:00')]) });
    expect(look.status === 'ok' && look.plan.add).toEqual([]);
  });

  it('meldt een fout van de bron als zin, zonder te gooien', async () => {
    const fetchImpl = vi.fn(async () => new Response('nee', { status: 401 }));
    const look = await lookForOldRuns({ today: TODAY, fetchImpl });
    expect(look.status).toBe('error');
  });

  it('telt de details, ook als een loop geen reeks heeft', async () => {
    const look = await lookForOldRuns({ today: TODAY, fetchImpl: fetchWith([icu('i2', '2026-07-01T07:00:00')]) });
    if (look.status !== 'ok') throw new Error('geen voorbeeld');
    const { added } = await addOldRuns(look.plan);
    const steps: number[] = [];
    const tally = await fetchOldRunDetails(added, { onStep: (t) => steps.push(t.done) });
    expect(steps).toEqual([1]);
    expect(tally).toMatchObject({ done: 1, total: 1, withSeries: 0, withStrap: 0 });
  });

  it('kijkt bij Toevoegen opnieuw naar Niet opslaan en naar een handlog van intussen', async () => {
    const look = await lookForOldRuns({ today: TODAY, fetchImpl: fetchWith([icu('i1', '2026-06-10T07:00:00'), icu('i2', '2026-07-01T07:00:00')]) });
    if (look.status !== 'ok') throw new Error('geen voorbeeld');
    expect(look.plan.add).toHaveLength(2);
    // Tussen het voorbeeld en Toevoegen: een handlog voor de eerste loop en Niet opslaan op de tweede.
    await SessionLogsRepo.put(handLog);
    await dismissActivity('intervals.icu:i2');
    const result = await addOldRuns(look.plan);
    expect(result).toEqual({ added: [], skipped: 2 });
    expect(await SessionLogsRepo.getAll()).toEqual([handLog]);
    expect((await getWatchState()).oldRuns).toBeUndefined();
  });

  it('bewaart de toegevoegde logs, en Ongedaan maken haalt alleen de losse en onbewerkte weg', async () => {
    const look = await lookForOldRuns({ today: TODAY, fetchImpl: fetchWith([icu('i1', '2026-06-10T07:00:00'), icu('i2', '2026-07-01T07:00:00'), icu('i3', '2026-08-01T07:00:00')]) });
    if (look.status !== 'ok') throw new Error('geen voorbeeld');
    await addOldRuns(look.plan);
    const note = (await getWatchState()).oldRuns!;
    expect(note.logs).toHaveLength(3);
    const logs = await SessionLogsRepo.getAll();
    expect(note.logs.map((l) => l.id).sort()).toEqual(logs.map((l) => l.id).sort());

    // Een loop gekoppeld, een loop van een gevoel voorzien, een loop met details erbij (telt niet als bewerkt).
    const byExt = (id: string) => logs.find((l) => l.externalId === `intervals.icu:${id}`)!;
    await SessionLogsRepo.put({ ...byExt('i1'), plannedSessionId: 'ps_nagemaakt' });
    await SessionLogsRepo.put({ ...byExt('i2'), rpe: 5 });
    await SessionLogsRepo.put({ ...byExt('i3'), detail: {} as SessionLog['detail'] });

    expect(await undoOldRuns()).toEqual({ removed: 1, kept: 2 });
    const left = await SessionLogsRepo.getAll();
    expect(left.map((l) => l.externalId).sort()).toEqual(['intervals.icu:i1', 'intervals.icu:i2']);
    const after = (await getWatchState()).oldRuns!;
    expect(after.added).toBe(2);
    expect(after.logs).toEqual([]);
    // Nog een keer: er is niets meer om weg te halen.
    expect(await undoOldRuns()).toEqual({ removed: 0, kept: 0 });
  });

  it('stopt de details bij de eerste wacht even van de bron', async () => {
    const body = [icu('i1', '2026-06-10T07:00:00', { stream_types: ['heartrate', 'time'] }), icu('i2', '2026-07-01T07:00:00', { stream_types: ['heartrate', 'time'] })];
    const look = await lookForOldRuns({ today: TODAY, fetchImpl: fetchWith(body) });
    if (look.status !== 'ok') throw new Error('geen voorbeeld');
    const { added } = await addOldRuns(look.plan);
    expect(added).toHaveLength(2);
    const fetchImpl = vi.fn(async (url: RequestInfo | URL) =>
      String(url).includes('/streams') ? new Response('te veel', { status: 429 }) : new Response('[]', { status: 200 }));
    const tally = await fetchOldRunDetails(added, { fetchImpl, skipWeather: true });
    expect(tally).toMatchObject({ done: 0, total: 2, stopped: 'rate' });
    expect(fetchImpl.mock.calls.filter((c) => String(c[0]).includes('/streams'))).toHaveLength(1);
  });
});

describe('de instelling in een back-up', () => {
  it('houdt alleen 3, 6, 12 of 24 maanden', () => {
    expect(migrateOldRunsMonths(undefined)).toEqual({ skipped: 0 });
    expect(migrateOldRunsMonths(24)).toEqual({ value: 24, skipped: 0 });
    expect(migrateOldRunsMonths(5)).toEqual({ skipped: 1 });
    expect(migrateOldRunsMonths('12')).toEqual({ skipped: 1 });
  });
});
