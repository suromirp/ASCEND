// Pace at zone 2: progress on easy runs. Heart rate at a given pace varies about 3% a day (Buchheit 2014),
// so compare averages over weeks and only comparable runs (Nuuttila et al. 2022). Each is converted to the
// middle of zone 2 by simple proportion: good enough for a trend, not for one run. Thresholds are in
// zone2Rules.ts. "Niet meetellen voor hartslag" leaves a training out here only; load and week count it.
// Plans nothing.

import type { SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { RunDetail } from '../../models/runDetail';
import { gainDisagreement, ownGainOf } from '../route/elevation';
import { isStaleRunDetail } from './detail/buildRunDetail';
import { isOnOwnNumbers } from './runClimb';
import { logSport } from '../history/sports';
import { plannedRpeTop, EASY_RPE_TOP } from '../today/coach';
import { zoneBpm, type HeartRateSettings } from '../body/heartRateZones';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import type { TrendPoint } from '../goals/readiness';
import type { GroundKind } from '../../models/runGround';
import { groundKindOf, isHilly } from './runGround';
import type { Zone2Piece } from '../../models/zone2Pieces';
import { isStaleZone2Pieces, kmPieces, readZone2Pieces, restOfRun } from './zone2Pieces';
import { ZONE2_RULES as R } from './zone2Rules';
import { hasRole, idIsTestOrRace, isTestOrRace } from '../planning/templateRoles';

/** One measurement per run: its pieces, or the whole run, converted to the reference heart rate. */
export interface Zone2Measurement {
  logId: string;
  date: string;
  /** Seconds per km at the reference heart rate. */
  paceSec: number;
  /** Minutes in pieces (the whole run without pieces) and the capped weight they give. */
  minutes: number;
  weight: number;
  /** 'rest': an easy run without a stable piece, by its kilometres after the first ten minutes. */
  from: 'stream' | 'km' | 'rest' | 'whole';
  pieces: number;
  /** Only a road run that was not too warm counts for the trend; the others are shown. */
  counts: boolean;
  ground: GroundKind;
  /** The climb of a hill run, in whole metres. */
  climbM?: number;
  warm?: boolean;
  /** The felt temperature, when the heart rate was corrected for warmth. */
  warmthC?: number;
}

/** Why a run says nothing about pace at zone 2. */
type LeftOutReason = 'excluded' | 'test' | 'hard' | 'afterHard' | 'outsideZone' | 'unplanned' | 'walking' | 'unsteady' | 'hills' | 'unknownGround' | 'noHeartRate' | 'warm';
interface LeftOutRun { logId: string; date: string; reason: LeftOutReason }

// A first estimate (too few runs) or a change with its band.
// Negative is faster. The rounded numbers are the ones in the text.
type Zone2Statement =
  | { kind: 'eerste-schatting'; paceSec: number; runs: number }
  | {
      kind: 'uitspraak';
      runs: number;
      changeSec: number;
      lowSec: number;
      highSec: number;
      verdict: 'sneller' | 'langzamer' | 'geen-duidelijke-verandering' | 'te-veel-verschil';
      // The band in steps of 5 seconds, as the text says it (low below high).
      roundedLow: number;
      roundedHigh: number;
      // The chart line, from the first run in the window to today.
      line: { fromDate: string; toDate: string; fromSec: number; toSec: number };
    };

export interface AerobicTrend {
  referenceHr: number;
  points: (TrendPoint & { paceSec: number; runs: number; week: string })[]; // Per week (week = its Monday), oldest first.
  runs: number;
  outsideZone: number; // Runs left out: no piece in zone 2 or, without pieces, a heart rate above zone 2 or far below it.
  afterHard: number; // Runs left out: pieces in zone 2, but all of them blocked by a hard stretch.
  /** Every run of the weeks on the card that does not count, newest first, each with the one true reason. */
  leftOut: LeftOutRun[];
  /** Every run with a measurement, oldest first; warm ones have counts: false. */
  measurements: Zone2Measurement[];
  statement?: Zone2Statement;
  /** Only with a statement: change per 4 weeks; negative is faster. */
  changeSec?: number;
  // The same change the other way round: beats at the same pace (negative is fewer). An estimate.
  bpmChange?: number;
  /** The line today and 4 weeks earlier, seconds per km at the reference heart rate. */
  recentSec?: number;
  earlierSec?: number;
}

/** The weeks on the card. */
export const WEEKS = 12;
const MAX_CLIMB_PER_KM = 15;
// With the flat pace per km, more climb can be corrected for (own assumption).
const MAX_CLIMB_PER_KM_FLAT = 30;
const BELOW_ZONE_BPM = 15;
// A resting heart rate outside this range is not believed; then the conversion is a simple proportion.
const RESTING_RANGE: [number, number] = [30, 100];

// Metres of climb per km. The watch's climb, unless gainDisagreement (engine/route/elevation.ts) distrusts
// it; then the own sum. Without a watch number the own sum counts, not 0.
function climbPerKm(watchGainM: number | undefined, km: number, log: SessionLog, rd: RunDetail | undefined): number {
  const untrusted = watchGainM === undefined || (!!log.detail && gainDisagreement(log.detail.quality.gainAgreementPct, ownGainOf(log.detail), watchGainM) !== undefined);
  if (untrusted && rd) {
    const own = rd.kms.reduce((n, k) => n + (k.gainM ?? 0), 0);
    if (rd.kms.some((k) => k.gainM !== undefined)) return own / km;
  }
  return (watchGainM ?? 0) / km;
}

// Flat pace against real pace, weighted by the distance of each km. A km without a corrected pace
// (less than 10 m up or down, or no elevation) counts with its plain pace.
function flatFactor(rd: RunDetail): number | undefined {
  if (!rd.kms.some((k) => k.gapSecKm !== undefined)) return undefined;
  let real = 0;
  let flat = 0;
  for (const k of rd.kms) {
    real += k.paceSecKm * k.distanceM;
    flat += (k.gapSecKm ?? k.paceSecKm) * k.distanceM;
  }
  return real > 0 ? flat / real : undefined;
}

export function formatPace(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// The pieces a run gives, or undefined when it has none and the whole run counts.
function piecesOfLog(l: SessionLog, km: number, minutes: number, rd: RunDetail | undefined): Zone2Piece[] | undefined {
  const z = readZone2Pieces(l.zone2Pieces);
  if (z && !isStaleZone2Pieces(z, km, minutes)) return z.pieces;
  if (rd && rd.kms.some((k) => k.hrAvg !== undefined)) return kmPieces(rd);
  return undefined;
}

// The end of the one hard stretch, only when it really is one short stretch. A gap of one reading does not
// end it, and a missing heart rate right after it says nothing about its end; a dropout or one reading at
// the limit would otherwise cut a hard block into parts.
function shortStretchEnd(rd: RunDetail, top: number, start: number): number | undefined {
  const { timeSec, hr } = rd.line;
  const above = (k: number) => (hr[k] ?? 0) > top;
  let from = timeSec.indexOf(start);
  let to = from;
  while (above(from - 1) || above(from - 2)) from -= above(from - 1) ? 1 : 2;
  while (above(to + 1) || above(to + 2)) to += above(to + 1) ? 1 : 2;
  const elsewhere = timeSec.filter((_, k) => (k < from || k > to) && above(k)).length;
  const endUnknown = to + 1 < timeSec.length && (hr[to + 1] ?? null) === null;
  if (elsewhere > 1 || endUnknown || timeSec[to] - timeSec[from] > R.hardShortSec) return undefined;
  return timeSec[to];
}

// The seconds [from, to) from the start in which no stable piece may begin. A hard stretch is above zone 3
// for more than hardSec. One stretch of at most hardShortSec blocks itself and the recovery; anything else
// blocks everything from the first (2026-12-21-one-short-hard-stretch.md).
function blockedByHardEffort(rd: RunDetail | undefined, top: number | undefined): [number, number] | undefined {
  if (!rd || top === undefined) return undefined;
  const { timeSec, hr } = rd.line;
  const stretches: { start: number; end: number }[] = [];
  let open: { start: number; end: number } | undefined;
  for (let k = 0; k <= timeSec.length; k++) {
    const h = hr[k];
    if (h !== null && h !== undefined && h > top) {
      open ??= { start: timeSec[k], end: timeSec[k] };
      open.end = timeSec[k];
      continue;
    }
    if (open && open.end - open.start > R.hardSec) stretches.push(open);
    open = undefined;
  }
  const first = stretches[0];
  if (!first) return undefined;
  const shortEnd = stretches.length === 1 ? shortStretchEnd(rd, top, first.start) : undefined;
  return [first.start, shortEnd === undefined ? Infinity : shortEnd + R.hardRecoverSec];
}

// Heart rate after the correction for warmth; `out` when it is too warm to count.
function warmth(l: SessionLog): { bpm: number; out: boolean; feels?: number } {
  const feels = l.detail?.conditions?.feelsC;
  if (feels === undefined || feels < R.heatFreeC) return { bpm: 0, out: false };
  if (feels > R.heatOutC) return { bpm: R.heatBpmPerC * (R.heatOutC - R.heatFreeC), out: true, feels };
  return { bpm: R.heatBpmPerC * (feels - R.heatFreeC), out: false, feels };
}

interface Candidate {
  logId: string;
  date: string;
  km: number;
  minutes: number;
  from: Zone2Measurement['from'];
  // Per piece, or the whole run.
  parts: { paceSec: number; bpm: number; sec: number }[];
  warm: boolean;
  warmthC?: number;
  ground: GroundKind;
  climbM?: number;
}

/** Setting "Tempo uit stabiele stukken"; absent is on. */
export const tempoPiecesOn = (s: { tempoStablePieces?: boolean } | undefined): boolean => s?.tempoStablePieces !== false;

export interface AerobicTrendOptions {
  // Setting "Tempo uit stabiele stukken". Off: the average heart rate of a planned easy or long run.
  pieces?: boolean;
}

export function aerobicTrend(logs: SessionLog[], templates: SessionTemplate[], program: Program | null | undefined, hr: HeartRateSettings | undefined, today: string, excludedLogIds?: ReadonlySet<string>, options: AerobicTrendOptions = {}): AerobicTrend {
  const usePieces = options.pieces !== false;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const band = zoneBpm(2, hr);
  const hardTop = zoneBpm(R.hardZone, hr)?.[1];
  const since = addDays(mondayOfWeek(today), -7 * (WEEKS - 1));
  const leftOut: LeftOutRun[] = [];
  const candidates: Candidate[] = logs.flatMap((l): Candidate[] => {
    if (l.completedDate < since || l.completedDate > today || logSport(l) !== 'running') return [];
    const out = (reason: LeftOutReason): Candidate[] => { leftOut.push({ logId: l.id, date: l.completedDate, reason }); return []; };
    if (excludedLogIds?.has(l.id)) return out('excluded');
    const d = l.cardioData ?? l.outdoorData;
    const km = d?.distanceKm ?? 0;
    const minutes = d?.durationMinutes || l.durationMinutes;
    const bpm = d?.avgHeartRate ?? 0;
    if (km <= 0 || minutes <= 0) return [];
    // Own numbers put back: the kilometres and pieces of the source are still on the log, but your numbers count. The
    // weather of that day stays true, whoever measured the run.
    const own = isOnOwnNumbers(l);
    const rd = !own && l.runDetail && !isStaleRunDetail(l.runDetail, km, minutes) ? l.runDetail : undefined;
    const heat = warmth(l);
    const climb = climbPerKm(d?.elevationGainM, km, l, rd);
    const ground = groundKindOf(l, climb);
    // A run that is shown but does not count for the line gets its one reason here, the ground before the warmth.
    const shown = (from: Candidate['from'], parts: Candidate['parts']): Candidate[] => {
      if (ground !== 'road') out(ground === 'hills' ? 'hills' : 'unknownGround');
      else if (heat.out) out('warm');
      return [{ logId: l.id, date: l.completedDate, km, minutes, from, parts, warm: heat.out, warmthC: heat.feels, ground, ...(ground === 'hills' && isHilly(climb) ? { climbM: Math.round(climb * km) } : {}) }];
    };
    const t = byId.get(l.templateId);
    const top = t ? plannedRpeTop(t, l.completedDate, program) : undefined;
    const easy = top !== undefined && top <= EASY_RPE_TOP;
    const isTest = t ? isTestOrRace(t) : idIsTestOrRace(l.templateId, byId);
    const pieces = !usePieces || own || d?.environment === 'treadmill' ? undefined : piecesOfLog(l, km, minutes, rd);
    if (pieces) {
      // Any outdoor run with pieces counts, except a test or race.
      if (isTest) return out('test');
      const blocked = blockedByHardEffort(rd, hardTop);
      const free = (startSec: number) => !blocked || startSec < blocked[0] || startSec >= blocked[1];
      const inBand = (bpmOf: number) => !band || (bpmOf >= band[0] && bpmOf <= band[1]);
      // The zone first, then the hard stretch: each left-out run gets one reason, the true one.
      const inZone = pieces.filter((p) => inBand(p.hr - heat.bpm));
      const usable = inZone.filter((p) => free(p.startSec));
      if (usable.reduce((n, p) => n + p.sec, 0) >= R.minRunSec) return shown(pieces[0].from, usable.map((p) => ({ paceSec: p.paceSecKm, bpm: p.hr - heat.bpm, sec: p.sec })));
      if (pieces.length > 0 && inZone.length === 0) return out('outsideZone');
      if (inZone.length > 0 && usable.length === 0) return out('afterHard');
      // Too little in stable pieces: traffic lights and small hills cut a run up, but the whole kilometres of an easy
      // run still say something.
      if (!easy) return out(usable.length > 0 ? 'unsteady' : top === undefined ? 'unplanned' : 'hard');
      // Running with walking in between has no pace of its own.
      if (t && hasRole(t, 'start_only')) return out('walking');
      const rest = rd && restOfRun(rd, free);
      if (!rest) return out(rd && restOfRun(rd, () => true) ? 'afterHard' : 'unsteady');
      const bpmRest = rest.hr - heat.bpm;
      if (!inBand(bpmRest)) return out('outsideZone');
      return shown('rest', [{ paceSec: rest.paceSecKm, bpm: bpmRest, sec: rest.sec }]);
    }
    // Without pieces: planned easy and long runs, as a whole.
    if (isTest) return out('test');
    if (!easy) return out(top === undefined ? 'unplanned' : 'hard');
    if (bpm <= 0) return out('noHeartRate');
    // The flat pace only above the old limit, so runs with and without run in detail stay comparable.
    const flat = rd && climb > MAX_CLIMB_PER_KM ? flatFactor(rd) : undefined;
    if (climb > (flat !== undefined ? MAX_CLIMB_PER_KM_FLAT : MAX_CLIMB_PER_KM)) return out('hills');
    // A little under zone 2 still counts: a watch on zones from the maximum heart rate runs easy runs low.
    // Above zone 2 is no easy run.
    const corrected = bpm - heat.bpm;
    if (band && (corrected < band[0] - BELOW_ZONE_BPM || corrected > band[1])) return out('outsideZone');
    return shown('whole', [{ paceSec: ((minutes * 60) / km) * (flat ?? 1), bpm: corrected, sec: minutes * 60 }]);
  });

  const allBpm = candidates.flatMap((c) => c.parts.map((p) => p.bpm)).sort((a, b) => a - b);
  const referenceHr = band ? Math.round((band[0] + band[1]) / 2) : Math.round(allBpm[Math.floor(allBpm.length / 2)] ?? 0);
  const rest = hr?.restingHr !== undefined && hr.restingHr >= RESTING_RANGE[0] && hr.restingHr <= RESTING_RANGE[1] && hr.restingHr < referenceHr - 10 ? hr.restingHr : 0;
  // Through the heart rate reserve: faster when the heart rate was lower.
  const atReference = (paceSec: number, bpm: number) => (bpm > rest ? paceSec * ((bpm - rest) / (referenceHr - rest)) : paceSec);

  const measurements: Zone2Measurement[] = candidates
    .map((c) => {
      const sec = c.parts.reduce((n, p) => n + p.sec, 0);
      const paceSec = c.parts.reduce((n, p) => n + atReference(p.paceSec, p.bpm) * p.sec, 0) / sec;
      const minutes = sec / 60;
      return {
        logId: c.logId,
        date: c.date,
        paceSec,
        minutes,
        weight: Math.min(minutes, R.runWeightCapMin) * (c.from === 'rest' ? R.restWeight : 1),
        from: c.from,
        pieces: c.from === 'whole' || c.from === 'rest' ? 0 : c.parts.length,
        counts: !c.warm && c.ground === 'road',
        ground: c.ground,
        ...(c.climbM !== undefined ? { climbM: c.climbM } : {}),
        ...(c.warm ? { warm: true } : {}),
        ...(c.warmthC !== undefined ? { warmthC: c.warmthC } : {}),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.logId.localeCompare(b.logId));
  const counted = measurements.filter((m) => m.counts);

  const weeks = new Map<string, { w: number; weighted: number; runs: number }>();
  for (const m of counted) {
    const wk = mondayOfWeek(m.date);
    const acc = weeks.get(wk) ?? { w: 0, weighted: 0, runs: 0 };
    acc.w += m.weight;
    acc.weighted += m.paceSec * m.weight;
    acc.runs += 1;
    weeks.set(wk, acc);
  }
  const points = [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([w, acc]) => {
      const paceSec = acc.weighted / acc.w;
      // Plotted as minus seconds, so faster reads as a line going up.
      return { label: `week van ${w.slice(8, 10).replace(/^0/, '')}-${w.slice(5, 7).replace(/^0/, '')}`, value: -paceSec, paceSec, runs: acc.runs, week: w };
    });

  const statement = zone2Statement(counted, today);
  leftOut.sort((a, b) => b.date.localeCompare(a.date) || a.logId.localeCompare(b.logId));
  const count = (reason: LeftOutReason) => leftOut.filter((x) => x.reason === reason).length;
  const base = { referenceHr, points, runs: counted.length, outsideZone: count('outsideZone'), afterHard: count('afterHard'), leftOut, measurements, statement };
  if (statement?.kind !== 'uitspraak') return base;
  const recent = statement.line.toSec;
  const earlier = recent - statement.changeSec;
  return { ...base, changeSec: statement.changeSec, bpmChange: referenceHr * (recent / earlier - 1), recentSec: recent, earlierSec: earlier };
}

const roundTo = (v: number) => Math.round(v / R.roundSec) * R.roundSec + 0;

// One weighted straight line through the last 8 weeks, with an 80 percent band from the spread around
// it and a floor. Deterministic.
function zone2Statement(counted: Zone2Measurement[], today: string): Zone2Statement | undefined {
  const from = addDays(today, -7 * R.lineWeeks);
  const xs = counted.filter((m) => m.date > from && m.date <= today);
  if (xs.length === 0) return undefined;
  const totalW = xs.reduce((n, m) => n + m.weight, 0);
  const mean = xs.reduce((n, m) => n + m.paceSec * m.weight, 0) / totalW;
  const span = daysBetween(xs[0].date, xs[xs.length - 1].date);
  const weekCount = new Set(xs.map((m) => mondayOfWeek(m.date))).size;
  if (xs.length < R.firstRuns || span < R.firstSpanDays || weekCount < R.firstWeeks) return { kind: 'eerste-schatting', paceSec: mean, runs: xs.length };
  const n = xs.length;
  // Weights scaled to add up to n; x in days up to today (negative).
  const pts = xs.map((m) => ({ x: -daysBetween(m.date, today), y: m.paceSec, w: (m.weight * n) / totalW }));
  const xbar = pts.reduce((s, p) => s + p.w * p.x, 0) / n;
  const ybar = pts.reduce((s, p) => s + p.w * p.y, 0) / n;
  const sxx = pts.reduce((s, p) => s + p.w * (p.x - xbar) ** 2, 0);
  const slope = pts.reduce((s, p) => s + p.w * (p.x - xbar) * (p.y - ybar), 0) / sxx;
  const at = (x: number) => ybar + slope * (x - xbar);
  const sse = pts.reduce((s, p) => s + p.w * (p.y - at(p.x)) ** 2, 0);
  const spread = Math.max(Math.sqrt(sse / (n - 2)), R.minSpread * ybar);
  const changeSec = slope * R.firstSpanDays;
  const half = (R.bandT[n - 2 - 4] ?? R.bandTMany) * (spread / Math.sqrt(sxx)) * R.firstSpanDays;
  const lowSec = changeSec - half;
  const highSec = changeSec + half;
  const verdict = highSec - lowSec > R.tooWideSec ? 'te-veel-verschil' : lowSec < 0 && highSec > 0 ? 'geen-duidelijke-verandering' : changeSec < 0 ? 'sneller' : 'langzamer';
  return {
    kind: 'uitspraak',
    runs: n,
    changeSec,
    lowSec,
    highSec,
    verdict,
    roundedLow: roundTo(lowSec),
    roundedHigh: roundTo(highSec),
    line: { fromDate: xs[0].date, toDate: today, fromSec: at(pts[0].x), toSec: at(0) },
  };
}

/** The band in words, the same wherever it is said. Negative is faster. */
export function bandPhrase(s: { roundedLow: number; roundedHigh: number }): string {
  const { roundedLow: lo, roundedHigh: hi } = s;
  if (lo === 0 && hi === 0) return 'gelijk';
  if (lo < 0 && hi > 0) return `tussen ${-lo} seconden sneller en ${hi} seconden langzamer`;
  const faster = hi <= 0;
  const [near, far] = faster ? [-hi, -lo] : [lo, hi];
  const word = faster ? 'sneller' : 'langzamer';
  if (near === far) return `ongeveer ${far} seconden ${word}`;
  if (near === 0) return `tot ongeveer ${far} seconden ${word}`;
  return `ongeveer ${near} tot ${far} seconden ${word}`;
}

/** What counts, in two lines, for the card and Je stand. Without zones there is no zone 2 to name. */
export function zone2Criteria(trend: Pick<AerobicTrend, 'runs' | 'referenceHr'>, pieces: boolean, zones = true): string[] {
  const runs = trend.runs > 0 ? ` (${trend.runs} ${trend.runs === 1 ? 'loop' : 'lopen'})` : '';
  const what = pieces
    ? `Telt mee${runs}: op de weg, stukken van minstens 5 minuten stabiel${zones ? ' in zone 2' : ''} op vlak terrein, samen minstens ${R.minRunSec / 60} minuten, en rustige lopen met minder voor de helft`
    : `Telt mee: vlakke rustige en lange duurlopen op de weg, met de gemiddelde hartslag van de hele loop${runs}`;
  return [
    trend.referenceHr > 0 ? `${what}. Omgerekend naar ${trend.referenceHr} slagen per minuut.` : `${what}.`,
    `Een loop boven ${R.heatOutC} graden gevoelstemperatuur telt niet mee.`,
  ];
}

/** Why runs were left out, one sentence per reason; the same for the card and the row Efficiëntie. */
export function leftOutNotes({ outsideZone, afterHard }: Pick<AerobicTrend, 'outsideZone' | 'afterHard'>): string[] {
  const notes: string[] = [];
  if (outsideZone > 0) notes.push(outsideZone === 1 ? '1 loop lag te ver van zone 2 en telt niet mee.' : `${outsideZone} lopen lagen te ver van zone 2 en tellen niet mee.`);
  if (afterHard > 0) notes.push(`${afterHard === 1 ? '1 loop telt' : `${afterHard} lopen tellen`} niet mee: na een hard stuk zegt je hartslag te weinig.`);
  return notes;
}

/** The threshold for a statement in words, from the same rules as zone2Statement. */
export const firstRulePhrase = () => `verspreid over minstens ${R.firstSpanDays / 7} weken, in minstens ${R.firstWeeks} daarvan`;

const capital = (t: string) => `${t[0].toUpperCase()}${t.slice(1)}`;

/** One sentence on the trend, from the same statement as the chart and the figures. */
export function trendVerdict(trend: Pick<AerobicTrend, 'statement' | 'referenceHr'>): string | undefined {
  const s = trend.statement;
  if (!s) return undefined;
  if (s.kind === 'eerste-schatting') {
    return `Eerste schatting: rond ${formatPace(s.paceSec)} per km${trend.referenceHr > 0 ? ` bij ${trend.referenceHr} slagen` : ''}. Of het verandert, zie je na ${R.firstRuns} lopen op de weg, ${firstRulePhrase()}.`;
  }
  if (s.verdict === 'te-veel-verschil') return 'Nog te veel verschil tussen je lopen om iets te zeggen. Vooruitgang gaat in weken, niet per loop.';
  const phrase = bandPhrase(s);
  if (phrase === 'gelijk') return 'Gelijk aan een maand geleden. Vooruitgang gaat in weken, niet per loop.';
  if (s.verdict === 'geen-duidelijke-verandering') return `Nog geen duidelijke verandering: ${phrase} per km dan een maand geleden.`;
  return s.verdict === 'sneller'
    ? `${capital(phrase)} per km dan een maand geleden, bij dezelfde hartslag. Dat past bij fitter worden.`
    : `${capital(phrase)} per km dan een maand geleden. Moe, warm of weinig geslapen? Kijk hoe het de komende weken gaat.`;
}

/** The big number on the card, from road runs only: the line today, else their average. */
export function trendHeadline(trend: Pick<AerobicTrend, 'statement' | 'recentSec'>): number | undefined {
  const s = trend.statement;
  return s?.kind === 'eerste-schatting' ? s.paceSec : trend.recentSec;
}

export interface ProgressCelebrated {
  date: string;
  /** The side of the band closest to zero when it was said (negative is faster). */
  changeSec: number;
}

// At most every two weeks, and only when it improved again by at least 3 seconds.
const CELEBRATE_EVERY_DAYS = 14;
const CELEBRATE_FURTHER_SEC = 3;

/** The side of the band closest to zero. */
export function celebratedChange(trend: Pick<AerobicTrend, 'statement'>): number | undefined {
  const s = trend.statement;
  return s?.kind === 'uitspraak' && s.verdict === 'sneller' ? s.highSec : undefined;
}

export function progressMoment(trend: Pick<AerobicTrend, 'statement'>, last: ProgressCelebrated | undefined, today: string): string | undefined {
  const near = celebratedChange(trend);
  const s = trend.statement;
  if (near === undefined || s?.kind !== 'uitspraak' || near > -R.celebrateSec) return undefined;
  if (last && (today < addDays(last.date, CELEBRATE_EVERY_DAYS) || near > last.changeSec - CELEBRATE_FURTHER_SEC)) return undefined;
  return `Een goed teken: bij dezelfde hartslag loop je ${bandPhrase(s)} per km dan een maand geleden. Dat is de trend over weken, niet één loopje.`;
}
