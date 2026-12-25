// The chart and the explanation behind the i of Tempo bij zone 2. Reads only the outcome of aerobicTrend, so
// chart, card and text agree. Each dot is one run; line and fan only with a statement
// (2026-11-09-pace-chart.md). Pure.

import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { bandPhrase, firstRulePhrase, formatPace, trendHeadline, WEEKS, type AerobicTrend, type Zone2Measurement } from './aerobicTrend';
import { ZONE2_RULES as R } from './zone2Rules';
import { zone2RunsText } from '../../text/zone2Runs';

export interface Zone2ChartDot {
  logId: string;
  date: string;
  // 0 is the start of the window, 1 is today.
  x: number;
  paceSec: number;
  // A warm run shows dimmed and does not count.
  counts: boolean;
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
  const dots: Zone2ChartDot[] = inWindow.map((m) => ({ logId: m.logId, date: m.date, x: xOf(m.date), paceSec: m.paceSec, counts: m.counts, pieces: m.pieces, from: m.from }));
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
    warmRuns: inWindow.filter((m) => !m.counts).length,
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
      `Het getal is je tempo per km bij ${hrWords}${o.zones && o.referenceHr > 0 ? ', het midden van je zone 2' : ''}. Het getal komt uit stabiele stukken van je buitenlopen: minstens ${R.minPieceSec / 60} minuten met een vaste hartslag en een vast tempo, op vrijwel vlak terrein, en nooit uit de eerste ${R.startAfterSec / 60} minuten van een loop. Een stuk een paar slagen hoger of lager telt mee, omgerekend naar die ene hartslag.`,
    );
  } else {
    out.push(`Het getal is je tempo per km bij ${hrWords}. Tempo uit stabiele stukken staat uit, dus elke vlakke rustige of lange duurloop telt met de gemiddelde hartslag van de hele loop.`);
  }
  if (!o.zones) out.push('Je hartslag is nog niet ingevuld. Vul hem in bij Instellingen, Lijf en horloge, dan telt je eigen zone 2.');

  // What faster or slower means.
  out.push('Sneller bij dezelfde hartslag past bij fitter worden. In de grafiek staat sneller boven. Trager kan ook komen door vermoeidheid, warmte of weinig slaap. Van dag tot dag schommelt dit tempo al snel een paar procent, daarom telt de lijn over weken en niet één loop.');

  // What the statement rests on, and when it stays silent.
  const runs = plural(chart.runs, 'loop', 'lopen');
  const carried = o.pieces && chart.pieces > 0 ? `${runs} met samen ${plural(chart.pieces, 'stuk', 'stukken')}` : runs;
  const whole = o.pieces && chart.wholeRuns > 0 ? ` ${chart.wholeRuns === 1 ? 'Eén loop telt' : `${chart.wholeRuns} lopen tellen`} met de hele loop, omdat er geen reeks van de loop is of hij op de loopband was.` : '';
  const rest = chart.restRuns > 0 ? ` ${zone2RunsText.restRuns(chart.restRuns)}` : '';
  const oneMeasurement = o.pieces && chart.pieces > chart.runs ? ' Stukken uit dezelfde loop tellen samen als één meting, want ze delen dezelfde dag, slaap en weer.' : '';
  const need = `Voor een uitspraak over sneller of trager zijn minstens ${R.firstRuns} lopen nodig, ${firstRulePhrase()}.`;
  if (chart.state === 'leeg') {
    out.push(`Er is nog geen loop die meetelt in de laatste ${R.lineWeeks} weken. Daarom staat er nog niets over je tempo. ${need}`);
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

/** A dot in words, for who does not see the chart. */
export function dotLabel(d: Zone2ChartDot): string {
  const what = d.from === 'whole' ? 'hele loop' : d.from === 'rest' ? zone2RunsText.restDot : plural(d.pieces, 'stuk', 'stukken');
  return `${formatPace(d.paceSec)} per km, ${what}${d.counts ? '' : ', warm, telt niet mee'}`;
}

// The chart on the card (2026-11-12-zone2-card.md): a dot is a week's mean, last 12 weeks. A line only with
// the same statement as behind the i, ending today on the number in the heading. Below the threshold only
// dots.

interface Zone2WeekDot {
  week: string;
  label: string;
  // 0 is the Monday 12 weeks back, 1 the end of this week.
  x: number;
  paceSec: number;
  runs: number;
}

export interface Zone2WeekChart {
  state: Zone2ChartState;
  dots: Zone2WeekDot[];
  line?: { x1: number; x2: number; sec1: number; sec2: number };
  lineUnclear?: boolean;
  /** Where the end label is and what it says. */
  end?: { x: number; paceSec: number };
  /** Axis: faster is up. */
  fastSec: number;
  slowSec: number;
  ticks: number[];
  fromWeek: string;
}

export function zone2WeekChart(trend: Pick<AerobicTrend, 'points' | 'statement'>, today: string): Zone2WeekChart {
  const fromWeek = addDays(mondayOfWeek(today), -7 * (WEEKS - 1));
  const days = 7 * WEEKS;
  // A date in the middle of its day, never past today.
  const xToday = (daysBetween(fromWeek, today) + 0.5) / days;
  const xOf = (date: string) => Math.min((daysBetween(fromWeek, date) + 0.5) / days, xToday);
  const dots: Zone2WeekDot[] = trend.points
    .filter((p) => p.week >= fromWeek && p.week <= today)
    .map((p) => ({ week: p.week, label: p.label, x: Math.min((daysBetween(fromWeek, p.week) + 3.5) / days, xToday), paceSec: p.paceSec, runs: p.runs }));
  const s = trend.statement;
  const state: Zone2ChartState = !s ? 'leeg' : s.kind === 'eerste-schatting' ? 'eerste-schatting' : s.verdict === 'te-veel-verschil' ? 'te-veel-verschil' : 'uitspraak';
  const line = state === 'uitspraak' && s?.kind === 'uitspraak' ? { x1: xOf(s.line.fromDate < fromWeek ? fromWeek : s.line.fromDate), x2: xToday, sec1: s.line.fromSec, sec2: s.line.toSec } : undefined;
  const lineUnclear = s?.kind === 'uitspraak' && s.verdict === 'geen-duidelijke-verandering';
  const lastDot = dots.at(-1);
  const end = line ? { x: line.x2, paceSec: line.sec2 } : lastDot ? { x: lastDot.x, paceSec: lastDot.paceSec } : undefined;
  const values = [...dots.map((d) => d.paceSec), ...(line ? [line.sec1, line.sec2] : [])];
  const { fastSec, slowSec, ticks } = values.length > 0 ? axis(Math.min(...values), Math.max(...values)) : { fastSec: 0, slowSec: 0, ticks: [] };
  return { state, dots, ...(line ? { line } : {}), ...(line && lineUnclear ? { lineUnclear } : {}), ...(end ? { end } : {}), fastSec, slowSec, ticks, fromWeek };
}

/** One sentence under the chart: what the number in the heading is and what the dots are; repeats no number. */
export function zone2CardCaption(trend: Parameters<typeof trendHeadline>[0]): string | undefined {
  const head = trendHeadline(trend);
  if (!head) return undefined;
  const dots = trend.points.length === 1 ? 'De stip is die week.' : 'Elke stip is een week.';
  // Without a line the last dot carries that week's pace; say what it is when it differs from the heading.
  const last = trend.points.at(-1);
  const lastWeek = last && formatPace(last.paceSec) !== formatPace(head.paceSec) ? ' Het getal bij de laatste stip is je laatste week.' : '';
  const s = trend.statement;
  if (s?.kind === 'eerste-schatting') {
    return `${s.runs === 1 ? `Het getal boven is je ene loop van de laatste ${R.lineWeeks} weken.` : `Het getal boven is het gemiddelde van je ${s.runs} lopen van de laatste ${R.lineWeeks} weken.`}${lastWeek} ${dots}`;
  }
  if (s?.kind === 'uitspraak') {
    return s.verdict === 'te-veel-verschil'
      ? `Het getal boven is waar de lijn door je ${s.runs} lopen nu staat. Ze verschillen te veel om de lijn te tekenen.${lastWeek} ${dots}`
      : `Het getal boven is waar de lijn door je ${s.runs} lopen nu staat. ${dots}`;
  }
  return `Het getal boven is je laatste week met een loop. ${dots}`;
}

/** Left edge of the tooltip in px: centred on its dot but inside the chart; wider than the chart starts left. */
export function tooltipLeftPx(dotPx: number, tipW: number, boxW: number): number {
  return Math.max(0, Math.min(dotPx - tipW / 2, boxW - tipW));
}

/** A dot high in the chart gets the tooltip below, so it does not cover the heading. */
export const tooltipBelow = (yFraction: number): boolean => yFraction < 0.45;
