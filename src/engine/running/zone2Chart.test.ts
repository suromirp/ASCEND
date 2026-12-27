import { describe, it, expect } from 'vitest';
import { aerobicTrend, bandPhrase } from './aerobicTrend';
import { climbLabelAt, dotLabel, tooltipBelow, tooltipLeftPx, zone2CardCaption, zone2CardSentence, zone2Chart, zone2Explanation, type Zone2ChartDot } from './zone2Chart';
import type { Zone2Piece } from '../../models/zone2Pieces';
import type { SessionLog } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';

// Made up runs: zone 2 is 136 to 150 (lthr 168), the reference heart rate 143.
const { templates, program } = buildDefaultProgramData();
const hr = { lthr: 168 };
const TODAY = '2026-10-19';
const DATES = ['2026-08-26', '2026-09-01', '2026-09-07', '2026-09-13', '2026-09-19', '2026-09-25', '2026-10-01', '2026-10-07', '2026-10-13', '2026-10-19'];

const piece = (over: Partial<Zone2Piece> = {}): Zone2Piece => ({ from: 'stream', startSec: 700, endSec: 1900, sec: 1200, distanceM: 3600, hr: 143, paceSecKm: 333, flat: true, gradePct: 0, ...over });
const pieceRun = (id: string, date: string, pieces: Zone2Piece[], feelsC?: number): SessionLog => {
  const l: SessionLog = {
    // Pieces only come with an activity of a source.
    id, externalId: `intervals.icu:${id}`, templateId: 'tpl_easy_run', type: templates.find((t) => t.id === 'tpl_easy_run')!.type, completedDate: date, completedAt: `${date}T17:00:00Z`, variant: 'full', durationMinutes: 48, source: 'manual', sport: 'running', groundAnswer: 'road',
    cardioData: { durationMinutes: 48, distanceKm: 8, avgHeartRate: 141, elevationGainM: 0, source: 'manual' },
  };
  l.zone2Pieces = { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', pieces };
  if (feelsC !== undefined) l.detail = { version: 1, source: 'import', sliceCount: 0, slices: [], stretches: [], movingSec: 2880, quality: { heartRateCoveragePct: 100 }, conditions: { source: 'lookup', feelsC } };
  return l;
};
const build = (logs: SessionLog[], today = TODAY) => {
  const trend = aerobicTrend(logs, templates, program, hr, today);
  const chart = zone2Chart(trend, today);
  const text = zone2Explanation(chart, trend.statement, { pieces: true, zones: true, referenceHr: trend.referenceHr });
  return { trend, chart, text: text.join(' ') };
};
// One run per date, from `from` to `to` seconds per km.
const series = (from: number, to: number, wobble = 0, dates = DATES) => dates.map((d, i) => pieceRun(`s${i}`, d, [piece({ paceSecKm: from + ((to - from) * i) / (dates.length - 1) + (i % 2 ? wobble : -wobble) })]));

describe('zone2Chart: what the chart carries', () => {
  it('0 pieces: no dot, no line, and the text says there is too little', () => {
    const { chart, text } = build([pieceRun('a', '2026-10-15', [])]);
    expect(chart.state).toBe('leeg');
    expect(chart.dots).toEqual([]);
    expect(chart.line).toBeUndefined();
    expect(chart.ticks).toEqual([]);
    expect(text).toMatch(/nog geen loop op de weg die meetelt/);
    expect(text).toMatch(/staat er nog niets over je tempo/);
    expect(text).not.toMatch(/sneller per km|langzamer per km/);
  });

  it('1 piece: one dot, a first estimate, no line', () => {
    const { chart, text } = build([pieceRun('a', '2026-10-15', [piece()])]);
    expect(chart.state).toBe('eerste-schatting');
    expect(chart.dots).toHaveLength(1);
    expect(chart.dots[0]).toMatchObject({ logId: 'a', counts: true, pieces: 1 });
    expect(chart.line).toBeUndefined();
    expect(chart.fan).toBeUndefined();
    expect(chart).toMatchObject({ runs: 1, pieces: 1 });
    expect(text).toMatch(/Dit rust op één loop op de weg met samen één stuk/);
    expect(text).toMatch(/minstens 6 lopen op de weg nodig, verspreid over minstens 4 weken, in minstens 3 daarvan/);
    expect(text).toMatch(/eerste schatting/);
    // One piece is no reason to speak of one measurement per run.
    expect(text).not.toMatch(/Stukken uit dezelfde loop/);
  });

  it('3 pieces in one run: still one measurement and a first estimate', () => {
    const { chart, text } = build([pieceRun('a', '2026-10-15', [piece(), piece({ startSec: 2000, endSec: 2400, sec: 400 }), piece({ startSec: 2500, endSec: 2900, sec: 400 })])]);
    expect(chart.dots).toHaveLength(1);
    expect(chart).toMatchObject({ state: 'eerste-schatting', runs: 1, pieces: 3 });
    expect(text).toMatch(/één loop op de weg met samen 3 stukken/);
    expect(text).toMatch(/Stukken uit dezelfde loop tellen samen als één meting/);
  });

  it('3 pieces in three runs: three dots, no statement yet', () => {
    const { chart, text } = build(series(340, 330, 0, DATES.slice(-3)));
    expect(chart.dots).toHaveLength(3);
    expect(chart).toMatchObject({ state: 'eerste-schatting', runs: 3, pieces: 3 });
    expect(chart.line).toBeUndefined();
    expect(text).toMatch(/3 lopen op de weg met samen 3 stukken/);
  });

  it('8 pieces in one long run are no statement: it counts per run', () => {
    const many = Array.from({ length: 8 }, (_, i) => piece({ startSec: 700 + i * 400, endSec: 1000 + i * 400, sec: 300 }));
    const { chart } = build([pieceRun('lang', '2026-10-15', many)]);
    expect(chart).toMatchObject({ state: 'eerste-schatting', runs: 1, pieces: 8 });
  });

  it('8 or more runs over four weeks: a line with a fan, from the same statement as the card', () => {
    const { trend, chart, text } = build(series(345, 325, 1));
    expect(trend.statement?.kind).toBe('uitspraak');
    expect(chart.state).toBe('uitspraak');
    // The statement window is 8 weeks: the oldest run falls just outside.
    expect(chart.runs).toBe(trend.statement!.runs);
    expect(chart.dots).toHaveLength(trend.statement!.runs);
    expect(chart.pieces).toBe(chart.runs);
    const s = trend.statement!;
    if (s.kind !== 'uitspraak') throw new Error('uitspraak verwacht');
    expect(chart.line).toMatchObject({ sec1: s.line.fromSec, sec2: s.line.toSec, x2: 1 });
    // Faster: the line drops in seconds; the fan lies around it, widest at the edges.
    expect(chart.line!.sec2).toBeLessThan(chart.line!.sec1);
    // A clear statement: a solid line, not dashed.
    expect(chart.lineUnclear).toBeUndefined();
    const f = chart.fan!;
    expect(f.fast1).toBeLessThan(f.slow1);
    expect(f.fast2).toBeLessThan(f.slow2);
    expect(f.fast2).toBeLessThanOrEqual(chart.line!.sec2);
    expect(f.slow2).toBeGreaterThanOrEqual(chart.line!.sec2);
    // The axis holds everything, faster on top (fewer seconds).
    expect(chart.fastSec).toBeLessThan(Math.min(...chart.dots.map((d) => d.paceSec), f.fast1, f.fast2));
    expect(chart.slowSec).toBeGreaterThan(Math.max(...chart.dots.map((d) => d.paceSec), f.slow1, f.slow2));
    expect(chart.ticks.length).toBeGreaterThanOrEqual(1);
    expect(chart.ticks.length).toBeLessThanOrEqual(4);
    // The text names the same band as the card and how many runs carry it.
    expect(text).toContain(bandPhrase(s));
    expect(text).toContain(`De lijn loopt door ${chart.runs} lopen op de weg met samen ${chart.pieces} stukken uit de laatste 8 weken`);
  });

  it('too much difference: no line and the text stays silent about faster or slower', () => {
    const { trend, chart, text } = build(series(335, 335, 40));
    expect(trend.statement).toMatchObject({ kind: 'uitspraak', verdict: 'te-veel-verschil' });
    expect(chart.state).toBe('te-veel-verschil');
    expect(chart.line).toBeUndefined();
    expect(chart.fan).toBeUndefined();
    expect(chart.dots.length).toBeGreaterThan(0);
    expect(text).toMatch(/niets over sneller of trager/);
    expect(text).not.toMatch(/waarschijnlijk tussen twee grenzen/);
  });

  it('a warm run is dimmed, does not count and is named', () => {
    const { chart, text } = build([pieceRun('a', '2026-10-13', [piece()]), pieceRun('w', '2026-10-15', [piece()], 28)]);
    expect(chart.dots.map((d) => d.counts)).toEqual([true, false]);
    expect(chart).toMatchObject({ runs: 1, warmRuns: 1 });
    expect(text).toMatch(/Eén warme loop staat gedimd/);
    expect(dotLabel(chart.dots[1])).toMatch(/te warm/);
  });

  it('without heart rate the text names no zone 2 as middle, and asks to fill it in', () => {
    const trend = aerobicTrend([pieceRun('a', '2026-10-15', [piece()])], templates, program, undefined, TODAY);
    const text = zone2Explanation(zone2Chart(trend, TODAY), trend.statement, { pieces: true, zones: false, referenceHr: trend.referenceHr }).join(' ');
    expect(text).not.toMatch(/het midden van je zone 2/);
    expect(text).toMatch(/Vul hem in bij Instellingen, Lijf en horloge/);
  });

  it('with the setting off the text names the whole run and no pieces', () => {
    const { chart, trend } = build([pieceRun('a', '2026-10-15', [piece()])]);
    const text = zone2Explanation(chart, trend.statement, { pieces: false, zones: true, referenceHr: 143 }).join(' ');
    expect(text).toMatch(/Tempo uit stabiele stukken staat uit/);
    expect(text).not.toMatch(/samen één stuk/);
  });

  it('no dashes in the text', () => {
    const { text } = build(series(345, 325, 1));
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('the card: one sentence from road runs', () => {
  const card = (logs: SessionLog[]) => {
    const { trend, chart } = build(logs);
    return zone2CardSentence(chart, trend.statement);
  };
  const road = (n: number) => series(340, 340, 0, DATES.slice(-n));
  const unknownRun = (id: string, date: string) => { const l = pieceRun(id, date, [piece()]); delete l.groundAnswer; return l; };
  const hill = (id: string, date: string) => { const l = pieceRun(id, date, [piece({ paceSecKm: 400 })]); l.cardioData!.elevationGainM = 125; return l; };

  it('says how many road runs there are and how many are still to come', () => {
    expect(card([])).toBeUndefined();
    expect(card(road(3))).toBe('Je liep 3 keer op de weg. Na nog 3 keer zie je of je sneller wordt.');
    // Hill runs beside them change nothing.
    expect(card([...road(3), hill('h', '2026-10-16')])).toBe('Je liep 3 keer op de weg. Na nog 3 keer zie je of je sneller wordt.');
    // Enough runs, but within a few weeks.
    const close = Array.from({ length: 7 }, (_, i) => pieceRun(`c${i}`, `2026-10-${String(5 + 2 * i).padStart(2, '0')}`, [piece()]));
    expect(card(close)).toBe('Je liep 7 keer op de weg. Over een paar weken zie je of je sneller wordt.');
  });

  it('without a road run it says so, or that the ground is not known', () => {
    expect(card([hill('h', '2026-10-16')])).toBe('Er telt nog geen loop op de weg mee. Na 6 keer op de weg zie je of je sneller wordt.');
    expect(card([hill('h', '2026-10-16'), unknownRun('u', '2026-10-17')])).toBe('Van één loop is niet bekend waar je liep.');
  });

  it('with a statement: the band in words, or that it is not clear yet', () => {
    const { trend, chart } = build(series(360, 330));
    const s = trend.statement!;
    if (s.kind !== 'uitspraak') throw new Error('uitspraak verwacht');
    expect(zone2CardSentence(chart, s)).toBe(`Op de weg loop je ${-s.roundedHigh} tot ${-s.roundedLow} seconden per km sneller dan een maand geleden.`);
    expect(card(series(330, 360))).toMatch(/^Op de weg loop je \d+ tot \d+ seconden per km langzamer dan een maand geleden\.$/);
    expect(card(series(335, 335, 1))).toMatch(/^Op de weg loop je (nog niet duidelijk|even snel)/);
    expect(card(series(335, 335, 40))).toBe('Je lopen op de weg verschillen nog te veel om iets te zeggen.');
  });

  it('behind the i: what the number is', () => {
    expect(zone2CardCaption(undefined)).toBeUndefined();
    expect(zone2CardCaption(build(road(1)).trend.statement)).toBe('Het getal boven is je ene loop op de weg. Elk teken is één loop.');
    expect(zone2CardCaption(build(road(3)).trend.statement)).toBe('Het getal boven is het gemiddelde van je 3 lopen op de weg. Elk teken is één loop.');
  });

  it('two runs in one week are two marks, on their own day', () => {
    const { chart } = build([pieceRun('a', '2026-10-12', [piece()]), hill('b', '2026-10-13')]);
    expect(chart.dots.map((d) => [d.logId, d.ground])).toEqual([['a', 'road'], ['b', 'hills']]);
    expect(chart.dots[0].x).toBeLessThan(chart.dots[1].x);
    expect(dotLabel(chart.dots[1])).toMatch(/125 m omhoog$/);
  });
});

describe('where the words at a mark go', () => {
  const dot = (logId: string, x: number, paceSec: number, climbM?: number): Zone2ChartDot => ({ logId, date: '', x, paceSec, ground: climbM ? 'hills' : 'road', counts: !climbM, warm: false, pieces: 1, from: 'stream', ...(climbM ? { climbM } : {}) });
  const chart = (dots: Zone2ChartDot[], line?: { x1: number; x2: number; sec1: number; sec2: number }) => ({ dots, line, fastSec: 420, slowSec: 520 });

  it('the climb stands at the slowest hill run, on a side without another mark or the line', () => {
    expect(climbLabelAt(chart([dot('a', 0.1, 440), dot('h', 0.7, 500, 125), dot('g', 0.3, 450, 80)]))).toEqual({ logId: 'h', side: 'left' });
    expect(climbLabelAt(chart([dot('a', 0.35, 500), dot('h', 0.5, 500, 125)]))).toEqual({ logId: 'h', side: 'right' });
    expect(climbLabelAt(chart([dot('a', 0.35, 500), dot('b', 0.7, 498), dot('h', 0.5, 500, 125)]))).toBeUndefined();
    expect(climbLabelAt(chart([dot('h', 0.5, 480, 125)], { x1: 0, x2: 1, sec1: 480, sec2: 480 }))).toBeUndefined();
    expect(climbLabelAt(chart([dot('a', 0.5, 480)]))).toBeUndefined();
  });

  it('the tooltip stays inside the chart, and below a mark near the top', () => {
    // A chart of about 240 px and a tooltip of 190 px: every mark from left to right.
    for (let px = 0; px <= 240; px += 5) {
      const left = tooltipLeftPx(px, 190, 240);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + 190).toBeLessThanOrEqual(240);
    }
    expect(tooltipLeftPx(120, 190, 240)).toBe(25);
    expect(tooltipLeftPx(100, 300, 240)).toBe(0);
    expect(tooltipBelow(0.1)).toBe(true);
    expect(tooltipBelow(0.8)).toBe(false);
  });
});
