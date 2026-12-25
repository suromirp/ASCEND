// A made-up town for replaying the route search: streets with gaps, a river with few bridges and hills, on no real
// place. The same seed gives the same town, and the planner takes the shortest way over the streets, as a real one does.

import type { NearbyTerrain, TerrainFeature } from '../../models/nearbyTerrain';
import type { RouteAnswer, RouteFn, RoutePoint } from '../../models/route';
import { metersBetween } from '../../engine/route/routeGeometry';

export const TOWN_START: RoutePoint = { lat: 50, lon: 5 };
const STEP_M = 130;
const M_PER_DEG = 111_195;
const K = Math.cos((TOWN_START.lat * Math.PI) / 180);

function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export interface MadeUpTown {
  route: RouteFn & { calls: number };
  terrain: NearbyTerrain;
}

/** `hillM`: how high the hills are, 0 for flat land. `reachKm`: how far the streets go from the start. */
export function madeUpTown(seed: number, hillM: number, reachKm = 7): MadeUpTown {
  const rnd = random(seed);
  const half = Math.round((reachKm * 1000) / STEP_M);
  const size = 2 * half + 1;
  // A river crosses the town on one side of the start, with a bridge every so often.
  const riverAt = (rnd() < 0.5 ? -1 : 1) * (300 + rnd() * 1500);
  const riverTurn = rnd() * Math.PI;
  const side = (x: number, y: number) => Math.sign(x * Math.cos(riverTurn) + y * Math.sin(riverTurn) - riverAt);
  const hills = Array.from({ length: hillM > 0 ? 9 : 0 }, () => ({ x: (rnd() - 0.5) * 8000, y: (rnd() - 0.5) * 8000, r: 250 + rnd() * 350, h: hillM * (0.5 + rnd() * 0.5) }));
  const heightAt = (x: number, y: number) => 20 + hills.reduce((sum, h) => sum + h.h * Math.exp(-((x - h.x) ** 2 + (y - h.y) ** 2) / (2 * h.r ** 2)), 0);
  const xs = new Float64Array(size * size);
  const ys = new Float64Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const n = j * size + i;
    const mid = i === half && j === half;
    xs[n] = (i - half + (mid ? 0 : (rnd() - 0.5) * 0.7)) * STEP_M;
    ys[n] = (j - half + (mid ? 0 : (rnd() - 0.5) * 0.7)) * STEP_M;
  }
  const next: { to: number; m: number }[][] = Array.from({ length: size * size }, () => []);
  // Blocks without streets (fields, a factory) make detours.
  const closed = Array.from({ length: 12 }, () => ({ x: (rnd() - 0.5) * 10_000, y: (rnd() - 0.5) * 10_000, r: 200 + rnd() * 450 })).filter((c) => Math.hypot(c.x, c.y) > c.r + 200);
  const link = (a: number, b: number) => {
    if (rnd() < 0.22) return;
    if (side(xs[a], ys[a]) !== side(xs[b], ys[b]) && rnd() > 0.08) return;
    if (closed.some((c) => Math.hypot(xs[a] - c.x, ys[a] - c.y) < c.r || Math.hypot(xs[b] - c.x, ys[b] - c.y) < c.r)) return;
    const m = Math.hypot(xs[a] - xs[b], ys[a] - ys[b]);
    next[a].push({ to: b, m });
    next[b].push({ to: a, m });
  };
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const n = j * size + i;
    if (i + 1 < size) link(n, n + 1);
    if (j + 1 < size) link(n, n + size);
  }
  // Only what hangs together with the start counts as mapped.
  const known = new Uint8Array(size * size);
  const queue = [half * size + half];
  known[queue[0]] = 1;
  while (queue.length > 0) for (const e of next[queue.pop() as number]) if (!known[e.to]) { known[e.to] = 1; queue.push(e.to); }

  const toPoint = (x: number, y: number): RoutePoint => ({ lat: TOWN_START.lat + y / M_PER_DEG, lon: TOWN_START.lon + x / (M_PER_DEG * K), ele: heightAt(x, y) });
  const nearest = (p: RoutePoint): number => {
    const x = (p.lon - TOWN_START.lon) * M_PER_DEG * K;
    const y = (p.lat - TOWN_START.lat) * M_PER_DEG;
    let best = -1;
    let bestM = Infinity;
    for (let n = 0; n < known.length; n++) {
      if (!known[n]) continue;
      const m = (xs[n] - x) ** 2 + (ys[n] - y) ** 2;
      if (m < bestM) { bestM = m; best = n; }
    }
    return best;
  };
  const way = (from: number, to: number): number[] => {
    const cost = new Float64Array(size * size).fill(Infinity);
    const back = new Int32Array(size * size).fill(-1);
    const heap: [number, number][] = [[0, from]];
    cost[from] = 0;
    const guess = (n: number) => Math.hypot(xs[n] - xs[to], ys[n] - ys[to]);
    while (heap.length > 0) {
      const [, n] = heap[0];
      const last = heap.pop() as [number, number];
      if (heap.length > 0) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= last[0]) break;
          heap[i] = heap[c];
          i = c;
        }
        heap[i] = last;
      }
      if (n === to) break;
      for (const e of next[n]) {
        const c = cost[n] + e.m;
        if (c >= cost[e.to]) continue;
        cost[e.to] = c;
        back[e.to] = n;
        const item: [number, number] = [c + guess(e.to), e.to];
        let i = heap.push(item) - 1;
        while (i > 0) {
          const up = (i - 1) >> 1;
          if (heap[up][0] <= item[0]) break;
          heap[i] = heap[up];
          i = up;
        }
        heap[i] = item;
      }
    }
    const out: number[] = [];
    for (let n = to; n >= 0; n = back[n]) out.push(n);
    return out.reverse();
  };

  const route = (async (waypoints: RoutePoint[]): Promise<RouteAnswer> => {
    route.calls++;
    const stops = waypoints.map(nearest);
    const nodes: number[] = [stops[0]];
    for (let i = 1; i < stops.length; i++) nodes.push(...way(stops[i - 1], stops[i]).slice(1));
    const points: RoutePoint[] = [];
    nodes.forEach((n, i) => {
      if (i > 0) {
        const p = nodes[i - 1];
        for (const t of [0.25, 0.5, 0.75]) points.push(toPoint(xs[p] + (xs[n] - xs[p]) * t, ys[p] + (ys[n] - ys[p]) * t));
      }
      points.push(toPoint(xs[n], ys[n]));
    });
    return points.length < 2 ? { ok: false, reason: 'error' } : { ok: true, line: { source: 'brouter', points } };
  }) as MadeUpTown['route'];
  route.calls = 0;

  const at = (x: number, y: number) => { const { lat, lon } = toPoint(x, y); return { lat, lon, distanceM: metersBetween(TOWN_START, { lat, lon }) }; };
  const base = heightAt(0, 0);
  const features: TerrainFeature[] = [
    ...hills.map((h): TerrainFeature => ({ kind: 'hill', ...at(h.x, h.y), heightM: Math.round(heightAt(h.x, h.y) - base) })),
    ...Array.from({ length: 14 }, (): TerrainFeature => ({ kind: 'dirt_path', ...at((rnd() - 0.5) * 6000, (rnd() - 0.5) * 6000) })),
  ].filter((f) => f.distanceM <= 3000).sort((a, b) => a.distanceM - b.distanceM);
  return { route, terrain: { source: 'osm', place: { name: '', lat: TOWN_START.lat, lon: TOWN_START.lon }, radiusM: 3000, fetchedAt: '2026-12-01T08:00:00.000Z', features } };
}
