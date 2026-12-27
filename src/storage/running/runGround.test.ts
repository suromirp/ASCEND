// All points, ids and keys are made up.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import type { RoutePoint } from '../../models/route';
import type { GroundAlong } from '../../integrations/groundTiles';

const state = { connection: { athleteId: 'i0', apiKey: 'nep' } as { athleteId: string; apiKey: string } | null, streamsAvailable: undefined as string[] | undefined };
vi.mock('../integrations/externalActivities', () => ({
  getConnection: async () => state.connection,
  getWatchState: async () => ({ use: { activities: true, details: true }, activities: state.streamsAvailable ? [{ externalId: 'intervals.icu:i1', streamsAvailable: state.streamsAvailable }] : [], history: [] }),
}));

const { SessionLogsRepo, SettingsRepo, wipeAllData } = await import('../core/database');
const { grantRouteConsent } = await import('../route/routeProposal');
const { answerGroundStored, attachGroundFromStreams, ensureRunGround, GROUND_BACKFILL } = await import('./runGround');

const TODAY = '2026-11-09';
const log = (over: Partial<SessionLog> = {}): SessionLog => ({ id: 'log_1', templateId: 'tpl_easy_run', type: 'cardio', sport: 'running', completedDate: '2026-11-05', completedAt: '2026-11-05T08:00:00.000Z', variant: 'custom', durationMinutes: 40, source: 'garmin', externalId: 'intervals.icu:i1', cardioData: { durationMinutes: 40, distanceKm: 4, environment: 'outdoor', source: 'garmin' }, ...over });

// 4 km along a line in the sea.
const LAT = Array.from({ length: 101 }, () => 0.5);
const LON = Array.from({ length: 101 }, (_, i) => 0.5 + i * 0.00036);
const DIST = LAT.map((_, i) => i * 40);
const TIME = LAT.map((_, i) => i * 24);
const streams: StreamSet = { timeSec: TIME, distanceM: DIST, position: { lat: LAT, lon: LON } };
const source = (calls: string[] = [], body: unknown = [{ type: 'time', data: TIME }, { type: 'distance', data: DIST }, { type: 'latlng', data: LAT, data2: LON }], status = 200) =>
  (async (url: string) => { calls.push(String(url)); return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }); }) as unknown as typeof fetch;

const found: GroundAlong = { ok: true, paved: 0.3, unpaved: 0.5 };
const ground = (answer: GroundAlong = found) => vi.fn(async () => answer);
const only = async () => (await SessionLogsRepo.getAll())[0];

beforeEach(async () => {
  await wipeAllData();
  await grantRouteConsent();
  state.connection = { athleteId: 'i0', apiKey: 'nep' };
  state.streamsAvailable = undefined;
});

describe('while the track is in memory', () => {
  it('adds the shares and nothing else: no point, no measured number changed', async () => {
    await SessionLogsRepo.put(log());
    expect(await attachGroundFromStreams(log(), streams, { ground: ground() })).toBe(true);
    const after = await only();
    expect(after.ground).toMatchObject({ version: 1, wholeKm: 4, wholeMinutes: 40, paved: 0.3, unpaved: 0.5 });
    expect(Object.keys(after.ground!).sort()).toEqual(['builtAt', 'paved', 'unpaved', 'version', 'wholeKm', 'wholeMinutes']);
    expect({ ...after, ground: undefined }).toEqual({ ...log(), ground: undefined });
    const again = ground();
    expect(await attachGroundFromStreams(after, streams, { ground: again })).toBe(false);
    expect(again).not.toHaveBeenCalled();
  });

  it('asks nothing without a yes to the first route question, with the setting off, or on a treadmill', async () => {
    const asked = ground();
    await SettingsRepo.set({ runGround: false });
    await SessionLogsRepo.put(log());
    expect(await attachGroundFromStreams(log(), streams, { ground: asked })).toBe(false);
    await wipeAllData();
    await SessionLogsRepo.put(log());
    expect(await attachGroundFromStreams(log(), streams, { ground: asked })).toBe(false);
    await grantRouteConsent();
    const mill = log({ cardioData: { durationMinutes: 40, distanceKm: 4, environment: 'treadmill', source: 'garmin' } });
    expect(await attachGroundFromStreams(mill, streams, { ground: asked })).toBe(false);
    expect(asked).not.toHaveBeenCalled();
  });

  it('a run without a track is remembered, a map that does not answer is not', async () => {
    await SessionLogsRepo.put(log());
    expect(await attachGroundFromStreams(log(), streams, { ground: ground({ ok: false, reason: 'failed' }) })).toBe(false);
    expect((await only()).groundTried).toBeUndefined();
    expect(await attachGroundFromStreams(log(), { ...streams, position: undefined }, { ground: ground() })).toBe(false);
    expect((await only()).groundTried).toBeDefined();
  });

  it('a correction at the source in the meantime wins: nothing is written for other totals', async () => {
    await SessionLogsRepo.put(log({ cardioData: { durationMinutes: 40, distanceKm: 5, environment: 'outdoor', source: 'garmin' } }));
    expect(await attachGroundFromStreams(log(), streams, { ground: ground() })).toBe(false);
    expect((await only()).ground).toBeUndefined();
  });
});

describe('the start and the finish', () => {
  it('the real last place goes along, also when the steps of 20 m stop just before it', async () => {
    const seen: RoutePoint[][] = [];
    const looking = async (points: readonly RoutePoint[]) => { seen.push([...points]); return found; };
    // 15 m past the last whole step.
    const past = { ...streams, distanceM: [...DIST.slice(0, -1), 3975 + 20], position: { lat: LAT, lon: [...LON.slice(0, -1), 0.60001] } };
    await SessionLogsRepo.put(log());
    await attachGroundFromStreams(log(), past, { ground: looking });
    expect(seen[0][0]).toEqual({ lat: 0.5, lon: 0.5 });
    expect(seen[0].at(-1)).toEqual({ lat: 0.5, lon: 0.60001 });
  });
});

describe('older runs, once', () => {
  it('fetches only the track, adds the shares, and asks nothing the second time', async () => {
    await SessionLogsRepo.put(log());
    const calls: string[] = [];
    expect(await ensureRunGround({ today: TODAY, ground: ground(), fetch: { fetchImpl: source(calls) } })).toBe(true);
    expect((await only()).ground).toMatchObject({ paved: 0.3, unpaved: 0.5 });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain('latlng');
    expect(calls[0]).not.toContain('heartrate');
    expect(await ensureRunGround({ today: TODAY, ground: ground(), fetch: { fetchImpl: source(calls) } })).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it('leaves alone what is too old, by hand, of another sport or without a link', async () => {
    const calls: string[] = [];
    const run = () => ensureRunGround({ today: TODAY, ground: ground(), fetch: { fetchImpl: source(calls) } });
    await SessionLogsRepo.put(log({ completedDate: '2026-06-05', completedAt: '2026-06-05T08:00:00.000Z' }));
    await SessionLogsRepo.put(log({ id: 'log_2', externalId: undefined, source: 'manual' }));
    await SessionLogsRepo.put(log({ id: 'log_3', sport: 'hiking' }));
    expect(await run()).toBe(false);
    state.connection = null;
    await SessionLogsRepo.put(log({ id: 'log_4' }));
    expect(await run()).toBe(false);
    expect(calls).toEqual([]);
  });

  it('does not ask for a track the source says it does not have, and remembers that', async () => {
    state.streamsAvailable = ['time', 'distance'];
    await SessionLogsRepo.put(log());
    const calls: string[] = [];
    expect(await ensureRunGround({ today: TODAY, ground: ground(), fetch: { fetchImpl: source(calls) } })).toBe(false);
    expect(calls).toEqual([]);
    expect((await only()).groundTried).toBeDefined();
  });

  it('a run the source no longer has does not hold up the older ones', async () => {
    await SessionLogsRepo.put(log({ id: 'log_new', externalId: 'intervals.icu:gone', completedDate: '2026-11-07', completedAt: '2026-11-07T08:00:00.000Z' }));
    await SessionLogsRepo.put(log());
    const fetchImpl = (async (url: string) => (String(url).includes('gone') ? new Response('', { status: 404 }) : source()(url))) as unknown as typeof fetch;
    expect(await ensureRunGround({ today: TODAY, ground: ground(), fetch: { fetchImpl } })).toBe(true);
    expect((await SessionLogsRepo.getAll()).filter((l) => l.ground).map((l) => l.id)).toEqual(['log_1']);
  });

  it('takes a few per opening, newest first, and stops at the first failure', async () => {
    for (let i = 1; i <= 9; i++) await SessionLogsRepo.put(log({ id: `log_${i}`, externalId: `intervals.icu:i${i}`, completedDate: `2026-11-0${i}`, completedAt: `2026-11-0${i}T08:00:00.000Z` }));
    const failing = ground({ ok: false, reason: 'failed' });
    expect(await ensureRunGround({ today: TODAY, ground: failing, fetch: { fetchImpl: source() } })).toBe(false);
    expect(failing).toHaveBeenCalledTimes(1);
    expect(await ensureRunGround({ today: TODAY, ground: ground(), fetch: { fetchImpl: source() } })).toBe(true);
    const done = (await SessionLogsRepo.getAll()).filter((l) => l.ground).map((l) => l.id).sort();
    expect(done).toEqual(['log_4', 'log_5', 'log_6', 'log_7', 'log_8', 'log_9'].slice(-GROUND_BACKFILL.maxLogs));
  });
});

describe('"Waar liep je?"', () => {
  it('stands beside the log, can be changed, and the same tap takes it away', async () => {
    await SessionLogsRepo.put(log());
    expect(await answerGroundStored('log_1', 'road')).toBe(true);
    expect(await only()).toEqual(log({ groundAnswer: 'road' }));
    await answerGroundStored('log_1', 'trail');
    expect((await only()).groundAnswer).toBe('trail');
    await answerGroundStored('log_1', 'trail');
    expect(await only()).toEqual(log());
    expect(await answerGroundStored('gone', 'road')).toBe(false);
  });

  it('is kept when the shares of the map come later', async () => {
    await SessionLogsRepo.put(log({ groundAnswer: 'road' }));
    await ensureRunGround({ today: TODAY, ground: ground(), fetch: { fetchImpl: source() } });
    expect(await only()).toMatchObject({ groundAnswer: 'road', ground: { unpaved: 0.5 } });
  });
});
