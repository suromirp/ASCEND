// All points, ids and keys are made up.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { Place } from '../../models/place';

const state = { connection: { athleteId: 'i0', apiKey: 'nep' } as { athleteId: string; apiKey: string } | null, streamsAvailable: undefined as string[] | undefined };
vi.mock('./externalActivities', () => ({
  getConnection: async () => state.connection,
  getWatchState: async () => ({ activities: state.streamsAvailable ? [{ externalId: 'intervals.icu:i1', streamsAvailable: state.streamsAvailable }] : [], history: [] }),
}));

const { wipeAllData } = await import('../core/database');
const { loadPlaces, loadSavedRoutes, savePlace } = await import('../route/places');
const { keepWatchRoute, trackOf, watchRouteLog, watchRouteOffered, TRACK_STREAMS } = await import('./watchRoute');
const { watchRouteLine } = await import('../../engine/route/placeRoutes');

const hill: Place = { id: 'place_hill', name: 'Heuveltop', lat: 51.9, lon: 5.9, source: 'map', createdAt: '2026-11-13' };

const run = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'log_1',
  templateId: 'easy_run',
  type: 'cardio',
  completedDate: '2026-11-28',
  externalId: 'intervals.icu:i1',
  plannedSessionId: 'ps_1',
  cardioData: { environment: 'outdoor', durationMinutes: 40 },
  ...over,
} as SessionLog);

// A loop of about 6 km from the hill, as the source answers.
function answer(lat0 = 51.9, lon0 = 5.9) {
  const lat: number[] = [];
  const lon: number[] = [];
  const alt: number[] = [];
  for (let i = 0; i <= 200; i++) {
    const a = (i / 200) * Math.PI * 2;
    lat.push(lat0 + 0.008 * Math.sin(a));
    lon.push(lon0 + 0.013 * (1 - Math.cos(a)));
    alt.push(40 + 20 * Math.sin(a));
  }
  return [
    { type: 'time', data: lat.map((_, i) => i * 10) },
    { type: 'altitude', data: alt },
    { type: 'latlng', data: lat, data2: lon },
  ];
}

function fetchOf(body: unknown, calls: string[] = []) {
  return (async (url: string) => {
    calls.push(String(url));
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as unknown as typeof fetch;
}

beforeEach(async () => {
  await wipeAllData();
  state.connection = { athleteId: 'i0', apiKey: 'nep' };
  state.streamsAvailable = undefined;
});

describe('the row Bewaar deze route', () => {
  it('only for an outdoor run from the watch, with a connection, and not when the device knows there is no track', async () => {
    expect(watchRouteLog(run())).toBe(true);
    expect(watchRouteLog(run({ cardioData: { environment: 'treadmill', durationMinutes: 40 } } as Partial<SessionLog>))).toBe(false);
    expect(watchRouteLog(run({ externalId: undefined }))).toBe(false);
    expect(await watchRouteOffered(run())).toBe(true);
    state.streamsAvailable = ['time', 'heartRate'];
    expect(await watchRouteOffered(run())).toBe(false);
    state.streamsAvailable = ['time', 'position'];
    expect(await watchRouteOffered(run())).toBe(true);
    state.connection = null;
    expect(await watchRouteOffered(run())).toBe(false);
  });
});

describe('after the tap', () => {
  it('asks only for track and elevation, and keeps only the route at the place where it starts', async () => {
    await savePlace(hill);
    const calls: string[] = [];
    const out = await keepWatchRoute(run(), { fetch: { fetchImpl: fetchOf(answer(), calls) } });
    expect(out.kind).toBe('new');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('types=time,distance,altitude,latlng');
    expect(calls[0]).not.toContain('heartrate');
    const routes = await loadSavedRoutes();
    expect(routes).toHaveLength(1);
    expect(routes[0]).toMatchObject({ placeId: hill.id, source: 'watch', chosenFor: [{ date: '2026-11-28', plannedSessionId: 'ps_1' }] });
    expect(routes[0].name).toMatch(/^Loop \d+,\d km$/);
    expect(routes[0].points.length).toBeLessThanOrEqual(800);
    expect(routes[0].distanceM).toBeGreaterThan(5000);
    expect(watchRouteLine(out)).toBe('Bewaard bij Heuveltop.');
    // A second tap gives no second route.
    expect((await keepWatchRoute(run(), { fetch: { fetchImpl: fetchOf(answer()) } })).kind).toBe('same');
    expect(await loadSavedRoutes()).toHaveLength(1);
  });

  it('no place at the start: nothing kept, after that Bewaar als plek makes place and route together', async () => {
    const out = await keepWatchRoute(run(), { fetch: { fetchImpl: fetchOf(answer(52.3, 4.7)) } });
    expect(out.kind).toBe('none');
    expect(await loadSavedRoutes()).toHaveLength(0);
    const placed = await keepWatchRoute(run(), { asPlace: true, fetch: { fetchImpl: fetchOf(answer(52.3, 4.7)) } });
    expect(placed.kind).toBe('placed');
    const places = await loadPlaces();
    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({ source: 'watch', name: 'Start van je loop, 28 november' });
    expect((await loadSavedRoutes())[0].placeId).toBe(places[0].id);
  });

  it('without a track or without an answer: a line, nothing kept', async () => {
    await savePlace(hill);
    state.streamsAvailable = ['time', 'heartRate'];
    expect((await keepWatchRoute(run(), { fetch: { fetchImpl: fetchOf(answer()) } })).kind).toBe('noTrack');
    state.streamsAvailable = undefined;
    expect((await keepWatchRoute(run(), { fetch: { fetchImpl: fetchOf([{ type: 'time', data: [0, 1, 2] }]) } })).kind).toBe('noTrack');
    const broken = (async () => { throw new TypeError('netwerk'); }) as unknown as typeof fetch;
    const failed = await keepWatchRoute(run(), { fetch: { fetchImpl: broken } });
    expect(failed.kind).toBe('failed');
    expect(watchRouteLine(failed)).toBe('Het spoor kwam niet binnen. Probeer het later nog eens.');
    expect(await loadSavedRoutes()).toHaveLength(0);
  });

  it('the track itself goes into storage nowhere: only route and place', async () => {
    expect(TRACK_STREAMS).toEqual(['time', 'distance', 'altitude', 'position']);
    expect(trackOf(undefined)).toEqual([]);
    const src = (await import('./watchRoute.ts?raw')).default as string;
    expect(src).not.toMatch(/MetaRepo|getDB|saveActivityStreams|putStreams/);
  });
});
