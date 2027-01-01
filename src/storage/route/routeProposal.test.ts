import { describe, expect, it, vi } from 'vitest';
import type { RouteFn, RoutePoint, RouteProposal } from '../../models/route';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { findOtherLoop, findRoutes, searchBudget, PROPOSAL_LIMIT_MS } from './routeProposal';
import { createGate, routeWithFallback } from '../../integrations/routing';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { routeTarget } from '../../engine/route/routeTarget';
import { searchTarget } from '../../engine/route/routeAdjust';
import { MAX_ROUTE_CALLS } from '../../engine/route/planner/planInput';
import type { NearbyTerrain } from '../../models/nearbyTerrain';
import { saveRouteGpx } from './routeFile';
import { NameTakenError } from '../../engine/integrations/autoBackup';
import type { AppBackupFolder } from '../../integrations/backupFolder';

// Made-up place.
const place = { lat: 52.123456, lon: 5.654321 };
const target = { distanceKm: 6, ascentM: 0 };

const straight: RouteFn = async (waypoints) => ({ ok: true, line: { source: 'brouter', points: waypoints.flatMap((w, i) => (i === 0 ? [w] : [{ lat: (w.lat + waypoints[i - 1].lat) / 2, lon: (w.lon + waypoints[i - 1].lon) / 2 }, w])) } });

describe('findRoutes', () => {
  it('Waar je nu bent: the steps in order, and the hills around the point to three decimals', async () => {
    const here = { lat: 52.12789, lon: 5.65123 };
    const steps: string[] = [];
    const terrain = vi.fn(async () => undefined);
    const found = await findRoutes(place, target, { route: straight, terrain, offline: () => false, onStep: (s) => steps.push(s), terrainAt: { lat: 52.128, lon: 5.651 } }, here);
    expect(found.kind).toBe('plans');
    expect(steps).toEqual(['terrain', 'routes']);
    expect(terrain).toHaveBeenCalledWith({ name: '', lat: 52.128, lon: 5.651 }, true);
  });

  it('without a network: no step, the line right away', async () => {
    const onStep = vi.fn();
    expect(await findRoutes(place, target, { route: straight, terrain: async () => undefined, offline: () => true, onStep })).toEqual({ kind: 'offline' });
    expect(onStep).not.toHaveBeenCalled();
  });

  it('without a network but with the routes on the phone: a loop, on the hills kept here, without waiting for newer ones', async () => {
    const kept: NearbyTerrain = { place: { name: '', lat: 52.12, lon: 5.65 }, radiusM: 5000, fetchedAt: '2020-01-01T00:00:00Z', features: [] } as unknown as NearbyTerrain;
    const seen: unknown[] = [];
    const never = vi.fn(() => new Promise<undefined>(() => undefined));
    const found = await findRoutes(place, target, { route: straight, offline: () => true, onPhone: () => true, terrain: never, cachedTerrain: async () => kept, onSketch: (s) => { if (s.features) seen.push(s.features); } });
    expect(found.kind).toBe('plans');
    expect(never).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([kept.features]);
  });

  it('with the routes on the phone but no hills kept: it still asks for them', async () => {
    const terrain = vi.fn(async () => undefined);
    const found = await findRoutes(place, target, { route: straight, offline: () => false, onPhone: () => true, terrain, cachedTerrain: async () => undefined });
    expect(found.kind).toBe('plans');
    expect(terrain).toHaveBeenCalledTimes(1);
  });

  it('closing the panel while searching: no next step and no call anymore', async () => {
    const stop = new AbortController();
    const route = vi.fn(straight);
    const steps: string[] = [];
    const terrain = async () => { stop.abort(); return undefined; };
    await findRoutes(place, target, { route, terrain, offline: () => false, signal: stop.signal, onStep: (s) => steps.push(s) });
    expect(steps).toEqual(['terrain']);
    expect(route).not.toHaveBeenCalled();
  });

  it('without a network: a neat silence, without a single call', async () => {
    const route = vi.fn(straight);
    const terrain = vi.fn(async () => undefined);
    expect(await findRoutes(place, target, { route, terrain, offline: () => true })).toEqual({ kind: 'offline' });
    expect(route).not.toHaveBeenCalled();
    expect(terrain).not.toHaveBeenCalled();
  });

  it('only the rounded place goes to the route planner and to the map', async () => {
    const seen: RoutePoint[] = [];
    const route: RouteFn = async (w) => { seen.push(...w); return straight(w); };
    const terrain = vi.fn(async () => undefined);
    const found = await findRoutes(place, target, { route, terrain, offline: () => false });
    expect(found.kind).toBe('plans');
    expect(terrain).toHaveBeenCalledWith({ name: '', lat: 52.12, lon: 5.65 }, false);
    expect(JSON.stringify(seen)).not.toContain('52.123456');
    expect(JSON.stringify(seen)).not.toContain('5.654321');
    expect(seen[0]).toEqual({ lat: 52.12, lon: 5.65 });
  });

  it('with Precies the starting point goes precisely to the route planner, and the map searches around that point', async () => {
    const exact = { lat: 52.12789, lon: 5.65123 };
    const seen: RoutePoint[] = [];
    const route: RouteFn = async (w) => { seen.push(...w); return straight(w); };
    const terrain = vi.fn(async () => undefined);
    const found = await findRoutes({ lat: 50.5, lon: 4.5 }, target, { route, terrain, offline: () => false }, exact);
    expect(found.kind).toBe('plans');
    expect(seen[0]).toEqual(exact);
    expect(terrain).toHaveBeenCalledWith({ name: '', ...exact }, true);
    expect(terrain).toHaveBeenCalledTimes(1);
  });

  it('without Precies the starting point stays rounded, also when there is another point', async () => {
    const seen: RoutePoint[] = [];
    const route: RouteFn = async (w) => { seen.push(...w); return straight(w); };
    await findRoutes(place, target, { route, terrain: async () => undefined, offline: () => false });
    expect(seen[0]).toEqual({ lat: 52.12, lon: 5.65 });
  });

  it('without hills and paths it still searches, and an error at the map is no error of the route', async () => {
    const found = await findRoutes(place, target, { route: straight, terrain: async () => { throw new Error('kaart stuk'); }, offline: () => false });
    expect(found.kind === 'plans' && found.plans.adventure.ok).toBe(true);
  });

  it('has a limit in time', async () => {
    const never: RouteFn = () => new Promise(() => undefined);
    expect(await findRoutes(place, target, { route: never, terrain: async () => undefined, offline: () => false, limitMs: 30 })).toEqual({ kind: 'timeout' });
  });

  it('after the time limit or after closing no call goes out anymore', async () => {
    let calls = 0;
    let release: () => void = () => undefined;
    const slow: RouteFn = async () => {
      calls++;
      await new Promise<void>((r) => { release = r; });
      return { ok: false, reason: 'error' };
    };
    expect(await findRoutes(place, target, { route: slow, terrain: async () => undefined, offline: () => false, limitMs: 20 })).toEqual({ kind: 'timeout' });
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toBe(1);

    const stop = new AbortController();
    stop.abort();
    const route = vi.fn(straight);
    await findRoutes(place, target, { route, terrain: async () => undefined, offline: () => false, signal: stop.signal });
    expect(route).not.toHaveBeenCalled();
  });

  it('passes on what was on the map, without an extra call', async () => {
    const hills: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: 52.12, lon: 5.65 }, radiusM: 3000, features: [
      { kind: 'hill', lat: 52.13, lon: 5.66, distanceM: 1300, heightM: 24 },
      { kind: 'hill', lat: 52.11, lon: 5.64, distanceM: 1300, heightM: 6 },
    ] };
    const route = vi.fn(straight);
    const terrain = vi.fn(async () => hills);
    const found = await findRoutes(place, { distanceKm: 10.5, ascentM: 300 }, { route, terrain, offline: () => false });
    expect(found.kind === 'plans' && found.plans.found).toEqual({ hills: 1, unknown: 0, lower: 1, tallestM: 24, radiusM: 3000 });
    expect(terrain).toHaveBeenCalledTimes(1);
    expect(route.mock.calls.length).toBeLessThanOrEqual(2 * MAX_ROUTE_CALLS);
    // Offline or past the limit: no plans, so no count either.
    expect(await findRoutes(place, target, { route, terrain, offline: () => true })).toEqual({ kind: 'offline' });
    const never: RouteFn = () => new Promise(() => undefined);
    expect(await findRoutes(place, target, { route: never, terrain, offline: () => false, limitMs: 30 })).toEqual({ kind: 'timeout' });
  });

  it('the limit divided: hills and paths at most 10 s, the route planner until a second before the limit', () => {
    expect(searchBudget(PROPOSAL_LIMIT_MS)).toEqual({ terrainMs: 10_000, cacheMs: 2_000, routesUntilMs: 29_000 });
  });

  it('weak signal: a slow map does not hold up the route planner, and what was kept counts', async () => {
    const hills: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: 52.12, lon: 5.65 }, radiusM: 3000, features: [{ kind: 'hill', lat: 52.13, lon: 5.66, distanceM: 1300, heightM: 24 }] };
    const steps: string[] = [];
    const slowMap = vi.fn(() => new Promise<NearbyTerrain | undefined>(() => undefined));
    const found = await findRoutes(place, { distanceKm: 10.5, ascentM: 300 }, { route: straight, terrain: slowMap, cachedTerrain: async () => hills, offline: () => false, limitMs: 300, onStep: (s) => steps.push(s) });
    expect(steps).toEqual(['terrain', 'routes']);
    expect(found.kind === 'plans' && found.plans.found?.hills).toBe(1);
  });

  it('weak signal: when the time is up, the loop that was already there stays, instead of nothing', async () => {
    // A fake clock: with the real one only 200 ms lay between the end of the router and the
    // limit of the whole search, and under load the limit sometimes came first.
    vi.useFakeTimers();
    try {
      let calls = 0;
      // The first request answers at once, after that every request hangs.
      const route: RouteFn = (w, o) => (calls++ === 0 ? straight(w, o) : new Promise(() => undefined));
      let found: Awaited<ReturnType<typeof findRoutes>> | undefined;
      void findRoutes(place, target, { route, terrain: async () => undefined, offline: () => false, limitMs: 1000 }).then((f) => { found = f; });
      // Up to just before the limit: by then the planner is done with what it had.
      await vi.advanceTimersByTimeAsync(999);
      expect(found?.kind).toBe('plans');
      if (found?.kind !== 'plans') return;
      expect(found.plans.adventure.ok).toBe(true);
      expect(found.plans.simple.ok ? 'ok' : found.plans.simple.reason).toBe('timeout');
    } finally {
      vi.useRealTimers();
    }
  });

  it('after the limit the gate does not ask the second source anymore, and an error of a source is no time limit', async () => {
    const second = vi.fn(straight);
    const hanging: RouteFn = () => new Promise(() => undefined);
    let stop = false;
    const route = routeWithFallback([hanging, second], createGate(0), () => stop);
    const found = await findRoutes(place, target, { route: (w, o) => route(w, o), terrain: async () => undefined, offline: () => false, limitMs: 300 });
    stop = true;
    expect(found).toEqual({ kind: 'timeout' });
    expect(second).not.toHaveBeenCalled();

    const broken: RouteFn = async () => { throw new Error('stuk'); };
    const failed = await findRoutes(place, target, { route: broken, terrain: async () => undefined, offline: () => false });
    expect(failed.kind === 'plans' && !failed.plans.adventure.ok && failed.plans.adventure.reason).toBe('error');
  });

  it('if the network drops out halfway, that is the outcome', async () => {
    const gone: RouteFn = async () => ({ ok: false, reason: 'offline' });
    expect(await findRoutes(place, target, { route: gone, terrain: async () => undefined, offline: () => false })).toEqual({ kind: 'offline' });
  });
});

describe('the GPX file in the folder of the app', () => {
  const folder = (over: Partial<AppBackupFolder>): AppBackupFolder => ({
    platform: 'app', access: async () => 'ready', requestAccess: async () => true, where: async () => ({ kind: 'folder', label: 'x' }),
    exists: async () => false, write: async () => undefined, verify: async () => true, remove: async () => undefined, installId: async () => 'i', ...over,
  } as AppBackupFolder);

  it('writes under a free name and never replaces an existing file', async () => {
    const write = vi.fn(async (name: string) => { if (name.endsWith('-2.gpx')) throw new NameTakenError(name); });
    const out = await saveRouteGpx('<gpx/>', 'simple', '2026-11-09', folder({ exists: async (n) => n === 'ascend-route-heen-en-weer-2026-11-09.gpx', write }));
    expect(out).toMatchObject({ ok: true, where: 'folder', name: 'ascend-route-heen-en-weer-2026-11-09-3.gpx' });
    expect(write.mock.calls.every((c) => (c as unknown[])[3] && ((c as unknown[])[3] as { neverReplace: boolean }).neverReplace)).toBe(true);
  });

  it('without access or on a write error: failed, without throwing', async () => {
    expect(await saveRouteGpx('<gpx/>', 'simple', '2026-11-09', folder({ access: async () => 'denied', requestAccess: async () => false }))).toEqual({ ok: false });
    expect(await saveRouteGpx('<gpx/>', 'simple', '2026-11-09', folder({ write: async () => { throw new Error('vol'); } }))).toEqual({ ok: false });
  });
});

describe('the setting Route voorstellen in a backup', () => {
  it('keeps a valid choice and drops an unknown one', () => {
    const skipped = { n: 0 };
    expect(cleanSettings({ routeStyle: 'simple', routeProposal: false }, skipped)).toMatchObject({ routeStyle: 'simple', routeProposal: false });
    expect(skipped.n).toBe(0);
    const out = cleanSettings({ routeStyle: 'wild' }, skipped);
    expect(out && 'routeStyle' in out).toBe(false);
    expect(skipped.n).toBe(1);
  });

  it('an old backup without the fields stays as it is', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ stravaText: true }, skipped);
    expect(out && ('routeStyle' in out || 'routeProposal' in out)).toBe(false);
    expect(skipped.n).toBe(0);
  });
});

// The chain of a walking training: from the goal through the search target (searchTarget, what
// useRouteSearch passes to findRoutes) to the sentence of the loop.
describe('a walking training: the whole goal goes along to the sentence', () => {
  it('the mountain trek of 3 hours with 500 m: the loop says what the training asks, also after Langer', async () => {
    const { templates } = buildDefaultProgramData();
    const mountain = templates.find((t) => t.id === 'tpl_mountain_hike')!;
    const training = routeTarget({ template: mountain, date: '2026-11-14' });
    expect(training).toMatchObject({ ascentM: 375, askedAscentM: 500, minutes: 180 });
    for (const delta of [0, 1]) {
      const target = searchTarget(training, delta);
      expect(target).toStrictEqual({ ...training, distanceKm: training.distanceKm + delta });
      // A flat router: every loop climbs 0 m and so misses the climb.
      const found = await findRoutes(place, target, { route: straight, terrain: async () => undefined, offline: () => false });
      if (found.kind !== 'plans') throw new Error(found.kind);
      const made = [found.plans.simple, found.plans.adventure].filter((o) => o.ok);
      expect(made.length).toBeGreaterThan(0);
      for (const o of made) {
        if (!o.ok) continue;
        expect(o.proposal.targetAscentM).toBe(500);
        expect(o.proposal.notice).toBe('Deze route stijgt 0 m; de training vraagt 500 m.');
      }
    }
  });
});

describe('findRoutes with a walk without a training (Wandeling plannen)', () => {
  it('the same entry searches with a distance and an elevation wish; the training stays the same', async () => {
    const { walkPlanTarget } = await import('../../engine/route/walkPlan');
    const walk = walkPlanTarget({ km: 5, climb: 'none' });
    const found = await findRoutes(place, walk, { route: straight, terrain: async () => undefined, offline: () => false });
    expect(found.kind).toBe('plans');
    if (found.kind !== 'plans') return;
    const made = [found.plans.simple, found.plans.adventure].flatMap((o) => (o.ok ? [o.proposal] : []));
    expect(made.length).toBeGreaterThan(0);
    // The loop aims at 5 km, not at a duration.
    for (const p of made) expect(Math.abs(p.distanceM - 5000)).toBeLessThan(2500);
    // The entry with a training behaves the same.
    const training = await findRoutes(place, target, { route: straight, terrain: async () => undefined, offline: () => false });
    expect(training.kind).toBe('plans');
  });
});

describe('findOtherLoop', () => {
  const previous: RouteProposal = { style: 'adventure', source: 'brouter', points: [{ lat: 52.12, lon: 5.65 }, { lat: 52.14, lon: 5.65 }, { lat: 52.12, lon: 5.65 }], distanceM: 6000, ascentM: 0, repeatedShare: 0 };
  const cachedTerrain: NearbyTerrain = { source: 'osm', fetchedAt: '2026-11-01T08:00:00.000Z', place: { name: '', lat: 52.12, lon: 5.65 }, radiusM: 3000, features: [{ kind: 'dirt_path', lat: 52.13, lon: 5.67, distanceM: 1500 }] };

  it('first reads what was kept and then does not ask for the map again', async () => {
    const terrain = vi.fn(async () => undefined);
    const route = vi.fn(straight);
    const out = await findOtherLoop(place, target, 'east', previous, { route, terrain, cachedTerrain: async () => cachedTerrain, offline: () => false });
    expect(out.ok).toBe(true);
    expect(terrain).not.toHaveBeenCalled();
    expect(route.mock.calls.length).toBeLessThanOrEqual(MAX_ROUTE_CALLS);
  });

  it('asks for the map only if nothing was kept', async () => {
    const terrain = vi.fn(async () => cachedTerrain);
    await findOtherLoop(place, target, 'east', previous, { route: straight, terrain, cachedTerrain: async () => undefined, offline: () => false });
    expect(terrain).toHaveBeenCalledTimes(1);
  });

  it('after the time limit a line comes and the loop stays', async () => {
    let release: () => void = () => undefined;
    const slow: RouteFn = async () => {
      await new Promise<void>((r) => { release = r; });
      return { ok: false, reason: 'error' };
    };
    const out = await findOtherLoop(place, target, 'otherSide', previous, { route: slow, terrain: async () => undefined, cachedTerrain: async () => undefined, offline: () => false, limitMs: 20 });
    release();
    expect(out).toEqual({ ok: false, line: 'De routeplanner antwoordde niet op tijd. De route blijft zoals hij was.' });
  });

  it('after closing the sheet no call goes out anymore', async () => {
    const stop = new AbortController();
    stop.abort();
    const route = vi.fn(straight);
    const out = await findOtherLoop(place, target, 'otherSide', previous, { route, terrain: async () => undefined, cachedTerrain: async () => undefined, offline: () => false, signal: stop.signal });
    expect(route).not.toHaveBeenCalled();
    expect(out.ok).toBe(false);
  });

  it('without a network the line right away, without map and without call', async () => {
    const terrain = vi.fn(async () => undefined);
    const route = vi.fn(straight);
    const out = await findOtherLoop(place, target, 'east', previous, { route, terrain, cachedTerrain: async () => undefined, offline: () => true });
    expect(out).toEqual({ ok: false, line: 'Zonder netwerk kan er geen andere route komen. De route blijft zoals hij was.' });
    expect(terrain).not.toHaveBeenCalled();
    expect(route).not.toHaveBeenCalled();
  });

  it('a direction where nothing lies reuses the loop without a call of the planner', async () => {
    const route = vi.fn(straight);
    const out = await findOtherLoop(place, target, 'west', previous, { route, terrain: async () => undefined, cachedTerrain: async () => ({ ...cachedTerrain, features: [] }), offline: () => false });
    expect(out.ok).toBe(true);
    expect(route).not.toHaveBeenCalled();
  });
});

describe('the first loop while the search runs', () => {
  const deps = { terrain: async () => undefined, offline: () => false };

  it('is told once, before the end, and stays the loop of the end', async () => {
    const heard: unknown[] = [];
    const calls: number[] = [];
    const sketches: number[] = [];
    let n = 0;
    const route: RouteFn = async (w) => { n++; return straight(w); };
    const found = await findRoutes(place, { distanceKm: 6, ascentM: 0 }, { ...deps, route, named: 'adventure', onPartial: (p) => { heard.push(p); calls.push(n); }, onSketch: (s) => sketches.push(s.aim?.length ?? 0) });
    expect(found.kind).toBe('plans');
    if (found.kind !== 'plans') return;
    expect(heard).toHaveLength(1);
    expect(calls[0]).toBeLessThan(n);
    expect(heard[0]).toMatchObject({ more: true, shown: 'adventure' });
    expect(found.plans.more).toBeUndefined();
    expect(found.plans.shown).toBe('adventure');
    expect((heard[0] as { adventure: unknown }).adventure).toEqual(found.plans.adventure);
    expect(sketches).toHaveLength(n);
    expect(sketches.every((len) => len >= 2)).toBe(true);
  });

  it('asks no call more or less than without listening', async () => {
    const count = async (extra: object) => {
      let n = 0;
      await findRoutes(place, target, { ...deps, ...extra, route: async (w) => { n++; return straight(w); } });
      return n;
    };
    expect(await count({ named: 'adventure', onPartial: () => undefined })).toBe(await count({}));
  });

  it('stays when the rest runs out of time', async () => {
    let n = 0;
    const route: RouteFn = async (w) => (++n === 1 ? straight(w) : new Promise(() => undefined));
    const found = await findRoutes(place, { distanceKm: 6, ascentM: 0 }, { ...deps, route, named: 'adventure', onPartial: () => undefined, limitMs: 200 });
    expect(found.kind).toBe('plans');
    if (found.kind === 'plans') expect(found.plans.adventure.ok).toBe(true);
  });
});
