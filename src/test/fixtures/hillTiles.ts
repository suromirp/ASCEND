// A made-up hill and its tiles for the elevation-from-tiles test. No real place: a 60 m bump with 6 m ripples, on a
// round coordinate in Germany.
import type { RoutePoint } from '../../models/route';
import { offsetPoint, metersBetween } from '../../engine/route/routeGeometry';
import type { TileKey } from '../../engine/route/tileHeights';

export const HILL_TOP: RoutePoint = { lat: 50.2, lon: 10.4 };
const BASE_M = 300;
const HILL_M = 60;
const SIGMA_M = 350;
// Ripples: an up and down of 6 m every 150 m (a footpath over small ridges).
const WAVE_M = 3;
const WAVE_LENGTH_M = 150;

export function terrain(lat: number, lon: number): number {
  const d = metersBetween(HILL_TOP, { lat, lon });
  const east = metersBetween({ lat: HILL_TOP.lat, lon: HILL_TOP.lon }, { lat: HILL_TOP.lat, lon }) * Math.sign(lon - HILL_TOP.lon);
  return BASE_M + HILL_M * Math.exp(-(d * d) / (2 * SIGMA_M * SIGMA_M)) + WAVE_M * Math.sin((2 * Math.PI * east) / WAVE_LENGTH_M);
}

// The tile as RGBA in Terrarium: each pixel the height at its centre.
export function tileRgba(k: TileKey, size = 512, heightOf: (lat: number, lon: number) => number = terrain): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const n = 2 ** k.z;
  for (let py = 0; py < size; py++) {
    const yt = k.y + (py + 0.5) / size;
    const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * yt) / n))) * 180) / Math.PI;
    for (let px = 0; px < size; px++) {
      const lon = ((k.x + (px + 0.5) / size) / n) * 360 - 180;
      const v = heightOf(lat, lon) + 32768;
      const i = (py * size + px) * 4;
      out[i] = Math.floor(v / 256);
      out[i + 1] = Math.floor(v) % 256;
      out[i + 2] = Math.floor((v - Math.floor(v)) * 256);
      out[i + 3] = 255;
    }
  }
  return out;
}

// A loop over the hill: a circle of `radiusM` centred `radiusM` east of the top, so it crosses the top. Points as a
// route planner gives them, every `stepM` metres.
export function hillLoop(radiusM = 600, stepM = 120): RoutePoint[] {
  const center = offsetPoint(HILL_TOP, 90, radiusM);
  const count = Math.round((2 * Math.PI * radiusM) / stepM);
  const pts: RoutePoint[] = [];
  for (let i = 0; i <= count; i++) pts.push(offsetPoint(center, 270 + (360 * i) / count, radiusM));
  return pts;
}

// The height as a planner with a 30 m model gives it: ripples gone (too small for 30 m), and in a patch of forest
// the treetops add 8 m.
export function plannerHeights(points: RoutePoint[]): RoutePoint[] {
  return points.map((p, i) => {
    const d = metersBetween(HILL_TOP, p);
    const smooth = BASE_M + HILL_M * Math.exp(-(d * d) / (2 * SIGMA_M * SIGMA_M));
    const wood = i % 9 < 3 ? 8 : 0;
    return { ...p, ele: Math.round(smooth + wood) };
  });
}

// The true ascent along the line: height every metre, all rises added.
export function trueAscent(points: RoutePoint[]): number {
  let up = 0;
  let prev: number | undefined;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const steps = Math.max(1, Math.round(metersBetween(a, b)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const h = terrain(a.lat + (b.lat - a.lat) * t, a.lon + (b.lon - a.lon) * t);
      if (prev !== undefined && h > prev) up += h - prev;
      prev = h;
    }
  }
  return up;
}
