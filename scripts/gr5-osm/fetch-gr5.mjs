// Fetches the GR5 track from OpenStreetMap and cuts it into the 36 stages of src/data/gr5Stages.ts; rerunnable, not
// in the app (2026-11-11-gr5-from-osm.md). Usage: node scripts/gr5-osm/fetch-gr5.mjs [--no-elevation] [--cache <dir>]
// (NODE_USE_ENV_PROXY=1 behind a proxy). Sources, read only with pauses: OSM API (superroute 2704286, border
// points looked up once with Nominatim) and OpenTopoData EU-DEM 25 m (at most 100 points per call, 1 call/s).
// Output: src/data/gr5StageEnds.ts (bundled) and gr5StagePaths.ts (loaded on demand).

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const withElevation = !args.includes('--no-elevation');
const cacheArg = args.indexOf('--cache');
// Outside the repo, so `npm ci` keeps the downloads and nothing of it enters git.
const CACHE = cacheArg >= 0 ? args[cacheArg + 1] : join(tmpdir(), 'ascend-gr5-osm');
const UA = 'ascend-route-data-script/1.0 (eenmalig, openbare routedata)';

const SUPERROUTE = 2704286;
// Superroute parts in order, main route only (role empty); the Montchavin variant is left out.
// Douglas-Peucker at 5 m (GR5_DP_M to try others).
const DP_TOLERANCE_M = Number(process.env.GR5_DP_M ?? 5);
// For ascent and descent: a point every 50 m along the full track.
const ELEVATION_STEP_M = 50;
// A rise below this does not count (same dead band as engine/route/routeGeometry.ts).
const DEAD_BAND_M = 5;

// The 35 borders between stages, in order: after stage t1e1 to after t4e8. Start and end of the route are those of
// the OSM track.
const BOUNDARIES = [
  ['chalets de Bise', 'node', 5731766894],
  ['refuge de Trébentaz', 'way', 66913092],
  ['refuge de Chésery', 'way', 708069503],
  ['refuge de la Golèse', 'way', 126621147],
  ['Salvagny', 'node', 3030692315],
  ['refuge de Moëde Anterne', 'way', 191253055],
  ['Les Houches', 'node', 1744277791],
  ['refuge du Fioux', 'node', 5856933885],
  ['refuge de Nant-Borrant', 'way', 98063753],
  ['refuge du Plan de la Lai', 'way', 305700835],
  ['refuge de la Balme (Tarentaise)', 'way', 208039495],
  ['Peisey-Nancroix', 'node', 41645529],
  ['refuge du col du Palet', 'way', 184939055],
  ['refuge de la Leisse', 'node', 606374063, { vanoise: true }],
  ['refuge de l\'Arpont', 'way', 1068984940, { windowM: 150000 }],
  ['refuge de Plan Sec', 'way', 112147855],
  ['Modane', 'node', 26695251],
  ['refuge du Thabor', 'way', 243644031],
  ['Plampinet', 'node', 317038530],
  ['Montgenèvre', 'node', 294778417],
  ['Briançon', 'node', 26692531],
  ['Brunissard', 'node', 861233327],
  ['Château-Queyras', 'node', 285065989],
  ['Ceillac', 'node', 840409735],
  ['Maljasset', 'node', 839698047],
  ['Fouillouse', 'node', 1851275861],
  ['Larche', 'node', 301804346],
  ['Bousiéyas', 'node', 932353122],
  ['Saint-Étienne-de-Tinée', 'node', 36266381],
  ['Roya', 'node', 1576113335],
  ['refuge de Longon', 'node', 1438724461],
  ['Saint-Sauveur-sur-Tinée', 'node', 492068128],
  ['Saint-Dalmas-Valdeblore', 'node', 997383139],
  ['Utelle', 'node', 1577099126],
  ['Levens', 'node', 26694375],
];
// Between Tignes and the Arpont the superroute's main route follows the old line over Val d'Isère and the col de
// l'Iseran, while the stage list goes over the col de la Leisse. So t2e7 and t2e8 come from GR 55 La Vanoise
// (377905), with ways joining it to the GTA in Tignes and at Entre-Deux-Eaux: the shortest path over these route
// ways only, hut to hut.
const VANOISE = { stages: ['t2e7', 't2e8'], relations: [20623406, 377905, 20623405], ways: [39149460, 1313069263, 31815568] };

// Stage ids in order, as in GR5_STAGES.
const SECTION_COUNTS = [7, 10, 10, 9];
const STAGE_IDS = SECTION_COUNTS.flatMap((n, s) => Array.from({ length: n }, (_, i) => `t${s + 1}e${i + 1}`));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function cached(name, url, pauseMs = 1500) {
  const file = join(CACHE, name);
  if (existsSync(file)) return JSON.parse(await readFile(file, 'utf8'));
  await sleep(pauseMs);
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const text = await res.text();
  await writeFile(file, text);
  return JSON.parse(text);
}

const osm = (path) => cached(path.replace(/\//g, '_') + '.json', `https://api.openstreetmap.org/api/0.6/${path}.json`);

// Geometry.
const RAD = Math.PI / 180;
function meters(a, b) {
  const dLat = (b[0] - a[0]) * RAD;
  const dLon = (b[1] - a[1]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
const length = (line) => line.reduce((s, p, i) => (i ? s + meters(line[i - 1], p) : 0), 0);

// Point p on segment a-b in a flat approximation: [distance in m, t].
function projectSegment(p, a, b) {
  const kLon = Math.cos(p[0] * RAD);
  const ax = (a[1] - p[1]) * kLon, ay = a[0] - p[0];
  const bx = (b[1] - p[1]) * kLon, by = b[0] - p[0];
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2));
  const q = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  return [meters(p, q), t, q];
}

// Douglas-Peucker in metres, with a stack instead of recursion.
function simplify(line, tol) {
  if (line.length <= 2) return line.slice();
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack = [[0, line.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let best = -1, bestD = 0;
    for (let k = i + 1; k < j; k++) {
      const [d] = projectSegment(line[k], line[i], line[j]);
      if (d > bestD) { bestD = d; best = k; }
    }
    if (best >= 0 && bestD > tol) {
      keep[best] = 1;
      stack.push([i, best], [best, j]);
    }
  }
  return line.filter((_, k) => keep[k]);
}

// A point every `step` metres along the line, ends included.
function resample(line, step) {
  const out = [line[0]];
  let carry = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    const d = meters(a, b);
    let pos = step - carry;
    while (pos <= d) {
      const t = pos / d;
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      pos += step;
    }
    carry = (carry + d) % step;
  }
  out.push(line[line.length - 1]);
  return out;
}

function climb(ele) {
  let up = 0, down = 0, anchor;
  for (const e of ele) {
    if (e === null || e === undefined) continue;
    if (anchor === undefined) anchor = e;
    else if (e >= anchor + DEAD_BAND_M) { up += e - anchor; anchor = e; }
    else if (e <= anchor - DEAD_BAND_M) { down += anchor - e; anchor = e; }
  }
  return { up: Math.round(up), down: Math.round(down) };
}

// The route.
async function routeLine() {
  const sup = (await osm(`relation/${SUPERROUTE}`)).elements[0];
  const parts = sup.members.filter((m) => m.type === 'relation' && m.role === '').map((m) => m.ref);
  const line = [];
  const gaps = [];
  for (const rid of parts) {
    const els = (await osm(`relation/${rid}/full`)).elements;
    const nodes = new Map(els.filter((e) => e.type === 'node').map((e) => [e.id, [e.lat, e.lon]]));
    const ways = new Map(els.filter((e) => e.type === 'way').map((e) => [e.id, e]));
    const rel = els.find((e) => e.type === 'relation' && e.id === rid);
    const seq = rel.members.filter((m) => m.type === 'way' && m.role === '').map((m) => ways.get(m.ref).nodes.map((n) => nodes.get(n)));
    for (let i = 0; i < seq.length; i++) {
      let w = seq[i];
      if (line.length === 0) {
        // The first way: the end nearest the next way is the end.
        const nx = seq[i + 1];
        const dStart = Math.min(meters(w[0], nx[0]), meters(w[0], nx.at(-1)));
        const dEnd = Math.min(meters(w.at(-1), nx[0]), meters(w.at(-1), nx.at(-1)));
        if (dStart < dEnd) w = w.slice().reverse();
        line.push(...w);
        continue;
      }
      const last = line.at(-1);
      if (meters(last, w.at(-1)) < meters(last, w[0])) w = w.slice().reverse();
      const gap = meters(last, w[0]);
      if (gap > 30) gaps.push({ relation: rid, way: i, gapM: Math.round(gap) });
      line.push(...(gap < 1 ? w.slice(1) : w));
    }
  }
  return { line, parts, gaps };
}

// A graph of the Vanoise ways (two GTA parts, GR 55 and connectors), only for shortest paths between two huts.
async function vanoiseGraph() {
  const nodes = new Map();
  const adj = new Map();
  const addWay = (ids) => {
    for (let i = 1; i < ids.length; i++) {
      const a = ids[i - 1], b = ids[i];
      if (!nodes.has(a) || !nodes.has(b)) continue;
      const d = meters(nodes.get(a), nodes.get(b));
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push([b, d]);
      adj.get(b).push([a, d]);
    }
  };
  const load = (els, keepWay) => {
    for (const e of els) if (e.type === 'node') nodes.set(e.id, [e.lat, e.lon]);
    for (const e of els) if (e.type === 'way' && keepWay(e.id)) addWay(e.nodes);
  };
  for (const rid of VANOISE.relations) {
    const els = (await osm(`relation/${rid}/full`)).elements;
    const rel = els.find((e) => e.type === 'relation' && e.id === rid);
    const main = new Set(rel.members.filter((m) => m.type === 'way' && m.role === '').map((m) => m.ref));
    load(els, (id) => main.has(id));
  }
  for (const wid of VANOISE.ways) load((await osm(`way/${wid}/full`)).elements, (id) => id === wid);

  return {
    nearest(p) {
      let best = { id: undefined, d: Infinity, q: undefined };
      for (const id of adj.keys()) {
        const d = meters(p, nodes.get(id));
        if (d < best.d) best = { id, d, q: nodes.get(id) };
      }
      return best;
    },
    // Dijkstra with a simple binary heap.
    shortest(a, b) {
      const dist = new Map([[a, 0]]);
      const prev = new Map();
      const heap = [[0, a]];
      const push = (x) => {
        heap.push(x);
        let i = heap.length - 1;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (heap[p][0] <= heap[i][0]) break;
          [heap[p], heap[i]] = [heap[i], heap[p]];
          i = p;
        }
      };
      const pop = () => {
        const top = heap[0];
        const last = heap.pop();
        if (heap.length) {
          heap[0] = last;
          let i = 0;
          for (;;) {
            const l = 2 * i + 1, r = l + 1;
            let m = i;
            if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
            if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
            if (m === i) break;
            [heap[m], heap[i]] = [heap[i], heap[m]];
            i = m;
          }
        }
        return top;
      };
      while (heap.length) {
        const [d, u] = pop();
        if (d > (dist.get(u) ?? Infinity)) continue;
        if (u === b) break;
        for (const [v, w] of adj.get(u) ?? []) {
          if (d + w < (dist.get(v) ?? Infinity)) {
            dist.set(v, d + w);
            prev.set(v, u);
            push([d + w, v]);
          }
        }
      }
      if (!dist.has(b)) throw new Error(`No path in the Vanoise from ${a} to ${b}`);
      const out = [b];
      while (out.at(-1) !== a) out.push(prev.get(out.at(-1)));
      return out.reverse().map((id) => nodes.get(id));
    },
  };
}

async function boundaryPoint(type, id) {
  if (type === 'node') {
    const n = (await osm(`node/${id}`)).elements[0];
    return [n.lat, n.lon];
  }
  const els = (await osm(`way/${id}/full`)).elements.filter((e) => e.type === 'node');
  return [els.reduce((s, e) => s + e.lat, 0) / els.length, els.reduce((s, e) => s + e.lon, 0) / els.length];
}

// The point on the track nearest p, from segment `from` and at most `windowM` further.
function snap(line, cum, p, from, windowM) {
  let best = { d: Infinity, i: from, t: 0, q: line[from] };
  for (let i = from; i < line.length - 1 && cum[i] - cum[from] < windowM; i++) {
    const [d, t, q] = projectSegment(p, line[i], line[i + 1]);
    if (d < best.d) best = { d, i, t, q };
  }
  return best;
}

async function elevations(points) {
  const out = [];
  for (let i = 0; i < points.length; i += 100) {
    const batch = points.slice(i, i + 100);
    const key = batch.map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join('|');
    const name = `ele_${hash(key)}.json`;
    const data = await cached(name, `https://api.opentopodata.org/v1/eudem25m?locations=${key}`, 1100);
    out.push(...data.results.map((r) => (r.elevation === null ? null : Math.round(r.elevation))));
  }
  return out;
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}

const r5 = (x) => Math.round(x * 1e5) / 1e5;

// Words of `text` in lines of at most `width` characters.
function wrap(text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines.at(-1);
    if (!last) lines[lines.length - 1] = word;
    else if (last.length + 1 + word.length <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

async function main() {
  await mkdir(CACHE, { recursive: true });
  const { line, parts, gaps } = await routeLine();
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + meters(line[i - 1], line[i]));

  // Borders on the track in order: each searches only past the previous, up to 60 km (or `windowM`). A Vanoise
  // border is not on the main route and takes its point from the graph.
  const graph = await vanoiseGraph();
  const cuts = [];
  let from = 0;
  for (const [name, type, id, opts = {}] of BOUNDARIES) {
    const p = await boundaryPoint(type, id);
    if (opts.vanoise) {
      const n = graph.nearest(p);
      cuts.push({ name, osm: `${type}/${id}`, offM: Math.round(meters(p, n.q)), node: n.id, q: n.q });
      continue;
    }
    const s = snap(line, cum, p, from, opts.windowM ?? 60000);
    cuts.push({ name, osm: `${type}/${id}`, offM: Math.round(s.d), i: s.i, q: s.q });
    from = s.i;
  }

  const stages = [];
  let start = { i: 0, q: line[0] };
  for (let k = 0; k < STAGE_IDS.length; k++) {
    const end = k < cuts.length ? cuts[k] : { i: line.length - 2, q: line.at(-1) };
    let full;
    if (VANOISE.stages.includes(STAGE_IDS[k])) {
      // Hut to hut over the route ways, plus start and end on the main route.
      const a = start.node ?? graph.nearest(start.q).id;
      const b = end.node ?? graph.nearest(end.q).id;
      const via = graph.shortest(a, b);
      full = [start.q, ...via, end.q];
    } else {
      full = [start.q, ...line.slice(start.i + 1, end.i + 1), end.q];
    }
    full = full.filter((p, i) => i === 0 || meters(full[i - 1], p) > 0.01);
    const path = simplify(full, DP_TOLERANCE_M);
    stages.push({ id: STAGE_IDS[k], full, path, boundary: cuts[k] });
    start = end;
  }

  for (const s of stages) {
    s.km = length(s.full) / 1000;
    s.pathKm = length(s.path) / 1000;
    if (withElevation) {
      s.ele = await elevations(s.path);
      const dense = await elevations(resample(s.full, ELEVATION_STEP_M));
      Object.assign(s, climb(dense));
    }
  }

  const route = wrap(`https://www.openstreetmap.org/copyright. Superroute ${SUPERROUTE}, parts ${parts.join(', ')}.`, 112);
  const header = `// MADE BY scripts/gr5-osm/fetch-gr5.mjs. Do not edit by hand; run the script again.
// Route data © OpenStreetMap contributors, available under the Open Database License (ODbL),
${route.map((line) => `// ${line}`).join('\n')}
`;
  const elevationSource = 'Elevation: EU-DEM 25 m through OpenTopoData (Copernicus Land Monitoring Service, European Union).';
  const doc = (text) => `/**\n${wrap(withElevation ? `${text} ${elevationSource}` : text, 116).map((line) => ` * ${line}`).join('\n')}\n */`;

  const ends = stages.map((s) => {
    const a = s.path[0], b = s.path.at(-1);
    const fields = [`start: { lat: ${r5(a[0])}, lon: ${r5(a[1])} }`, `end: { lat: ${r5(b[0])}, lon: ${r5(b[1])} }`, `km: ${s.km.toFixed(1)}`];
    if (withElevation) fields.push(`up: ${s.up}`, `down: ${s.down}`);
    return `  ${s.id}: { ${fields.join(', ')} },`;
  });
  await writeFile(join(ROOT, 'src/data/gr5StageEnds.ts'), `${header}
export const GR5_OSM_ATTRIBUTION = '© OpenStreetMap contributors';
export const GR5_OSM_LICENSE_URL = 'https://www.openstreetmap.org/copyright';

export interface Gr5StageEnds {
  start: { lat: number; lon: number };
  end: { lat: number; lon: number };
  /** By the full OSM track, before it was simplified. */
  km: number;
  up?: number;
  down?: number;
}

${doc('Start and end of every stage on the OSM track, small enough for the normal bundle.')}
export const GR5_STAGE_ENDS: Record<string, Gr5StageEnds> = {
${ends.join('\n')}
};
`);

  const paths = stages.map((s) => {
    const flat = s.path.flatMap((p, i) => (withElevation ? [r5(p[0]), r5(p[1]), s.ele[i] ?? 'null'] : [r5(p[0]), r5(p[1])]));
    return `  ${s.id}: [${flat.join(',')}],`;
  });
  await writeFile(join(ROOT, 'src/data/gr5StagePaths.ts'), `${header}
export const GR5_PATH_STRIDE = ${withElevation ? 3 : 2};

${doc(`The simplified track per stage (Douglas-Peucker, ${DP_TOLERANCE_M} m), flat in a row: ${withElevation ? 'latitude, longitude, elevation in metres (null when unknown)' : 'latitude, longitude'}. Large, so load it only with a dynamic import (data/gr5Tracks.ts).`)}
export const GR5_STAGE_PATHS: Record<string, readonly (number | null)[]> = {
${paths.join('\n')}
};
`);

  // Report for the decision.
  console.log(JSON.stringify({ parts, gaps, totalKm: Math.round(cum.at(-1) / 100) / 10, points: line.length }, null, 1));
  for (const s of stages) {
    console.log([s.id, s.boundary ? `${s.boundary.name} (${s.boundary.osm}, ${s.boundary.offM} m)` : 'eind', `${s.km.toFixed(1)} km`, `pad ${s.pathKm.toFixed(1)} km`, `${s.path.length} pt`, withElevation ? `+${s.up} -${s.down}` : ''].join(' | '));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
