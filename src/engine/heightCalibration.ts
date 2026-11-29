// ASCEND: de hoogtemeters ijken tegen wat je liep (stap 3 van Hoogtemeters met precisie,
// docs/onderzoek/Hoogtemeters met precisie.md punt 5, docs/beslissingen/2026-11-29-hoogte-ijken.md).
//
// Bij het importeren van een loop met spoor legt de app de hoogtekaart langs dat spoor en telt de stijging met
// dezelfde teller als een lus (engine/elevation.ts). Dat geeft een paar: horloge en kaart. Uit de paren volgt
// de marge die het routeblad achter de stijging van een lus zet: tot vijf paren een vaste marge uit het
// onderzoek, daarna schuift je eigen afwijking er langzaam in, begrensd. Het getal van de lus zelf verandert
// niet, net als het getal van een loop (besluit 23 november: één getal per loop). De ijking past nooit een doel
// of een planning aan.
//
// Puur: geen React, geen IndexedDB, geen netwerk. Het ophalen van de tegels zit in storage/activityDetail.ts.

import type { StreamSet } from '../models/activityDetail';
import type { HeightCheck } from '../models/heightCheck';
import type { LineHeight, LineHeightKind, RoutePoint } from '../models/route';
import type { SessionLog } from '../models/training';
import { climbAndDescent, lineThresholdM, NEARLY_FLAT_M } from './elevation';
import { alignedPoints } from './runDetail';
import { testTotals } from './bestEffort';
import { median } from '../utils/stats';
import { isNum } from '../utils/guards';

// Om de zoveel meter een punt langs het spoor (fijn genoeg voor tegels van 6 m per pixel).
export const TRACK_STEP_M = 25;
// Korter dan dit is geen ijkpunt; langer gaat niet langs de tegels (hoogstens 16 tegels per lijn).
export const MIN_TRACK_M = 1_000;
export const MAX_TRACK_POINTS = 2_400;
// Zoveel paren voor je eigen afwijking meetelt; daaronder de vaste marge (en de punten in het routeblad).
export const CALIBRATION_PAIRS = 5;
// Zoveel recente paren tellen mee.
export const PAIRS_KEPT = 20;
// Een loop die volgens de kaart minder stijgt, zegt in procenten niets (vlak land: ruis en drempel).
export const MIN_PAIR_MODEL_M = NEARLY_FLAT_M;
// Nooit een smallere marge dan dit: zo goed is het horloge zelf niet. En nooit breder dan dit.
export const MIN_MARGIN_SHARE = 0.05;
export const MAX_MARGIN_SHARE = 0.3;

// De vaste marge per soort hoogte (onderzoek punt 5): Lidar de grootste van 10 m en 10 procent, een model van
// 30 m de grootste van 20 m en 20 procent. Een lus met de hoogte van de routeplanner telt als model van 30 m.
export const START_MARGIN: Record<LineHeightKind, { share: number; floorM: number }> = {
  lidar: { share: 0.1, floorM: 10 },
  model30: { share: 0.2, floorM: 20 },
};

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

// --- het spoor, alleen in het geheugen --------------------------------------------------------------

// Punten langs het spoor om de TRACK_STEP_M meter, met de afstand van elk punt vanaf de start. Undefined zonder
// posities, te kort, of te lang. Het spoor wordt hier gelezen en niet bewaard.
export function trackForHeights(set: StreamSet, stepM = TRACK_STEP_M): { points: RoutePoint[]; distM: number[] } | undefined {
  const pos = set.position;
  if (!pos) return undefined;
  const p = alignedPoints(set).filter((q) => isNum(pos.lat[q.i]) && isNum(pos.lon[q.i]));
  if (p.length < 3) return undefined;
  const total = p[p.length - 1].d - p[0].d;
  if (!(total >= MIN_TRACK_M) || total / stepM > MAX_TRACK_POINTS) return undefined;
  const points: RoutePoint[] = [];
  const distM: number[] = [];
  let k = 0;
  for (let d = p[0].d; d <= p[p.length - 1].d + 1e-6; d += stepM) {
    while (k < p.length - 2 && p[k + 1].d < d) k++;
    const a = p[k];
    const b = p[k + 1];
    const span = b.d - a.d;
    const f = span > 0 ? Math.min(1, Math.max(0, (d - a.d) / span)) : 0;
    const lat = (pos.lat[a.i] as number) + ((pos.lat[b.i] as number) - (pos.lat[a.i] as number)) * f;
    const lon = (pos.lon[a.i] as number) + ((pos.lon[b.i] as number) - (pos.lon[a.i] as number)) * f;
    points.push({ lat, lon });
    distM.push(d - p[0].d);
  }
  return points.length >= 3 ? { points, distM } : undefined;
}

// --- het paar ---------------------------------------------------------------------------------------

export interface HeightCheckInput {
  // De punten met de hoogte van de kaart, op dezelfde afstanden als `distM`.
  points: readonly RoutePoint[];
  distM: readonly number[];
  height: LineHeight;
  watchGainM: number;
  wholeKm: number;
  wholeMinutes: number;
  builtAt: string;
  // De afstanden van de lijn van de loop (`runDetail.line.distM`), voor de kaartlijn in het profiel.
  lineDistM?: readonly number[];
}

// De kaarthoogte op een afstand, met een rechte lijn tussen de twee punten eromheen.
function eleAt(points: readonly RoutePoint[], distM: readonly number[], m: number): number | undefined {
  if (points.length === 0) return undefined;
  let lo = 0;
  let hi = distM.length - 1;
  if (m <= distM[0]) return points[0].ele;
  if (m >= distM[hi]) return points[hi].ele;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (distM[mid] <= m) lo = mid;
    else hi = mid;
  }
  const a = points[lo].ele;
  const b = points[hi].ele;
  if (!isNum(a) || !isNum(b)) return isNum(a) ? a : isNum(b) ? b : undefined;
  const span = distM[hi] - distM[lo];
  return span > 0 ? a + ((b - a) * (m - distM[lo])) / span : a;
}

// Het paar voor één loop. Undefined als de kaart geen bruikbare hoogte gaf of het horloge geen getal had.
export function heightCheckFrom(input: HeightCheckInput): HeightCheck | undefined {
  const ele = input.points.map((p) => p.ele);
  if (ele.filter(isNum).length < ele.length * 0.9 || !isNum(input.watchGainM) || input.watchGainM < 0) return undefined;
  const modelGainM = Math.round(climbAndDescent(ele, lineThresholdM(ele, input.height.kind)).ascentM);
  const check: HeightCheck = {
    version: 1,
    source: input.height.source,
    kind: input.height.kind,
    ...(input.height.checked ? { checked: input.height.checked } : {}),
    wholeKm: input.wholeKm,
    wholeMinutes: input.wholeMinutes,
    builtAt: input.builtAt,
    watchGainM: Math.round(input.watchGainM),
    modelGainM,
  };
  if (input.lineDistM && input.lineDistM.length >= 2) {
    check.line = input.lineDistM.map((m) => {
      const v = eleAt(input.points, input.distM, m);
      return isNum(v) ? round(v, 1) : null;
    });
  }
  return check;
}

// Gemaakt voor andere totalen (een correctie bij de bron): dan geldt hij niet meer.
export function isStaleHeightCheck(c: Pick<HeightCheck, 'wholeKm' | 'wholeMinutes'>, km: number, minutes: number): boolean {
  return Math.abs(c.wholeKm - km) > 0.05 || Math.abs(c.wholeMinutes - minutes) > 0.5;
}

// Een bewaard paar lezen (uit de opslag of een back-up). Een beschadigd paar is undefined en valt als geheel weg.
export function readHeightCheck(raw: unknown): HeightCheck | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || r.source !== 'mapterhorn' || (r.kind !== 'lidar' && r.kind !== 'model30')) return undefined;
  if (!isNum(r.wholeKm) || !isNum(r.wholeMinutes) || typeof r.builtAt !== 'string' || r.builtAt.length > 40) return undefined;
  if (!isNum(r.watchGainM) || !isNum(r.modelGainM) || r.watchGainM < 0 || r.modelGainM < 0 || r.watchGainM > 20_000 || r.modelGainM > 20_000) return undefined;
  const out: HeightCheck = { version: 1, source: 'mapterhorn', kind: r.kind, wholeKm: r.wholeKm, wholeMinutes: r.wholeMinutes, builtAt: r.builtAt, watchGainM: r.watchGainM, modelGainM: r.modelGainM };
  if (r.checked === 'pdok') out.checked = 'pdok';
  if (r.line !== undefined) {
    // 400: ruim boven het aantal punten van een lijn van de loop (LINE_POINTS); groeit die, dan ook dit.
    if (!Array.isArray(r.line) || r.line.length < 2 || r.line.length > 400 || !r.line.every((v) => v === null || isNum(v))) return undefined;
    out.line = r.line as (number | null)[];
  }
  return out;
}

// --- de paren en de marge --------------------------------------------------------------------------

export interface HeightPair {
  kind: LineHeightKind;
  // Horloge gedeeld door kaart.
  ratio: number;
  date: string;
}

// De bruikbare paren, nieuwste eerst: niet ingekort, voor de totalen van nu, en met genoeg stijging op de kaart.
export function heightPairs(logs: readonly Pick<SessionLog, 'heightCheck' | 'trim' | 'completedDate' | 'durationMinutes' | 'cardioData' | 'outdoorData'>[]): HeightPair[] {
  const out: HeightPair[] = [];
  for (const log of logs) {
    const c = log.heightCheck;
    if (!c || log.trim) continue;
    const { km, minutes } = testTotals(log);
    if (isStaleHeightCheck(c, km, minutes)) continue;
    if (c.modelGainM < MIN_PAIR_MODEL_M) continue;
    out.push({ kind: c.kind, ratio: c.watchGainM / c.modelGainM, date: log.completedDate });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date)).slice(0, PAIRS_KEPT);
}

export interface AscentMargin {
  // Plus of min zoveel meter, afgerond op 5.
  marginM: number;
  // Hoeveel paren er voor deze soort hoogte zijn (de punten in het routeblad tonen hoogstens CALIBRATION_PAIRS).
  pairs: number;
}

const round5 = (v: number) => Math.round(v / 5) * 5;

// Het deel van de stijging dat je horloge naar je eigen paren afwijkt: de scheefstand (de mediaan van horloge
// gedeeld door kaart, min 1) plus de spreiding (de mediaan van de afstand tot die mediaan). Begrensd.
export function learnedShare(ratios: readonly number[]): number | undefined {
  if (ratios.length < CALIBRATION_PAIRS) return undefined;
  const mid = median([...ratios]);
  if (!isNum(mid)) return undefined;
  const spread = median(ratios.map((r) => Math.abs(r - mid)));
  return Math.min(MAX_MARGIN_SHARE, Math.max(MIN_MARGIN_SHARE, Math.abs(mid - 1) + spread));
}

// De marge bij de stijging van een lus. `kind`: de soort hoogte van de lus (zonder: de routeplanner, als model
// van 30 m, en zonder eigen ijking want de paren zijn met de tegels gemaakt). Vrijwel vlak: geen marge, het
// routeblad zegt dan al "vrijwel vlak". Je eigen afwijking schuift in vanaf vijf paren, volledig bij tien.
export function ascentMargin(ascentM: number, kind: LineHeightKind | undefined, pairs: readonly HeightPair[]): AscentMargin | undefined {
  if (!isNum(ascentM) || ascentM < NEARLY_FLAT_M) return undefined;
  const start = START_MARGIN[kind ?? 'model30'];
  const mine = kind ? pairs.filter((p) => p.kind === kind) : [];
  const learned = learnedShare(mine.map((p) => p.ratio));
  const weight = learned === undefined ? 0 : Math.min(1, (mine.length - CALIBRATION_PAIRS + 1) / (CALIBRATION_PAIRS + 1));
  const share = learned === undefined ? start.share : (1 - weight) * start.share + weight * learned;
  const marginM = Math.max(start.floorM, round5(Math.max(MIN_MARGIN_SHARE, share) * ascentM));
  return { marginM, pairs: mine.length };
}

// --- de kaartlijn in het hoogteprofiel ----------------------------------------------------------------

// De kaarthoogte op de punten van de getoonde lijn, verschoven zodat hij op hetzelfde beginpunt start als het
// horloge: zo zie je waar de kaart hoger of lager klimt, zonder getal. Undefined bij Uit, zonder paar, bij een
// paar voor andere totalen, of als er te weinig punten zijn. `stored`: de afstanden waarop het paar gemaakt is
// (`log.runDetail.line.distM`); de getoonde lijn kan andere punten hebben, dan wordt op de afstand gelezen.
export function profileMapLine(
  log: Pick<SessionLog, 'heightCheck' | 'cardioData' | 'outdoorData' | 'durationMinutes' | 'trim'>,
  stored: readonly number[] | undefined,
  shown: { distM: readonly number[]; altitudeM: readonly (number | null)[] },
  mode: 'on' | 'noMargin' | 'off',
): (number | null)[] | undefined {
  if (log.trim) return undefined;
  const c = log.heightCheck;
  if (mode === 'off' || !c?.line || !stored || stored.length !== c.line.length) return undefined;
  const { km, minutes } = testTotals(log);
  if (isStaleHeightCheck(c, km, minutes)) return undefined;
  const pts: RoutePoint[] = c.line.map((ele) => ({ lat: 0, lon: 0, ...(isNum(ele) ? { ele } : {}) }));
  const raw = shown.distM.map((m) => eleAt(pts, stored, m));
  const first = raw.findIndex((v, i) => isNum(v) && isNum(shown.altitudeM[i]));
  if (first < 0 || raw.filter(isNum).length < raw.length * 0.8) return undefined;
  const shift = (shown.altitudeM[first] as number) - (raw[first] as number);
  return raw.map((v) => (isNum(v) ? round(v + shift, 1) : null));
}
