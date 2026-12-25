import { describe, it, expect } from 'vitest';
import { aerobicTrend, formatPace, trendHeadline, trendVerdict } from './aerobicTrend';
import { zone2CardCaption, zone2WeekChart } from './zone2Chart';
import type { Zone2Piece } from '../../models/zone2Pieces';
import type { SessionLog } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';

// The chart on the card Tempo bij zone 2 (2026-11-12-zone2-card). Made up runs: zone 2 is 136 to 150
// (lthr 168), reference 143. Today is a Thursday.
const { templates, program } = buildDefaultProgramData();
const hr = { lthr: 168 };
const TODAY = '2026-11-12';

const piece = (paceSecKm: number): Zone2Piece => ({ from: 'stream', startSec: 700, endSec: 1900, sec: 1200, distanceM: 3600, hr: 143, paceSecKm, flat: true, gradePct: 0 });
const run = (id: string, date: string, paceSecKm: number): SessionLog => ({
  // Pieces only come with an activity of a source.
  id, externalId: `intervals.icu:${id}`, templateId: 'tpl_easy_run', type: templates.find((t) => t.id === 'tpl_easy_run')!.type, completedDate: date, completedAt: `${date}T17:00:00Z`, variant: 'full', durationMinutes: 48, source: 'manual', sport: 'running',
  cardioData: { durationMinutes: 48, distanceKm: 8, avgHeartRate: 141, elevationGainM: 0, source: 'manual' },
  zone2Pieces: { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', pieces: [piece(paceSecKm)] },
});
// `n` runs, every `every` days up to today, from `from` to `to` seconds per km.
const runs = (n: number, every: number, from = 440, to = 440) =>
  Array.from({ length: n }, (_, i) => run(`r${i}`, addDays(TODAY, -every * (n - 1 - i)), n === 1 ? from : from + ((to - from) * i) / (n - 1)));
const build = (logs: SessionLog[]) => {
  const trend = aerobicTrend(logs, templates, program, hr, TODAY);
  return { trend, chart: zone2WeekChart(trend, TODAY), caption: zone2CardCaption(trend), head: trendHeadline(trend) };
};

describe('zone2WeekChart: dots per week, a line only after the threshold', () => {
  it('0 runs: no dot, no line, no end label and no sentence', () => {
    const { chart, caption } = build([]);
    expect(chart).toMatchObject({ state: 'leeg', dots: [] });
    expect(chart.line).toBeUndefined();
    expect(chart.end).toBeUndefined();
    expect(caption).toBeUndefined();
  });

  it('1 run: one dot without a line, the end label at that dot and a sentence about the one run', () => {
    const { chart, caption, head } = build(runs(1, 7));
    expect(chart.state).toBe('eerste-schatting');
    expect(chart.dots).toHaveLength(1);
    expect(chart.line).toBeUndefined();
    expect(chart.end).toEqual({ x: chart.dots[0].x, paceSec: chart.dots[0].paceSec });
    expect(caption).toBe('Het getal boven is je ene loop van de laatste 8 weken. De stip is die week.');
    expect(caption).not.toContain(formatPace(head!.paceSec));
  });

  it('3 runs getting slower: three dots, no line and so no direction; the sentence explains heading and end label', () => {
    // The heading is the mean, the last week is slower.
    const { chart, caption, head } = build(runs(3, 7, 430, 448));
    expect(chart.state).toBe('eerste-schatting');
    expect(chart.dots).toHaveLength(3);
    expect(chart.line).toBeUndefined();
    const last = chart.dots.at(-1)!;
    expect(chart.end).toEqual({ x: last.x, paceSec: last.paceSec });
    expect(formatPace(chart.end!.paceSec)).not.toBe(formatPace(head!.paceSec));
    expect(caption).toBe('Het getal boven is het gemiddelde van je 3 lopen van de laatste 8 weken. Het getal bij de laatste stip is je laatste week. Elke stip is een week.');
    // No number repeated: heading and end label have them.
    expect(caption).not.toMatch(/\d:\d\d/);
  });

  it('faster is on top: the axis runs from the fastest pace (top) to the slowest', () => {
    const { chart } = build(runs(3, 7, 430, 448));
    expect(chart.fastSec).toBeLessThan(Math.min(...chart.dots.map((d) => d.paceSec)));
    expect(chart.slowSec).toBeGreaterThan(Math.max(...chart.dots.map((d) => d.paceSec)));
  });

  it('the text names the real threshold from zone2Rules (6 runs, 4 weeks, 3 different weeks)', () => {
    const { trend } = build(runs(3, 7));
    expect(trendVerdict(trend)).toContain('zie je na 6 lopen, verspreid over minstens 4 weken, in minstens 3 daarvan.');
  });

  it('5 runs over more than four weeks: still under the threshold, only dots', () => {
    const { trend, chart } = build(runs(5, 9));
    expect(trend.statement?.kind).toBe('eerste-schatting');
    expect(chart.line).toBeUndefined();
  });

  it('8 runs over 27 days: just under the threshold of 4 weeks, only dots', () => {
    const logs = runs(8, 4).map((l, i) => (i === 0 ? { ...l, completedDate: addDays(TODAY, -27), completedAt: `${addDays(TODAY, -27)}T17:00:00Z` } : l));
    const { trend, chart } = build(logs);
    expect(trend.statement?.kind).toBe('eerste-schatting');
    expect(chart.line).toBeUndefined();
  });

  it('exactly on the threshold (8 runs, 28 days): the line of the statement, ending today on the number in the heading', () => {
    const { trend, chart, caption, head } = build(runs(8, 4, 450, 430));
    expect(trend.statement?.kind).toBe('uitspraak');
    expect(chart.state).toBe('uitspraak');
    expect(chart.line).toBeDefined();
    expect(chart.end).toEqual({ x: chart.line!.x2, paceSec: chart.line!.sec2 });
    expect(formatPace(chart.end!.paceSec)).toBe(formatPace(head!.paceSec));
    expect(caption).toBe('Het getal boven is waar de lijn door je 8 lopen nu staat. Elke stip is een week.');
  });

  it('10 runs: a line, and running faster is a line that rises (fewer seconds at the end)', () => {
    const { chart } = build(runs(10, 4, 460, 430));
    expect(chart.line!.sec2).toBeLessThan(chart.line!.sec1);
  });

  it('one week with several runs is one dot, with the number of runs added', () => {
    const logs = [run('a', '2026-11-09', 430), run('b', '2026-11-10', 440), run('c', '2026-11-11', 450)];
    const { chart } = build(logs);
    expect(chart.dots).toHaveLength(1);
    expect(chart.dots[0]).toMatchObject({ week: '2026-11-09', runs: 3 });
    expect(chart.dots[0].paceSec).toBeCloseTo(440, 5);
  });

  it('a week without runs in between leaves a gap: the dots are on their own week', () => {
    const logs = [run('a', '2026-10-27', 440), run('b', '2026-11-10', 440)];
    const { chart } = build(logs);
    expect(chart.dots.map((d) => d.week)).toEqual(['2026-10-26', '2026-11-09']);
    const step = 7 / (7 * 12);
    expect(chart.dots[1].x - chart.dots[0].x).toBeCloseTo(2 * step, 5);
  });

  it('too much difference: a statement, but no line; the sentence says why', () => {
    const logs = runs(10, 4).map((l, i) => run(l.id, l.completedDate, i % 2 ? 380 : 520));
    const { trend, chart, caption } = build(logs);
    expect(trend.statement).toMatchObject({ kind: 'uitspraak', verdict: 'te-veel-verschil' });
    expect(chart.state).toBe('te-veel-verschil');
    expect(chart.line).toBeUndefined();
    expect(caption).toMatch(/Ze verschillen te veel om de lijn te tekenen\./);
    // The number at the last dot is explained without repeating it.
    expect(caption).toContain('Het getal bij de laatste stip is je laatste week.');
  });

  it('no dot falls to the right of today, also not in the week of today', () => {
    const { chart } = build(runs(3, 1));
    const today = (8 * 7 + 3 + 3 * 7 + 0.5) / 84; // A Thursday in the last of 12 weeks.
    for (const d of chart.dots) expect(d.x).toBeLessThanOrEqual(today + 1e-9);
  });
});
