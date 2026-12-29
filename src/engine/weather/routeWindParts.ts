// The wind along the route of a training, per kilometre: into the wind, with it, or across. It uses the route kept
// for the training and the forecast the app already has, so nothing leaves the phone. One wind for the whole route
// and the whole hour: the forecast knows no trees or houses, so there are three kinds and never a number per stretch.

import type { RoutePoint } from '../../models/route';
import { bearing, cumulative } from '../route/routeGeometry';
import { WIND_MIN_KMH, type LoopWind } from '../route/routeWind';

export type WindKind = 'against' | 'with' | 'across';

// From this mean cosine a kilometre counts as against or with the wind (1 is head on, 0 is crosswind); the same
// limit as the one sentence under the route details (routeWind.ts).
const CLEAR = 0.3;
// A last piece shorter than this is too short to call a kilometre.
const MIN_LAST_M = 300;
// A sketch needs few points.
const SKETCH_POINTS = 160;

const RAD = Math.PI / 180;

// One kind per started kilometre, from the mean cosine between the way you run and where the wind comes from.
export function windPerKm(points: readonly RoutePoint[], fromDeg: number): WindKind[] {
  if (points.length < 2 || !Number.isFinite(fromDeg)) return [];
  const cum = cumulative([...points]);
  const total = cum[cum.length - 1];
  if (!(total > 0)) return [];
  const count = Math.max(1, Math.floor(total / 1000) + (total % 1000 >= MIN_LAST_M ? 1 : 0));
  const sum = new Array<number>(count).fill(0);
  const len = new Array<number>(count).fill(0);
  for (let i = 1; i < points.length; i++) {
    const a = cum[i - 1];
    const b = cum[i];
    if (!(b > a)) continue;
    const cos = Math.cos((bearing(points[i - 1], points[i]) - fromDeg) * RAD);
    // A step that crosses a kilometre mark counts in both, each for its share.
    for (let k = Math.min(count - 1, Math.floor(a / 1000)); k <= Math.min(count - 1, Math.floor((b - 1e-6) / 1000)); k++) {
      const part = Math.min(b, k === count - 1 ? total : (k + 1) * 1000) - Math.max(a, k * 1000);
      if (part > 0) { sum[k] += cos * part; len[k] += part; }
    }
  }
  return sum.map((s, k) => {
    const mean = len[k] > 0 ? s / len[k] : 0;
    return mean >= CLEAR ? 'against' : mean <= -CLEAR ? 'with' : 'across';
  });
}

interface WindPart {
  kind: Exclude<WindKind, 'across'>;
  // Kilometres counted from 1, both included.
  fromKm: number;
  toKm: number;
}

// Neighbouring kilometres of one kind become one part; crosswind is left out.
export function windParts(perKm: readonly WindKind[]): WindPart[] {
  const parts: WindPart[] = [];
  perKm.forEach((kind, i) => {
    if (kind === 'across') return;
    const last = parts[parts.length - 1];
    if (last && last.kind === kind && last.toKm === i) last.toKm = i + 1;
    else parts.push({ kind, fromKm: i + 1, toKm: i + 1 });
  });
  return parts;
}

export interface RouteWindView {
  fromDeg: number;
  kmh: number;
  parts: WindPart[];
  // The route as a small picture, north up: the whole line, and the pieces into the wind over it.
  sketch: { line: string; against: string[]; start: { x: number; y: number } };
}

// Undefined when the wind is unknown or too weak to matter, the route too short, or no kilometre runs clearly
// into or with the wind.
export function routeWindView(points: readonly RoutePoint[], wind: LoopWind | undefined, width: number, height: number, padding = 10): RouteWindView | undefined {
  if (!wind || !(wind.kmh >= WIND_MIN_KMH)) return undefined;
  const clean = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  const perKm = windPerKm(clean, wind.fromDeg);
  const parts = windParts(perKm);
  if (parts.length === 0) return undefined;

  const cum = cumulative([...clean]);
  const step = Math.max(1, Math.ceil(clean.length / SKETCH_POINTS));
  const keep = clean.map((_, i) => i).filter((i) => i % step === 0 || i === clean.length - 1);
  const k = Math.cos(clean[0].lat * RAD);
  const xs = keep.map((i) => clean[i].lon * k);
  const ys = keep.map((i) => -clean[i].lat);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 1e-9);
  const scale = Math.min((width - 2 * padding) / Math.max(maxX - minX, span * 0.05), (height - 2 * padding) / Math.max(maxY - minY, span * 0.05));
  const ox = (width - (maxX - minX) * scale) / 2;
  const oy = (height - (maxY - minY) * scale) / 2;
  const place = (lat: number, lon: number) => ({ x: Number((ox + (lon * k - minX) * scale).toFixed(1)), y: Number((oy + (-lat - minY) * scale).toFixed(1)) });
  const at = keep.map((i) => ({ m: cum[i], ...place(clean[i].lat, clean[i].lon) }));
  const path = (pts: { x: number; y: number }[]) => pts.map((p, n) => `${n === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
  // A kept route is thinned, so a straight kilometre may have no point of its own: the ends of a piece are measured
  // out along the line.
  const total = cum[cum.length - 1];
  const along = (m: number) => {
    let i = 1;
    while (i < cum.length - 1 && cum[i] < m) i++;
    const f = cum[i] > cum[i - 1] ? Math.min(1, Math.max(0, (m - cum[i - 1]) / (cum[i] - cum[i - 1]))) : 0;
    return place(clean[i - 1].lat + (clean[i].lat - clean[i - 1].lat) * f, clean[i - 1].lon + (clean[i].lon - clean[i - 1].lon) * f);
  };
  const against = parts
    .filter((p) => p.kind === 'against')
    .map((p) => {
      const from = (p.fromKm - 1) * 1000;
      const to = Math.min(total, p.toKm === perKm.length ? total : p.toKm * 1000);
      return [along(from), ...at.filter((q) => q.m > from && q.m < to), along(to)];
    })
    .map(path);
  return { fromDeg: wind.fromDeg, kmh: Math.round(wind.kmh), parts, sketch: { line: path(at), against, start: { x: at[0].x, y: at[0].y } } };
}

// The size of the small sketch of the route on the page Weer en kleding, in px.
export const WIND_SKETCH = { width: 120, height: 96 } as const;
