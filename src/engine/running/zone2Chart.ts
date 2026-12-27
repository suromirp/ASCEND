// The chart and the explanation behind the i of Tempo bij zone 2. Reads only the outcome of aerobicTrend, so
// chart, card and text agree. Each mark is one run and shows where it was; line and fan only with a statement, and
// only through road runs (2026-11-09-pace-chart.md, 2026-12-27-pace-apart-from-trail.md). Pure.

import { addDays, daysBetween } from '../../utils/dates';
import { bandPhrase, firstRulePhrase, formatPace, type AerobicTrend, type Zone2Measurement } from './aerobicTrend';
import type { GroundKind } from '../../models/runGround';
import { ZONE2_RULES as R } from './zone2Rules';
import { zone2RunsText } from '../../text/zone2Runs';

export interface Zone2ChartDot {
  logId: string;
  date: string;
  // 0 is the start of the window, 1 is today.
  x: number;
  paceSec: number;
  ground: GroundKind;
  // Only a road run that was not too warm.
  counts: boolean;
  warm: boolean;
  climbM?: number;
  pieces: number;
  from: Zone2Measurement['from'];
}

type Zone2ChartState = 'leeg' | 'eerste-schatting' | 'uitspraak' | 'te-veel-verschil';

export interface Zone2Chart {
  state: Zone2ChartState;
  fromDate: string;
  toDate: string;
  dots: Zone2ChartDot[];
  /** The line of the statement, first run to today. */
  line?: { x1: number; x2: number; sec1: number; sec2: number };
  /** Without a clear change the line is drawn dashed and dimmed. */
  lineUnclear?: boolean;
  /** The fan: how steep the line can run within the 80% band, around the weighted centre of the runs. */
  fan?: { x1: number; x2: number; fast1: number; fast2: number; slow1: number; slow2: number };
  /** Axis: above the fastest pace, below the slowest; faster is up. */
  fastSec: number;
  slowSec: number;
  ticks: number[];
  /** What the statement rests on: counted runs, their pieces, runs counted whole, and warm dimmed runs. */
  runs: number;
  pieces: number;
  wholeRuns: number;
  /** Easy runs without a stable piece, by their easy kilometres. */
  restRuns: number;
  warmRuns: number;
}

const TICK_STEPS = [5, 10, 15, 30, 60, 120];

// Two to four ticks on a step of 5, 10, 15, 30 or 60 s.
function axis(lo: number, hi: number): { fastSec: number; slowSec: number; ticks: number[] } {
  const span = Math.max(hi - lo, 10);
  const step = TICK_STEPS.find((s) => span / s <= 3) ?? TICK_STEPS[TICK_STEPS.length - 1];
  const fastSec = Math.floor((lo - step / 2) / step) * step;
  const slowSec = Math.ceil((hi + step / 2) / step) * step;
  const ticks: number[] = [];
  for (let t = fastSec + step; t < slowSec; t += step) ticks.push(t);
  return { fastSec, slowSec, ticks };
}

export function zone2Chart(trend: Pick<AerobicTrend, 'measurements' | 'statement'>, today: string): Zone2Chart {
  const days = 7 * R.lineWeeks;
  const fromDate = addDays(today, -days);
  // The window of zone2Statement: after the start, up to today.
  const inWindow = trend.measurements.filter((m) => m.date > fromDate && m.date <= today);
  const xOf = (date: string) => daysBetween(fromDate, date) / days;
  const dots: Zone2ChartDot[] = inWindow.map((m) => ({ logId: m.logId, date: m.date, x: xOf(m.date), paceSec: m.paceSec, ground: m.ground, counts: m.counts, warm: !!m.warm, ...(m.climbM !== undefined ? { climbM: m.climbM } : {}), pieces: m.pieces, from: m.from }));
  const counted = inWindow.filter((m) => m.counts);
  const s = trend.statement;
  const state: Zone2ChartState = !s || counted.length === 0 ? 'leeg' : s.kind === 'eerste-schatting' ? 'eerste-schatting' : s.verdict === 'te-veel-verschil' ? 'te-veel-verschil' : 'uitspraak';

  let line: Zone2Chart['line'];
  let fan: Zone2Chart['fan'];
  let lineUnclear = false;
  if (state === 'uitspraak' && s?.kind === 'uitspraak') {
    const x1 = xOf(s.line.fromDate);
    const x2 = xOf(s.line.toDate);
    line = { x1, x2, sec1: s.line.fromSec, sec2: s.line.toSec };
    lineUnclear = s.verdict === 'geen-duidelijke-verandering';
    // The weighted mean of the days, as in zone2Statement: the line turns around it.
    const totalW = counted.reduce((n, m) => n + m.weight, 0);
    const cx = counted.reduce((n, m) => n + xOf(m.date) * m.weight, 0) / totalW;
    const at = (x: number) => (x2 === x1 ? line!.sec1 : line!.sec1 + ((line!.sec2 - line!.sec1) * (x - x1)) / (x2 - x1));
    const cy = at(cx);
    // The band is over 4 weeks; scaled to this part of the window.
    const per = days / R.firstSpanDays;
    const edge = (changeSec: number, x: number) => cy + changeSec * per * (x - cx);
    fan = { x1, x2, fast1: edge(s.highSec, x1), fast2: edge(s.lowSec, x2), slow1: edge(s.lowSec, x1), slow2: edge(s.highSec, x2) };
  }

  const values = [...dots.map((d) => d.paceSec), ...(line ? [line.sec1, line.sec2] : []), ...(fan ? [fan.fast1, fan.fast2, fan.slow1, fan.slow2] : [])];
  const { fastSec, slowSec, ticks } = values.length > 0 ? axis(Math.min(...values), Math.max(...values)) : { fastSec: 0, slowSec: 0, ticks: [] };

  return {
    state,
    fromDate,
    toDate: today,
    dots,
    ...(line ? { line } : {}),
    ...(lineUnclear ? { lineUnclear } : {}),
    ...(fan ? { fan } : {}),
    fastSec,
    slowSec,
    ticks,
    runs: counted.length,
    pieces: counted.reduce((n, m) => n + m.pieces, 0),
    wholeRuns: counted.filter((m) => m.from === 'whole').length,
    restRuns: counted.filter((m) => m.from === 'rest').length,
    warmRuns: inWindow.filter((m) => m.warm && m.ground === 'road').length,
  };
}

const plural = (n: number, one: string, more: string) => `${n === 1 ? 'één' : n} ${n === 1 ? one : more}`;

export interface Zone2ExplainOptions {
  // Setting "Tempo uit stabiele stukken".
  pieces: boolean;
  // Heart rate filled in: the reference heart rate is the middle of your zone 2.
  zones: boolean;
  referenceHr: number;
}

/** The explanation in paragraphs; every sentence follows the code. With too little data only that. */
export function zone2Explanation(chart: Zone2Chart, statement: AerobicTrend['statement'], o: Zone2ExplainOptions): string[] {
  const out: string[] = [];
  const hrWords = o.referenceHr > 0 ? `${o.referenceHr} slagen per minuut` : 'één vaste hartslag';

  // What the number is.
  if (o.pieces) {
    out.push(
      `Het getal is je tempo per km bij ${hrWords}${o.zones && o.referenceHr > 0 ? ', het midden van je zone 2' : ''}. Het getal komt uit stabiele stukken van je lopen buiten: minstens ${R.minPieceSec / 60} minuten met een vaste hartslag en een vast tempo, op vrijwel vlak terrein, en nooit uit de eerste ${R.startAfterSec / 60} minuten van een loop. Een stuk een paar slagen hoger of lager telt mee, omgerekend naar die ene hartslag.`,
    );
  } else {
    out.push(`Het getal is je tempo per km bij ${hrWords}. Tempo uit stabiele stukken staat uit, dus elke vlakke rustige of lange duurloop telt met de gemiddelde hartslag van de hele loop.`);
  }
  if (!o.zones) out.push('Je hartslag is nog niet ingevuld. Vul hem in bij Instellingen, Lijf en horloge, dan telt je eigen zone 2.');

  out.push(zone2RunsText.groundWhy);

  // What faster or slower means.
  out.push('Sneller bij dezelfde hartslag past bij fitter worden. In de grafiek staat sneller boven. Trager kan ook komen door vermoeidheid, warmte of weinig slaap. Van dag tot dag schommelt dit tempo al snel een paar procent, daarom telt de lijn over weken en niet één loop.');

  // What the statement rests on, and when it stays silent.
  const runs = plural(chart.runs, 'loop op de weg', 'lopen op de weg');
  const carried = o.pieces && chart.pieces > 0 ? `${runs} met samen ${plural(chart.pieces, 'stuk', 'stukken')}` : runs;
  const whole = o.pieces && chart.wholeRuns > 0 ? ` ${chart.wholeRuns === 1 ? 'Eén loop telt' : `${chart.wholeRuns} lopen tellen`} met de hele loop, omdat er geen reeks van de loop is of hij op de loopband was.` : '';
  const rest = chart.restRuns > 0 ? ` ${zone2RunsText.restRuns(chart.restRuns)}` : '';
  const oneMeasurement = o.pieces && chart.pieces > chart.runs ? ' Stukken uit dezelfde loop tellen samen als één meting, want ze delen dezelfde dag, slaap en weer.' : '';
  const need = `Voor een uitspraak over sneller of trager zijn minstens ${R.firstRuns} lopen op de weg nodig, ${firstRulePhrase()}.`;
  if (chart.state === 'leeg') {
    out.push(`Er is nog geen loop op de weg die meetelt in de laatste ${R.lineWeeks} weken. Daarom staat er nog niets over je tempo. ${need}`);
  } else if (chart.state === 'eerste-schatting') {
    out.push(`Dit rust op ${carried} uit de laatste ${R.lineWeeks} weken.${oneMeasurement}${whole}${rest} Dat is te weinig voor een verandering. ${need} Tot dan is het getal een eerste schatting, zonder iets over sneller of trager.`);
  } else if (statement?.kind === 'uitspraak') {
    const base = `De lijn loopt door ${carried} uit de laatste ${R.lineWeeks} weken.${oneMeasurement}${whole}${rest}`;
    if (chart.state === 'te-veel-verschil') {
      out.push(`${base} Je lopen verschillen nog te veel: de band rond de verandering is breder dan ${R.tooWideSec} seconden. Dan staat er niets over sneller of trager, en geen lijn in de grafiek.`);
    } else {
      const phrase = bandPhrase(statement);
      const band = phrase === 'gelijk' ? `Afgerond op ${R.roundSec} seconden is de verandering per ${R.firstSpanDays / 7} weken nul.` : `De verandering per ${R.firstSpanDays / 7} weken ligt waarschijnlijk tussen twee grenzen: ${phrase} per km, afgerond op ${R.roundSec} seconden.`;
      const unclear = statement.verdict === 'geen-duidelijke-verandering' && phrase !== 'gelijk' ? ' Die band ligt aan beide kanten van nul, dus het heet nog geen duidelijke verandering.' : '';
      out.push(`${base} ${band} Waarschijnlijk betekent hier: in ongeveer 8 van de 10 gevallen valt de echte verandering binnen die band. De lichte waaier in de grafiek laat zien hoe schuin de lijn daarmee kan lopen.${unclear}`);
    }
  }
  if (chart.warmRuns > 0) out.push(`${chart.warmRuns === 1 ? 'Eén warme loop staat' : `${chart.warmRuns} warme lopen staan`} gedimd in de grafiek: boven ${R.heatOutC} graden gevoelstemperatuur telt een loop niet mee.`);
  out.push('Je plan verandert hier nooit door.');
  return out;
}

/** A mark in words: under a tap, and for who does not see the chart. */
export function dotLabel(d: Zone2ChartDot): string {
  const what = d.climbM ? zone2RunsText.climb(d.climbM) : d.ground !== 'road' ? zone2RunsText.legend[d.ground] : d.warm ? zone2RunsText.legend.warm : zone2RunsText.legend.road;
  return `${formatPace(d.paceSec)}, ${what}`;
}

// Shares of the chart that the words at a mark take, at 360 px, with some air.
const LABEL_WIDTH = 0.42;
const LABEL_HALF_HEIGHT = 0.11;

/** The one hill run that gets its climb in words: the slowest, on the side where nothing else is. Undefined without
 * room, because a tap says it too. */
export function climbLabelAt(chart: Pick<Zone2Chart, 'dots' | 'line' | 'fastSec' | 'slowSec'>): { logId: string; side: 'left' | 'right' } | undefined {
  const hill = chart.dots.filter((d) => d.climbM).sort((a, b) => b.paceSec - a.paceSec)[0];
  if (!hill) return undefined;
  const range = chart.slowSec - chart.fastSec || 1;
  const near = (sec: number) => Math.abs(sec - hill.paceSec) / range < LABEL_HALF_HEIGHT;
  const { line } = chart;
  const lineAt = (x: number) => (line && x >= line.x1 && x <= line.x2 && line.x2 > line.x1 ? line.sec1 + ((line.sec2 - line.sec1) * (x - line.x1)) / (line.x2 - line.x1) : undefined);
  const free = (from: number, to: number) =>
    from >= 0 && to <= 1 && !chart.dots.some((d) => d !== hill && d.x >= from - 0.02 && d.x <= to + 0.02 && near(d.paceSec)) && ![from, (from + to) / 2, to].some((x) => { const at = lineAt(x); return at !== undefined && near(at); });
  if (free(hill.x - LABEL_WIDTH, hill.x)) return { logId: hill.logId, side: 'left' };
  return free(hill.x, hill.x + LABEL_WIDTH) ? { logId: hill.logId, side: 'right' } : undefined;
}

/** The sentence under the chart: what your road runs say, or how many are still to come. */
export function zone2CardSentence(chart: Pick<Zone2Chart, 'dots'>, statement: AerobicTrend['statement']): string | undefined {
  const t = zone2RunsText.card;
  const unknown = chart.dots.filter((d) => d.ground === 'unknown').length;
  if (chart.dots.length === 0) return undefined;
  if (!statement) return unknown > 0 ? t.unknown(unknown) : chart.dots.some((d) => d.ground === 'road') ? undefined : t.noRoad(R.firstRuns);
  if (statement.kind === 'eerste-schatting') {
    const more = R.firstRuns - statement.runs;
    return more > 0 ? t.need(statement.runs, more) : t.wait(statement.runs);
  }
  if (statement.verdict === 'te-veel-verschil') return t.apart;
  const { roundedLow: lo, roundedHigh: hi } = statement;
  if (lo === 0 && hi === 0) return t.same;
  if (statement.verdict === 'geen-duidelijke-verandering') return t.unclear;
  return hi <= 0 ? t.faster(zone2RunsText.seconds(-hi, -lo)) : t.slower(zone2RunsText.seconds(lo, hi));
}

/** Behind the i: what the number in the heading is. */
export function zone2CardCaption(statement: AerobicTrend['statement']): string | undefined {
  return statement && zone2RunsText.headIs(statement.runs, statement.kind === 'uitspraak');
}

/** Left edge of the tooltip in px: centred on its dot but inside the chart; wider than the chart starts left. */
export function tooltipLeftPx(dotPx: number, tipW: number, boxW: number): number {
  return Math.max(0, Math.min(dotPx - tipW / 2, boxW - tipW));
}

/** A dot high in the chart gets the tooltip below, so it does not cover the heading. */
export const tooltipBelow = (yFraction: number): boolean => yFraction < 0.45;
