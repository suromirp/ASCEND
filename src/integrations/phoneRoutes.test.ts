import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteAnswer, RouteFn, RoutePoint } from '../models/route';

const native = vi.hoisted(() => ({ check: vi.fn(), ask: vi.fn(), fetch: vi.fn(), look: vi.fn(), addListener: vi.fn(async () => ({ remove: async () => undefined })) }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, isPluginAvailable: (name: string) => name === 'PhoneRoutes' }, registerPlugin: () => native }));

// Made up, in the sea.
const A: RoutePoint = { lat: 53.5, lon: 3.5 };
const B: RoutePoint = { lat: 53.51, lon: 3.51 };
const list = (over: object = {}) => JSON.stringify({ format: 1, made: '2026-12-30', squares: [[3, 53]], files: [{ name: 'a.rd5', bytes: 60 }, { name: 'b.rd5', bytes: 40 }], ...over });
const line = (...points: RoutePoint[]) => ({ status: 200, text: JSON.stringify({ features: [{ properties: { voicehints: [] }, geometry: { coordinates: points.map((p) => [p.lon, p.lat, 1]) } }] }) });

async function load(ready: string | undefined = list()) {
  vi.resetModules();
  native.check.mockResolvedValue({ ready, have: 0, fetching: false, metered: false });
  native.ask.mockReset();
  return { phone: await import('./phoneRoutes'), brouter: await import('./brouter') };
}

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});

// The waits between two questions are measured on the real clock.
beforeEach(() => { vi.useRealTimers(); });

describe('the list of the data', () => {
  it('reads date, size and squares, and refuses what it does not know', async () => {
    const { phone } = await load();
    expect(phone.readList(list())).toEqual({ made: '2026-12-30', bytes: 100, squares: [[3, 53]] });
    for (const bad of [undefined, 'x', '{}', list({ format: 2 }), list({ files: [{}] }), list({ squares: [[3]] })]) expect(phone.readList(bad)).toBeUndefined();
  });
  it('stands in a release of its own, never the one of the app', async () => {
    const { phone } = await load();
    expect(phone.dataBase('https://github.com/a/b/releases/latest')).toBe('https://github.com/a/b/releases/download/routes-nl/');
    expect(phone.dataBase('')).toBe('');
    expect(phone.dataBase('https://example.org/releases/latest')).toBe('');
  });
});

describe('a route on the phone', () => {
  const online = (answer: RouteAnswer) => vi.fn<RouteFn>(async () => answer);
  const offline = () => online({ ok: false, reason: 'offline' });

  it('asks the same question as online, and the network not at all', async () => {
    const { brouter } = await load();
    native.ask.mockResolvedValue(line(A, B, A));
    const net = offline();
    const found = await brouter.phoneFirst(net)([A, B, A]);
    expect(found.ok && found.line.points).toHaveLength(3);
    expect(net).not.toHaveBeenCalled();
    expect(`https://brouter.de/brouter?${native.ask.mock.calls[0][0].query}`).toBe(brouter.brouterUrl([A, B, A]));
    expect(native.ask.mock.calls[0][0].limitMs).toBe(1500);
  });
  it('gives a long hike more time', async () => {
    const { brouter } = await load(list({ squares: [[3, 53], [4, 53]] }));
    native.ask.mockResolvedValue(line(A, { lat: 53.5, lon: 4.5 }));
    await brouter.phoneFirst(offline())([A, { lat: 53.5, lon: 4.5 }]);
    expect(native.ask.mock.calls[0][0].limitMs).toBe(6000);
  });
  it('goes online outside the data, without data, and when you chose so', async () => {
    const far = { lat: 47.5, lon: 10.5 };
    for (const [ready, points] of [[list(), [A, far]], [undefined, [A, B]]] as const) {
      const { brouter } = await load(ready ?? 'none');
      const net = offline();
      await brouter.phoneFirst(net)([...points]);
      expect(net).toHaveBeenCalledTimes(1);
      expect(native.ask).not.toHaveBeenCalled();
    }
    const { brouter, phone } = await load();
    phone.setRoutesOnline(true);
    const net = offline();
    await brouter.phoneFirst(net)([A, B]);
    expect(net).toHaveBeenCalledTimes(1);
    phone.setRoutesOnline(false);
    expect(phone.phoneCovers([A, B])).toBe(true);
  });
  it('does not take a route that stops short, and says its own reason without internet', async () => {
    const { brouter } = await load();
    native.ask.mockResolvedValue(line(A, { lat: 53.5005, lon: 3.5 }));
    expect(await brouter.phoneFirst(offline())([A, B])).toEqual({ ok: false, reason: 'error' });
    const good: RouteAnswer = { ok: true, line: { source: 'valhalla', points: [A, B] } };
    expect(await brouter.phoneFirst(online(good))([A, B])).toBe(good);
    native.ask.mockRejectedValue(new Error('gone'));
    expect(await brouter.phoneFirst(offline())([A, B])).toEqual({ ok: false, reason: 'timeout' });
  });
  it('a point without a path has none online either', async () => {
    const { brouter } = await load();
    native.ask.mockResolvedValue({ status: 400, text: 'via1-position not mapped in existing datafile' });
    const net = offline();
    expect(await brouter.phoneFirst(net)([A, B, A])).toEqual({ ok: false, reason: 'unmapped', waypoint: 1 });
    expect(net).not.toHaveBeenCalled();
  });
  it('knows the turns, and asks online when it does not', async () => {
    const { brouter } = await load();
    const fetchImpl = vi.fn(async () => new Response('', { status: 503 }));
    native.ask.mockResolvedValue(line(A, B));
    expect(await brouter.brouterTurns([A, B], { fetchImpl })).toMatchObject({ ok: true, line: { hints: [] } });
    expect(native.ask.mock.calls[0][0].query).toContain('profile:turnInstructionMode=2');
    expect(fetchImpl).not.toHaveBeenCalled();
    native.ask.mockResolvedValue({ status: 500, text: 'broken' });
    expect(await brouter.brouterTurns([A, B], { fetchImpl })).toEqual({ ok: false, reason: 'busy' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
  it('a question the phone could not answer goes out one per second, and only when it may', async () => {
    const { brouter, phone } = await load();
    await phone.wakePhoneRoutes();
    native.ask.mockResolvedValue({ status: 500, text: 'broken' });
    const at: number[] = [];
    const fetchImpl = vi.fn(async () => { at.push(Date.now()); return new Response('', { status: 503 }); });
    const mayGoOnline = () => true;
    const goesOut = vi.fn();
    await Promise.all([0, 1].map(() => brouter.brouterTurns([A, B], { fetchImpl, mayGoOnline, goesOut })));
    expect(at[1] - at[0]).toBeGreaterThanOrEqual(990);
    // Told once per request, though it was asked again after the wait.
    expect(goesOut).toHaveBeenCalledTimes(2);
    await brouter.brouterTurns([A, B], { fetchImpl, mayGoOnline: () => false });
    expect(at).toHaveLength(2);
  });
  it('data that comes in while questions wait never locks the gate', async () => {
    const { brouter, phone } = await load();
    let ready: (at: unknown) => void = () => undefined;
    const good = await native.check();
    native.check.mockImplementationOnce(() => new Promise((resolve) => { ready = resolve; }));
    native.ask.mockResolvedValue({ status: 500, text: 'broken' });
    const fetchImpl = vi.fn(async () => new Response('', { status: 503 }));
    const waiting = [0, 1].map(() => brouter.brouterTurns([A, B], { fetchImpl }));
    ready(good);
    await phone.wakePhoneRoutes();
    waiting.push(brouter.brouterTurns([A, B], { fetchImpl }));
    expect(await Promise.all(waiting)).toHaveLength(3);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    // Between two questions to the phone itself nothing waits.
    native.ask.mockResolvedValue(line(A, B));
    const began = Date.now();
    for (let i = 0; i < 3; i++) await brouter.brouterTurns([A, B], { fetchImpl });
    expect(Date.now() - began).toBeLessThan(500);
  });
  it('asks the phone again when it was too slow at the start', async () => {
    const { phone } = await load();
    native.check.mockRejectedValueOnce(new Error('slow'));
    await phone.wakePhoneRoutes();
    expect(phone.phoneCovers([A])).toBe(false);
    await phone.wakePhoneRoutes();
    expect(phone.phoneCovers([A])).toBe(true);
  });
  it('without internet the answer of the phone holds, and only a place it does not know has no ways', async () => {
    const { brouter, phone } = await load();
    vi.stubGlobal('navigator', { onLine: false });
    native.ask.mockResolvedValue({ status: 400, text: 'to-position not mapped in existing datafile' });
    expect(await brouter.brouterTurns([A, B])).toEqual({ ok: false, reason: 'none' });
    expect(phone.noWaysHere([A, B])).toBe(false);
    expect(phone.noWaysHere([{ lat: 47.5, lon: 10.5 }])).toBe(true);
    vi.unstubAllGlobals();
  });
});
