// Each topic a line after a run can be about, with its basis and the reason shown with it.

import type { SessionLog } from '../../../models/training';
import { formatNumberNL } from '../../../utils/number';
import { zoneBpm } from '../../body/heartRateZones';
import { formatPace } from '../aerobicTrend';
import {
  baselineOf,
  comparableLogs,
  median,
  windowOf,
  WINDOW_DAYS,
  type ComparisonContext,
  type InsightTopic,
  type NotComparable,
} from '../runComparison';
import {
  NOISE,
  STRENGTH_FOR_A_LINE,
  climbsOf,
  descentsOf,
  driftOf,
  efficiencyOf,
  formOf,
  isUnavailable,
  LONG_RUN_SEC,
  type ClimbFact,
} from '../runMetrics';
import type { InsightLine, RunInsightInput, InsightTone } from './insightModel';

const TITLE: Record<InsightTopic, string> = {
  efficiency: 'Efficiëntie',
  drift: 'Lange dagen',
  climb: 'Bergop',
  descent: 'Bergaf',
  form: 'Pas en vorm',
};

const NUMBER_WORD: Record<number, string> = { 3: 'drie', 4: 'vier', 5: 'vijf' };
const count = (n: number) => NUMBER_WORD[n] ?? String(n);
export const num = (n: number, decimals = 0) => formatNumberNL(n, decimals);
export const rounded = (n: number) => Math.round(n);

const PRIORITY: NotComparable['code'][] = ['windy', 'rainy', 'temperature', 'legsTired', 'heartRateSource', 'noMatch', 'otherDistance', 'unavailableMetric', 'treadmill', 'outdoor', 'noDetail', 'otherKind'];

/** The reason that took the most earlier trainings out, or "too few". */
export function mainReason(reasons: NotComparable[]): NotComparable | undefined {
  if (reasons.length === 0) return undefined;
  if (reasons.length === 1) return reasons[0];
  const tooFew = reasons.find((r) => r.code === 'tooFew');
  const others = reasons.filter((r) => r.code !== 'tooFew').sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || PRIORITY.indexOf(a.code) - PRIORITY.indexOf(b.code));
  const top = others[0];
  if (top && (!tooFew || (top.count ?? 0) > (tooFew.count ?? 0))) return top;
  return tooFew ?? top;
}

function strengthWords(strength: number): string {
  const s = Math.abs(strength);
  if (s >= 3) return 'meer dan drie keer zo groot';
  if (s >= 2) return 'ruim twee keer zo groot';
  return 'ruim anderhalf keer zo groot';
}

const dateLabel = (iso: string) => `${Number(iso.slice(8, 10))}-${Number(iso.slice(5, 7))}`;

function basisFor(logs: SessionLog[], noun: string, extra: string[] = [], notes: string[] = []): InsightLine['basis'] {
  const criteria = [`${logs.length} ${noun} in de laatste ${WINDOW_DAYS / 7} weken`, ...extra];
  const temps = [...logs.map((l) => l.detail?.conditions?.tempC)].filter((t): t is number => t !== undefined);
  if (temps.length >= 2) {
    const lo = rounded(Math.min(...temps));
    const hi = rounded(Math.max(...temps));
    criteria.push(lo === hi ? `rond ${lo} graden` : `tussen ${lo} en ${hi} graden`);
  }
  return { logIds: logs.map((l) => l.id), criteria, notes };
}

function weatherNote(subject: SessionLog, logs: SessionLog[]): string | undefined {
  const own = subject.detail?.conditions;
  const mine = own ? (own.feelsC ?? own.tempC) : undefined;
  const theirs = logs.map((l) => l.detail?.conditions).map((c) => (c ? (c.feelsC ?? c.tempC) : undefined)).filter((v): v is number => v !== undefined);
  if (mine === undefined || theirs.length === 0) return undefined;
  const diff = rounded(mine - median(theirs));
  return `Het was ${Math.abs(diff)} graden ${diff >= 0 ? 'warmer' : 'kouder'} dan bij je laatste lopen. Dat kan het verschil verklaren.`;
}

// One topic.

export interface TopicResult {
  line?: InsightLine;
  // Comparison possible, nothing worth a line.
  compared?: boolean;
  reason?: NotComparable;
  // How many earlier trainings were good enough, when too few.
  found?: number;
  weather?: string;
}

export function efficiencyTopic(input: RunInsightInput, ctx: ComparisonContext): TopicResult {
  const { log } = input;
  const cmp = comparableLogs(log, 'efficiency', ctx);
  const reason = mainReason(cmp.reasons);
  if (!cmp.enough || cmp.referenceHr === undefined) return { reason, found: cmp.logs.length };
  const zone = zoneBpm(2, input.hr);
  const value = (l: SessionLog) => {
    const r = efficiencyOf(l.detail, cmp.referenceHr as number, zone, windowOf('efficiency', l.detail?.movingSec ?? 0));
    return isUnavailable(r) ? undefined : r;
  };
  const mine = value(log);
  const earlier = cmp.logs.map((l) => ({ l, v: value(l) })).filter((x): x is { l: SessionLog; v: NonNullable<ReturnType<typeof value>> } => !!x.v);
  const base = baselineOf(earlier.map((x) => x.v.paceAtRefSec));
  if (!mine || !base) return { compared: false, reason };
  const sec = mine.paceAtRefSec - base.median;
  const pct = (sec / base.median) * 100;
  const strength = -pct / NOISE.efficiencyPct;
  const long = log.detail!.movingSec >= LONG_RUN_SEC;
  const noun = long ? 'loopjes' : 'rustige loopjes';
  const hrs = earlier.map((x) => x.v.blockHeartRate);
  const series: InsightLine['series'] = [...earlier].reverse().map((x) => ({ label: dateLabel(x.l.completedDate), value: -x.v.paceAtRefSec }));
  series.push({ label: dateLabel(log.completedDate), value: -mine.paceAtRefSec, current: true });
  const tone: InsightTone | undefined = strength >= STRENGTH_FOR_A_LINE ? 'better' : strength <= -STRENGTH_FOR_A_LINE ? 'watch' : undefined;
  if (!tone) return { compared: true };
  const n = base.n;
  const seconds = Math.abs(rounded(sec));
  const line: InsightLine = {
    topic: 'efficiency',
    tone,
    word: tone === 'better' ? 'Beter' : 'Let op',
    title: TITLE.efficiency,
    text:
      tone === 'better'
        ? `Bij dezelfde hartslag liep je ${seconds} seconden per km sneller dan je laatste ${count(n)} ${noun}.`
        : `Bij dezelfde hartslag liep je ${seconds} seconden per km trager dan je laatste ${count(n)} ${noun}. Eén loop zegt weinig. Kijk of je benen moe waren.`,
    change: -sec,
    unit: 'sPerKm',
    strength,
    figures: {
      todayLabel: 'Vandaag',
      middleLabel: `Je laatste ${count(n)}`,
      today: `${formatPace(mine.paceAtRefSec)} per km`,
      middle: `${formatPace(base.median)} per km`,
      difference: `${seconds} s per km ${tone === 'better' ? 'sneller' : 'trager'}`,
    },
    series,
    seriesFormat: 'pace',
    strengthText: `Eén loop schommelt zelf zo'n 3 tot 4 procent. Dit verschil is ${num(Math.abs(pct), 1)} procent, ${strengthWords(strength)}. Dat is de moeite waard. De trend op Je stand zegt meer.`,
    meaning:
      tone === 'better'
        ? 'Bij hetzelfde tempo had je hart minder werk, of bij dezelfde hartslag ging je sneller. Eén loop is geen fitheid. Die zie je in de trend over weken.'
        : 'Je hart had meer werk bij hetzelfde tempo. Dat gebeurt na slecht slapen, bij warmte of met moe gelopen benen. Eén loop zegt weinig. Neem de komende dagen rustig aan en kijk naar de trend.',
    basis: basisFor(
      earlier.map((x) => x.l),
      noun,
      ['vlak en rustig', rounded(Math.min(...hrs)) === rounded(Math.max(...hrs)) ? `hartslag rond ${rounded(hrs[0])}` : `hartslag ${rounded(Math.min(...hrs))} tot ${rounded(Math.max(...hrs))}`],
      cmp.verdict === 'explains-worse' || cmp.verdict === 'explains-better' ? [weatherNote(log, cmp.logs) ?? ''].filter(Boolean) : [],
    ),
  };
  return withWeather({ line }, cmp.verdict, log, cmp.logs);
}

// Weather that can explain the direction gives no line, only that it played a part.
function withWeather(result: TopicResult, verdict: ReturnType<typeof comparableLogs>['verdict'], log: SessionLog, logs: SessionLog[]): TopicResult {
  const line = result.line;
  if (!line || line.tone === 'fact') return result;
  const explains = (verdict === 'explains-worse' && line.tone === 'watch') || (verdict === 'explains-better' && line.tone === 'better');
  if (!explains) return result;
  return { compared: true, weather: weatherNote(log, logs) };
}

export function driftTopic(input: RunInsightInput, ctx: ComparisonContext): TopicResult {
  const { log } = input;
  const cmp = comparableLogs(log, 'drift', ctx);
  const reason = mainReason(cmp.reasons);
  if (!cmp.enough) return { reason, found: cmp.logs.length };
  const mine = driftOf(log.detail);
  if (isUnavailable(mine)) return { reason };
  const earlier = cmp.logs.map((l) => ({ l, d: driftOf(l.detail) })).filter((x): x is { l: SessionLog; d: Exclude<ReturnType<typeof driftOf>, { unavailable: unknown }> } => !isUnavailable(x.d));
  const base = baselineOf(earlier.map((x) => x.d.percent));
  if (!base) return { reason };
  // Own thresholds: 3 points lower is Beter; over 8 percent and 3 points above the median is Let op.
  const lower = base.median - mine.percent;
  const better = lower >= 3;
  const watch = mine.percent > 8 && mine.percent - base.median >= 3;
  if (!better && !watch) return { compared: true };
  const strength = lower / NOISE.driftPoints;
  const series: InsightLine['series'] = [...earlier].reverse().map((x) => ({ label: dateLabel(x.l.completedDate), value: -x.d.percent }));
  series.push({ label: dateLabel(log.completedDate), value: -mine.percent, current: true });
  const tone: InsightTone = better ? 'better' : 'watch';
  const line: InsightLine = {
    topic: 'drift',
    tone,
    word: better ? 'Beter' : 'Let op',
    title: TITLE.drift,
    text: better
      ? `Je tempo per hartslag zakte in de tweede helft ${num(Math.max(0, mine.percent), 1)} procent, tegen ${num(base.median, 1)} procent bij je laatste ${count(base.n)} lange loopjes.`
      : `Je tempo per hartslag zakte in de tweede helft ${num(mine.percent, 1)} procent, meer dan de ${num(base.median, 1)} procent van je laatste ${count(base.n)} lange loopjes. Eet en drink bij een lange loop eerder of begin rustiger.`,
    change: lower,
    unit: 'pctPoints',
    strength,
    figures: {
      todayLabel: 'Vandaag',
      middleLabel: `Je laatste ${count(base.n)}`,
      today: `${num(mine.percent, 1)}%`,
      middle: `${num(base.median, 1)}%`,
      difference: `${num(Math.abs(lower), 1)} procentpunt ${lower > 0 ? 'lager' : 'hoger'}`,
    },
    series,
    seriesFormat: 'percent',
    strengthText: `Drift schommelt per loop zo'n 3 procentpunten en verschilt sterk per persoon. Dit verschil is ${num(Math.abs(lower), 1)} procentpunten. Onder de 5 procent noemt een coach goed. Dat is een richtlijn, geen gemeten grens.`,
    meaning: better
      ? 'Je hartslag bleef beter bij je tempo in de tweede helft. Dat past bij een dag waarop eten, drinken en tempo klopten.'
      : 'Je hartslag liep in de tweede helft op bij hetzelfde tempo. Dat gebeurt bij warmte, te weinig eten en drinken of een te snel begin. Start de volgende lange loop rustiger en eet en drink eerder.',
    basis: basisFor(earlier.map((x) => x.l), 'lange loopjes', ['vlak en rustig', 'minstens 45 minuten in een stuk'], cmp.verdict === 'explains-worse' || cmp.verdict === 'explains-better' ? [weatherNote(log, cmp.logs) ?? ''].filter(Boolean) : []),
  };
  return withWeather({ line }, cmp.verdict, log, cmp.logs);
}

export function climbTopic(input: RunInsightInput, ctx: ComparisonContext): TopicResult {
  const { log } = input;
  const cmp = comparableLogs(log, 'climb', ctx);
  const reason = mainReason(cmp.reasons);
  if (!cmp.enough) return { reason, found: cmp.logs.length };
  const mine = climbsOf(log.detail);
  if (isUnavailable(mine)) return { reason };
  // The biggest climb that has earlier ones in its class.
  const forClass = (l: SessionLog, gradeFrom: number): ClimbFact | undefined => {
    const r = climbsOf(l.detail);
    return isUnavailable(r) ? undefined : r.filter((c) => c.gradeFrom === gradeFrom).sort((a, b) => b.metres - a.metres)[0];
  };
  for (const c of [...mine].sort((a, b) => b.metres - a.metres)) {
    const earlier = cmp.logs.map((l) => ({ l, c: forClass(l, c.gradeFrom) })).filter((x): x is { l: SessionLog; c: ClimbFact } => !!x.c);
    const base = baselineOf(earlier.map((x) => x.c.metresPerHour));
    if (!base) continue;
    const baseHr = (() => {
      const hrs = earlier.map((x) => x.c.heartRate).filter((h): h is number => h !== undefined);
      return hrs.length >= 3 ? median(hrs) : undefined;
    })();
    const speedPct = ((c.metresPerHour - base.median) / base.median) * 100;
    const hrDiff = c.heartRate !== undefined && baseHr !== undefined ? c.heartRate - baseHr : undefined;
    // Own assumptions: 8% faster with a heart rate at most 4 beats higher, or 5 beats lower at a speed within 5%.
    const fasterBetter = speedPct >= 8 && (hrDiff === undefined || hrDiff <= 4);
    const calmerBetter = hrDiff !== undefined && hrDiff <= -5 && Math.abs(speedPct) <= 5;
    const slowerWatch = speedPct <= -8 && hrDiff !== undefined && hrDiff >= 0;
    if (!fasterBetter && !calmerBetter && !slowerWatch) return { compared: true };
    const better = fasterBetter || calmerBetter;
    const strength = fasterBetter ? speedPct / NOISE.climbPct : calmerBetter ? 1.5 + Math.max(0, -hrDiff! - 5) / 10 : speedPct / NOISE.climbPct;
    const mph = rounded(c.metresPerHour);
    const mid = rounded(base.median);
    const hrPhrase = hrDiff === undefined ? '' : hrDiff < -4 ? ', bij een lagere hartslag' : hrDiff <= 4 ? ', bij dezelfde hartslag' : ', bij een hogere hartslag';
    const text = fasterBetter
      ? `Je klom ${rounded(speedPct)} procent sneller, ${mph} meter per uur tegen ${mid}${hrPhrase}.`
      : calmerBetter
        ? `Je klom even snel, ${mph} tegen ${mid} meter per uur, met een hartslag die ${Math.abs(rounded(hrDiff!))} slagen lager lag.`
        : `Je klom ${Math.abs(rounded(speedPct))} procent trager, ${mph} meter per uur tegen ${mid}${hrPhrase}. Neem de volgende klim wat rustiger.`;
    const series: InsightLine['series'] = [...earlier].reverse().map((x) => ({ label: dateLabel(x.l.completedDate), value: x.c.metresPerHour }));
    series.push({ label: dateLabel(log.completedDate), value: c.metresPerHour, current: true });
    const line: InsightLine = {
      topic: 'climb',
      tone: better ? 'better' : 'watch',
      word: better ? 'Beter' : 'Let op',
      title: TITLE.climb,
      text,
      change: c.metresPerHour - base.median,
      unit: 'pct',
      strength,
      figures: {
        todayLabel: 'Vandaag',
        middleLabel: `Je laatste ${count(base.n)}`,
        today: `${mph} m per uur`,
        middle: `${mid} m per uur`,
        difference: `${Math.abs(rounded(speedPct))}% ${speedPct >= 0 ? 'sneller' : 'trager'}`,
      },
      series,
      seriesFormat: 'metresPerHour',
      strengthText: `Klimsnelheid schommelt zelf zo'n 8 procent en hangt sterk af van de helling en je rugzak. Daarom telt alleen klimmen op ${c.gradeFrom} tot ${c.gradeFrom + 4} procent helling en met een rugzak binnen 2 kg. Dit verschil is ${num(Math.abs(speedPct), 1)} procent.`,
      meaning: better
        ? 'Je klom efficiënter dan je laatste tochten op vergelijkbare helling. Dat heb je voor je doel nodig: dezelfde hoogtemeters met minder werk.'
        : 'Je klom langzamer terwijl je hartslag niet lager was. Dat gebeurt bij vermoeide benen, warmte of een zwaardere rugzak. Neem de volgende klim in een rustiger tempo.',
      basis: basisFor(earlier.map((x) => x.l), 'tochten', [`klim van ${c.gradeFrom} tot ${c.gradeFrom + 4} procent helling`, 'rugzak binnen 2 kg'], cmp.verdict === 'explains-worse' || cmp.verdict === 'explains-better' ? [weatherNote(log, cmp.logs) ?? ''].filter(Boolean) : []),
    };
    return withWeather({ line }, cmp.verdict, log, cmp.logs);
  }
  return { compared: true };
}

// Facts only; no earlier treks needed for the last third of one descent against the first.
export function descentTopic(input: RunInsightInput): TopicResult {
  const mine = descentsOf(input.log.detail);
  if (isUnavailable(mine) || mine.length === 0) return {};
  const biggest = [...mine].sort((a, b) => b.metres - a.metres)[0];
  const pct = biggest.speedChangePct;
  if (pct === undefined || pct > -15 || (biggest.heartRateChange !== undefined && biggest.heartRateChange > 0)) return {};
  const t = input.log.detail!.stretches.find((s) => s.kind === 'descent' && s.metres === biggest.metres)?.thirds;
  const line: InsightLine = {
    topic: 'descent',
    tone: 'fact',
    word: 'Bergaf',
    title: TITLE.descent,
    text: `Bergaf ging je laatste derde ${Math.abs(rounded(pct))} procent trager${biggest.heartRateChange !== undefined ? ' zonder dat je hartslag steeg' : ''}. Dat past bij moe worden in de benen.`,
    change: pct,
    unit: 'pct',
    strength: pct / NOISE.descentPct,
    figures: {
      todayLabel: 'Laatste derde',
      middleLabel: 'Eerste derde',
      today: `${t ? rounded(t[2].metresPerHour) : '?'} m per uur`,
      middle: `${t ? rounded(t[0].metresPerHour) : '?'} m per uur`,
      difference: `${Math.abs(rounded(pct))}% trager`,
    },
    series: t ? t.map((x, i) => ({ label: ['eerste derde', 'midden', 'laatste derde'][i], value: x.metresPerHour, current: i === 2 })) : [],
    seriesFormat: 'metresPerHour',
    strengthText: `Voor beheerst dalen is geen gevalideerde maat gevonden, dus dit is een feit en geen oordeel. Het gaat om een daling van ${biggest.metres} meter in ${rounded(biggest.sec / 60)} minuten.`,
    meaning: 'Bij vermoeide dijspieren zakt de snelheid bergaf zonder dat je hart harder werkt. Hartslagmaten missen dit. Het is een signaal om de volgende dag rustig te nemen, geen cijfer voor je techniek.',
    basis: { logIds: [], criteria: ['binnen één daling, het laatste derde tegen het eerste'], notes: [] },
  };
  return { line };
}

export function formTopic(input: RunInsightInput): TopicResult {
  const { log } = input;
  const f = formOf(log.detail);
  if (isUnavailable(f)) return { reason: f.unavailable === 'tooShort' ? undefined : { code: 'unavailableMetric', metric: f.unavailable } };
  // Own assumptions: contact time 5% longer, step 4% shorter or cadence 3 per minute lower, first against
  // last third at about the same pace. Two signals give a line, one only at twice the threshold.
  const signals: { ratio: number; kind: 'stance' | 'step' | 'cadence' }[] = [];
  if (f.stanceChangePct !== undefined && f.stanceChangePct >= 5) signals.push({ ratio: f.stanceChangePct / 5, kind: 'stance' });
  if (f.stepChangePct !== undefined && f.stepChangePct <= -4) signals.push({ ratio: -f.stepChangePct / 4, kind: 'step' });
  if (f.cadenceChange !== undefined && f.cadenceChange <= -3) signals.push({ ratio: -f.cadenceChange / 3, kind: 'cadence' });
  const strongest = Math.max(0, ...signals.map((s) => s.ratio));
  // Read within the run, so no "equal to the last ones".
  if (!(signals.length >= 2 || strongest >= 2)) return {};
  const ms = f.first.stanceTimeMs !== undefined && f.last.stanceTimeMs !== undefined ? rounded(f.last.stanceTimeMs - f.first.stanceTimeMs) : undefined;
  const cm = f.first.stepLengthM !== undefined && f.last.stepLengthM !== undefined ? rounded((f.first.stepLengthM - f.last.stepLengthM) * 100) : undefined;
  const parts: string[] = [];
  if (signals.some((s) => s.kind === 'stance') && ms !== undefined) parts.push(`stond je ${ms} ms langer op de grond`);
  if (signals.some((s) => s.kind === 'step') && cm !== undefined) parts.push(`werd je pas ${cm} cm korter`);
  if (signals.some((s) => s.kind === 'cadence') && f.cadenceChange !== undefined) parts.push(`liep je ${Math.abs(rounded(f.cadenceChange))} stappen per minuut trager`);
  const sentence = `Aan het eind ${parts.join(' en ')} bij gelijk tempo.`;
  const line: InsightLine = {
    topic: 'form',
    tone: 'watch',
    word: 'Let op',
    title: TITLE.form,
    text: `${sentence} Neem het laatste derde wat rustiger.`,
    change: -(f.stanceChangePct ?? 0),
    unit: 'ms',
    strength: -strongest,
    figures: {
      todayLabel: 'Laatste derde',
      middleLabel: 'Eerste derde',
      today: f.last.stanceTimeMs !== undefined ? `${rounded(f.last.stanceTimeMs)} ms grondcontact` : f.last.stepLengthM !== undefined ? `${num(f.last.stepLengthM, 2)} m pas` : `${rounded(f.last.cadence ?? 0)} stappen per minuut`,
      middle: f.first.stanceTimeMs !== undefined ? `${rounded(f.first.stanceTimeMs)} ms grondcontact` : f.first.stepLengthM !== undefined ? `${num(f.first.stepLengthM, 2)} m pas` : `${rounded(f.first.cadence ?? 0)} stappen per minuut`,
      difference: f.stanceChangePct !== undefined ? `${num(Math.abs(f.stanceChangePct), 1)}% ${f.stanceChangePct >= 0 ? 'langer' : 'korter'}` : f.stepChangePct !== undefined ? `${num(Math.abs(f.stepChangePct), 1)}% ${f.stepChangePct >= 0 ? 'langer' : 'korter'}` : '',
    },
    series: [],
    seriesFormat: 'percent',
    strengthText: `Binnen één loop vallen schommelingen van dag tot dag en verschillen tussen mensen weg. De grenzen zijn eigen aannames (5 procent langer contact, 4 procent kortere pas, 3 stappen per minuut), te ijken op jouw gegevens. ${signals.length >= 2 ? 'Twee van de drie tekens klopten.' : 'Eén teken, maar ruim twee keer de grens.'}`,
    meaning: 'Bij moeheid wordt de grondcontacttijd langer en de pas korter. Het is geen diagnose. Een kort rustiger stuk of een rustiger tempo in het laatste derde geeft je benen lucht.',
    basis: { logIds: [], criteria: ['binnen één loop, het laatste derde tegen het eerste', 'tempo binnen 6 procent'], notes: [] },
  };
  return { line };
}
