// Bewaar deze route uit een horlogeloop (I-210). Alle punten, ids en sleutels zijn nagemaakt.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionLog } from '../models/training';
import type { Place } from '../models/place';

const state = { connection: { athleteId: 'i0', apiKey: 'nep' } as { athleteId: string; apiKey: string } | null, streamsAvailable: undefined as string[] | undefined };
vi.mock('./externalActivities', () => ({
  getConnection: async () => state.connection,
  getWatchState: async () => ({ activities: state.streamsAvailable ? [{ externalId: 'intervals.icu:i1', streamsAvailable: state.streamsAvailable }] : [], history: [] }),
}));

const { wipeAllData } = await import('./database');
const { loadPlaces, loadSavedRoutes, savePlace } = await import('./places');
const { keepWatchRoute, trackOf, watchRouteLog, watchRouteOffered, TRACK_STREAMS } = await import('./watchRoute');
const { watchRouteLine } = await import('../engine/placeRoutes');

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

// Een lus van ongeveer 6 km vanaf de heuvel, als antwoord van de bron.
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

describe('de rij Bewaar deze route', () => {
  it('alleen bij een loop buiten van het horloge, met koppeling, en niet als het toestel weet dat er geen spoor is', async () => {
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

describe('na de tik', () => {
  it('vraagt alleen spoor en hoogte, en bewaart alleen de route bij de plek waar hij begint', async () => {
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
    // Een tweede tik geeft geen tweede route.
    expect((await keepWatchRoute(run(), { fetch: { fetchImpl: fetchOf(answer()) } })).kind).toBe('same');
    expect(await loadSavedRoutes()).toHaveLength(1);
  });

  it('geen plek bij de start: niets bewaard, daarna Bewaar als plek maakt plek en route samen', async () => {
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

  it('zonder spoor of zonder antwoord: een regel, niets bewaard', async () => {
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

  it('het spoor zelf gaat nergens de opslag in: alleen route en plek', async () => {
    expect(TRACK_STREAMS).toEqual(['time', 'distance', 'altitude', 'position']);
    expect(trackOf(undefined)).toEqual([]);
    const src = (await import('./watchRoute.ts?raw')).default as string;
    expect(src).not.toMatch(/MetaRepo|getDB|saveActivityStreams|putStreams/);
  });
});
