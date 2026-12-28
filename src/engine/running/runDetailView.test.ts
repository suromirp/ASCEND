import { describe, expect, it } from 'vitest';
import { fastStartTest, segmentRun, type Seg } from '../../test/fixtures/testRun';
import { buildRunDetail, edgePausesOfStreams } from './detail/buildRunDetail';
import { context, runLog } from '../../test/fixtures/runLogs';
import { similarRuns } from './runComparison';
import { clock, distanceLabel } from './detailView/detailText';
import { compareWithSimilar, compareWords, testLayout } from './detailView/testCompare';
import { formFactLine, formKeysOf, formSeries, type FormKey } from './detailView/runFormFacts';
import { halvesOf, heartOf, movingSecBetween } from './detailView/halves';
import { runGainTotal } from './detailView/headline';
import { heartNote, hrZoneOf, runDetailRowLine, runTotalsOf, edgePauseLine, withoutEdgePauses, withPausesHidden } from './detailView/detailLines';
import { kmBetween, paceBars } from './detailView/paceBars';
import { pieceFacts } from './detailView/pieceFacts';
import { pieceOf, spotAt, spotIndex } from './detailView/runPieces';
import { runReadout } from './detailView/runReadout';
import { runTiles } from './detailView/runTiles';
import { recurringFastStart, runAdvice, runPatterns } from './detailView/runPatterns';
import { runKindOf } from './detailView/runKind';
import { runVerdict, testFocusLine } from './detailView/runVerdict';
import type { RunDetail, RunKm } from '../../models/runDetail';
import type { SessionLog, SessionTemplate } from '../../models/training';

// Made-up runs only (test/fixtures/testRun.ts and hand-written kilometres).

const OPTS = { logKm: 6.6, logMinutes: 38, builtAt: '2026-10-27T10:00:00.000Z' };
const build = (segs: Seg[], extra: Parameters<typeof segmentRun>[1] = {}) => buildRunDetail(segmentRun(segs, extra), OPTS) as RunDetail;
const even = (km: number, pace = 330, hr?: number) => build(Array.from({ length: km }, () => ({ m: 1000, pace, ...(hr ? { hr } : {}) })));

function kmsOf(paces: number[], extra: Partial<RunKm>[] = []): RunKm[] {
  return paces.map((p, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: p, paceSecKm: p, gainM: 0, lossM: 0, ...extra[i] }));
}
function detailOf(kms: RunKm[], over: Partial<RunDetail> = {}): RunDetail {
  const totalM = kms[kms.length - 1].endM;
  const movingSec = kms.reduce((n, k) => n + k.sec, 0);
  return {
    version: 1,
    wholeKm: totalM / 1000,
    wholeMinutes: movingSec / 60,
    builtAt: OPTS.builtAt,
    totalM,
    movingSec,
    pauseSec: 0,
    kms,
    line: { n: 2, distM: [0, totalM], timeSec: [0, movingSec], paceSecKm: [kms[0].paceSecKm, kms[kms.length - 1].paceSecKm], hr: [null, null], altitudeM: [null, null] },
    ...over,
  };
}

const TEMPLATES: SessionTemplate[] = [
  { id: 'tpl_test', name: 'Testloop 5 km', type: 'cardio', roles: ['test'] },
  { id: 'tpl_race', name: 'Wedstrijd', type: 'cardio', roles: ['race'] },
  { id: 'tpl_tempo', name: 'Tempoloop', type: 'cardio', roles: ['blocks'] },
  { id: 'tpl_long', name: 'Lange loop', type: 'cardio', roles: ['long'] },
  { id: 'tpl_easy', name: 'Rustige loop', type: 'cardio', roles: ['easy_pace'] },
] as unknown as SessionTemplate[];

describe('small words and numbers', () => {
  it('writes a clock and a distance in Dutch', () => {
    expect(clock(1660)).toBe('27:40');
    expect(clock(3850)).toBe('1:04:10');
    expect(distanceLabel(6030)).toBe('6,03 km');
    expect(distanceLabel(804)).toBe('800 m');
  });

  it('reads the kind of run from the role of its template', () => {
    expect(runKindOf({ templateId: 'tpl_test' }, TEMPLATES)).toBe('test');
    expect(runKindOf({ templateId: 'tpl_race' }, TEMPLATES)).toBe('race');
    expect(runKindOf({ templateId: 'tpl_tempo' }, TEMPLATES)).toBe('blocks');
    expect(runKindOf({ templateId: 'tpl_long' }, TEMPLATES)).toBe('long');
    expect(runKindOf({ templateId: 'tpl_easy' }, TEMPLATES)).toBe('easy');
    expect(runKindOf({ templateId: 'iets anders' }, TEMPLATES)).toBe('other');
  });
});

describe('halves of the pace and of the heart rate', () => {
  it('splits on half the distance, also inside a kilometre', () => {
    const h = halvesOf(kmsOf([300, 300, 330, 330]))!;
    expect(h.firstPace).toBeCloseTo(300, 5);
    expect(h.secondPace).toBeCloseTo(330, 5);
    expect(h.diffSec).toBeCloseTo(30, 5);
    const odd = halvesOf(kmsOf([300, 300, 360]))!;
    // The middle kilometre is cut in two: 1.5 km at 300, then 0.5 at 300 and 1 at 360.
    expect(odd.firstPace).toBeCloseTo(300, 5);
    expect(odd.secondPace).toBeCloseTo(340, 5);
    expect(halvesOf(kmsOf([300]))).toBeUndefined();
  });

  it('weighs the heart rate by time and stays quiet with too little of it', () => {
    const h = heartOf(kmsOf([300, 300, 300, 300], [{ hrAvg: 150 }, { hrAvg: 150 }, { hrAvg: 160 }, { hrAvg: 160 }]))!;
    expect(h.mean).toBeCloseTo(155, 5);
    expect(h.diff).toBeCloseTo(10, 5);
    expect(heartOf(kmsOf([300, 300, 300], [{ hrAvg: 150 }]))).toBeUndefined();
  });

  it('adds up moving seconds over any stretch', () => {
    expect(movingSecBetween(kmsOf([300, 360]), 500, 1500)).toBeCloseTo(330, 5);
  });
});

describe('the verdict (4.2, 5.2)', () => {
  it('calls an even run even', () => {
    const v = runVerdict(even(6), 'other');
    expect(v.word).toBe('Gelijkmatig');
    expect(v.sentence).toMatch(/2 procent/);
  });

  it('names a fast start of a test on its best 5 km, with the numbers', () => {
    const v = runVerdict(buildRunDetail(fastStartTest(), OPTS)!, 'test');
    expect(v.tone).toBe('fast-start');
    expect(v.word).toBe('Te snel begonnen');
    expect(v.sentence).toMatch(/^Je begon \d+ seconden per kilometer sneller/);
  });

  it('says it cannot have been measured right before anything else', () => {
    const v = runVerdict(detailOf(kmsOf([330, 330, 150, 330, 330])), 'other');
    expect(v.word).toBe('Niet goed gemeten');
    expect(v.sentence).toContain('Km 3');
  });

  it('is too short under three full kilometres', () => {
    expect(runVerdict(detailOf(kmsOf([330, 330])), 'other').tone).toBe('short');
  });

  it('puts the heart rate before even on an easy run, and never on a test', () => {
    // 70 minutes at an even pace with a heart rate that climbs from 140 to 160.
    const hr = (i: number) => 140 + Math.round((20 * i) / 11);
    const rd = build(Array.from({ length: 12 }, (_, i) => ({ m: 1000, pace: 350, hr: hr(i) })));
    expect(runVerdict(rd, 'easy').tone).toBe('heart');
    expect(runVerdict(rd, 'other').tone).toBe('even');
  });

  it('calls a run without a line and without an explanation mixed', () => {
    expect(runVerdict(detailOf(kmsOf([330, 350, 315, 345, 320, 340])), 'easy').tone).toBe('mixed');
  });

  it('reads blocks from the laps of a tempo run', () => {
    const laps = [
      { index: 1, startSec: 0, endSec: 400, startM: 0, endM: 1500, distanceM: 1500, sec: 400, kind: 'work' as const, paceSecKm: 300 },
      { index: 2, startSec: 400, endSec: 520, startM: 1500, endM: 1800, distanceM: 300, sec: 120, kind: 'recovery' as const, paceSecKm: 400 },
      { index: 3, startSec: 520, endSec: 930, startM: 1800, endM: 3300, distanceM: 1500, sec: 410, kind: 'work' as const, paceSecKm: 330 },
    ];
    const rd = detailOf(kmsOf([300, 330, 330]), { laps });
    expect(runVerdict(rd, 'blocks').tone).toBe('blocks-fade');
    const flat = detailOf(kmsOf([300, 330, 330]), { laps: laps.map((l) => (l.kind === 'work' ? { ...l, paceSecKm: 300 } : l)) });
    expect(runVerdict(flat, 'blocks').word).toBe('Blokken gelijk');
    // First and last alike, the middle one much slower: not even, and not a fade.
    const work = (i: number, pace: number) => ({ ...laps[0], index: i, startM: (i - 1) * 1500, endM: i * 1500, paceSecKm: pace });
    const bumpy = detailOf(kmsOf([300, 330, 330]), { laps: [work(1, 300), work(2, 330), work(3, 301)] });
    expect(runVerdict(bumpy, 'blocks')).toMatchObject({ word: 'Blokken wisselend', sentence: 'Tussen je snelste en je traagste blok zat 30 seconden per km.' });
  });
});

describe('the numbers at the top', () => {
  const whole = (rd: RunDetail) => runReadout(rd, { kind: 'whole', totals: { km: rd.totalM / 1000, sec: rd.movingSec } }, undefined);
  it('are distance, pace, heart rate and climb for the whole run', () => {
    const s = whole(even(6, 330, 150));
    expect(s.map((x) => x.key)).toEqual(['place', 'pace', 'heart', 'height']);
    expect(s[0]).toMatchObject({ value: '6', unit: 'km' });
    expect(s[1]).toMatchObject({ value: '5:30', unit: '/km' });
    expect(s[2].value).toBe('150');
  });

  it('give the place of a missing heart rate or height to the time', () => {
    expect(whole(buildRunDetail(fastStartTest({ noHr: true }), OPTS)!).map((x) => x.key)).toEqual(['place', 'pace', 'height', 'time']);
    const bare = detailOf([{ index: 1, startM: 0, endM: 1000, distanceM: 1000, sec: 330, paceSecKm: 330 }]);
    expect(whole(bare).map((x) => x.key)).toEqual(['place', 'pace', 'time']);
  });

  it('follow a piece by its name and a spot by its distance', () => {
    const rd = even(6, 330, 150);
    const km = runReadout(rd, { kind: 'piece', piece: pieceOf(rd.kms[2]), label: 'kilometer', name: 'km 3' }, { lthr: 170 });
    expect(km[0]).toEqual({ key: 'place', value: 'km 3', label: 'kilometer' });
    expect(km[2].label).toMatch(/^hart, /);
    const i = spotIndex(rd.line, 0.5);
    const spot = runReadout(rd, { kind: 'spot', spot: spotAt(rd.line, i), sec: rd.line.timeSec[i] }, undefined);
    expect(spot[0]).toMatchObject({ value: '3', unit: 'km' });
    expect(spot[3].label).toBe('hoogte');
  });
});

describe('the bars per kilometre (4.4)', () => {
  it('make a faster kilometre higher, and never let the slowest vanish', () => {
    const b = paceBars(detailOf(kmsOf([300, 330, 330, 360])), 'other')!;
    expect(b.by).toBe('km');
    expect(b.bars[0].height).toBe(1);
    expect(b.bars[3].height).toBeLessThan(b.bars[1].height);
    expect(b.bars[3].height).toBeGreaterThan(0);
    expect(b.bars.map((x) => x.label)).toEqual(['1', '2', '3', '4']);
  });

  it('dim what is not the best 5 km of a test and leave the last short piece without a number', () => {
    const b = paceBars(buildRunDetail(fastStartTest(), OPTS)!, 'test')!;
    expect(b.bars[0].counts).toBe(false);
    expect(b.bars.slice(1, 6).every((x) => x.counts)).toBe(true);
    expect(b.bars[6].counts).toBe(false);
    expect(b.bars[6].label).toBeUndefined();
    expect(b.bars[6].endM - b.bars[6].startM).toBeCloseTo(600, -1);
  });

  it('go per lap for a training with blocks', () => {
    const laps = [
      { index: 1, startSec: 0, endSec: 400, startM: 0, endM: 1500, distanceM: 1500, sec: 400, kind: 'work' as const, paceSecKm: 300 },
      { index: 2, startSec: 400, endSec: 520, startM: 1500, endM: 1800, distanceM: 300, sec: 120, kind: 'recovery' as const, paceSecKm: 400 },
    ];
    const b = paceBars(detailOf(kmsOf([300, 330]), { laps }), 'blocks')!;
    expect(b.by).toBe('lap');
    expect(b.bars.map((x) => x.counts)).toEqual([true, false]);
    expect(b.bars.map((x) => x.label)).toEqual(['1', undefined]);
    expect(paceBars(detailOf(kmsOf([300, 330]), { laps }), 'other', true)?.by).toBe('lap');
  });
});

describe('a kilometre in words (4.6, 5.3)', () => {
  it('has every measured number once, and none that was not measured', () => {
    const km: RunKm = { ...kmsOf([330])[0], gainM: 14, lossM: 22.4, cadence: 171.6, pauseSec: 12, headwindKmh: 18, stepLengthM: 1.02 };
    const f = pieceFacts(km);
    expect(f.map((x) => `${x.value}${x.unit ?? ''}`)).toEqual(['5:30', '5:30/km', '14m', '22m', '0:12', '18km/u', '172', '102cm']);
    expect(f.map((x) => x.label)).toContain('tegenwind');
    expect(new Set(f.map((x) => x.label)).size).toBe(f.length);
    expect(pieceFacts({ ...km, headwindKmh: -8 }).map((x) => x.label)).toContain('wind mee');
  });
  it('tells what happened inside a kilometre', () => {
    const rd = build([{ m: 500, pace: 300 }, { m: 500, pace: 360, climb: 20 }, { m: 3000, pace: 330 }], { pauses: [{ atM: 700, seconds: 40 }] });
    const lines = kmBetween(rd, rd.kms[0]);
    expect(lines[0]).toMatch(/^Je klom \d+ m/);
    expect(lines.some((l) => l.startsWith('De eerste helft ging in'))).toBe(true);
    expect(lines.some((l) => l.startsWith('Je stond 0:40 stil'))).toBe(true);
    expect(lines.length).toBeLessThanOrEqual(3);
    expect(kmBetween(rd, rd.kms[2])).toEqual([]);
  });
});

describe('form (4.7)', () => {
  const all: Record<FormKey, boolean> = { cadence: true, stanceTimeMs: true, stepLengthM: true, oscillationMm: true, stanceBalanceLeftPct: true };

  it('shows only what was measured and switched on, balance off by default elsewhere', () => {
    const rd = even(6);
    expect(formKeysOf(rd, all)).toEqual(['cadence', 'stepLengthM']);
    expect(formKeysOf(rd, { ...all, cadence: false })).toEqual(['stepLengthM']);
    expect(formSeries(rd, 'stepLengthM')[0].value).toBeGreaterThan(90);
  });

  it('says one fact: a steady cadence, or a change past the noise', () => {
    expect(formFactLine(even(6), 'cadence')).toBe('Je cadans bleef vrijwel gelijk.');
    const kms = kmsOf([330, 330, 330, 330, 330, 330], [0, 1, 2, 3, 4, 5].map((i) => ({ stanceTimeMs: i < 2 ? 250 : i < 4 ? 255 : 265 })));
    expect(formFactLine(detailOf(kms), 'stanceTimeMs')).toBe('Je grondcontact werd in het laatste derde 15 ms langer dan in het eerste.');
    const tiny = kmsOf([330, 330, 330, 330, 330, 330], [0, 1, 2, 3, 4, 5].map((i) => ({ stanceTimeMs: i < 3 ? 250 : 252 })));
    expect(formFactLine(detailOf(tiny), 'stanceTimeMs')).toBe('Je grondcontact lag tussen 250 ms en 252 ms.');
  });
});

describe('patterns (4.8)', () => {
  it('lists the strongest first, at most three, and nothing for an even run', () => {
    expect(runPatterns(even(6, 330, 150), { kind: 'other' })).toEqual([]);
    const rd = buildRunDetail(fastStartTest(), OPTS)!;
    const p = runPatterns(rd, { kind: 'test', recurring: { count: 3, of: 5 }, played: { soreness: true } });
    expect(p.length).toBeLessThanOrEqual(3);
    expect(p[0].topic).toBe('Tempo');
    expect(p.map((x) => x.topic)).toContain('Gewoonte');
    for (let i = 1; i < p.length; i++) expect(p[i - 1].strength).toBeGreaterThanOrEqual(p[i].strength);
    // Never a cause: "kan" where it says what it means.
    expect(p.every((x) => !/komt door|door je/.test(x.text))).toBe(true);
  });

  it('names a climb that cost time, and leaves terrain out on a treadmill', () => {
    const rd = build([{ m: 1000, pace: 330 }, { m: 1000, pace: 330 }, { m: 1000, pace: 380, climb: 30 }, { m: 1000, pace: 330 }, { m: 1000, pace: 330 }]);
    expect(runPatterns(rd, { kind: 'other' }).some((x) => x.topic === 'Terrein' && x.text.startsWith('De klim op km 3'))).toBe(true);
    expect(runPatterns(rd, { kind: 'other', indoor: true }).some((x) => x.topic === 'Terrein')).toBe(false);
  });

  it('finds a fast start that comes back in three of the last five hard runs (RD-10)', () => {
    const fast = buildRunDetail(fastStartTest(), OPTS)!;
    const evenRd = even(6);
    const log = (id: string, day: number, rd: RunDetail, templateId = 'tpl_test') => ({ id, templateId, completedAt: `2026-10-${String(day).padStart(2, '0')}T08:00:00.000Z`, runDetail: rd }) as unknown as SessionLog;
    const logs = [log('a', 1, fast), log('b', 5, fast), log('c', 9, evenRd), log('d', 13, fast), log('e', 17, evenRd, 'tpl_easy')];
    expect(recurringFastStart(logs, TEMPLATES, logs[3])).toEqual({ count: 3, of: 4 });
    expect(recurringFastStart(logs, TEMPLATES, logs[1])).toBeUndefined();
  });
});

describe('advice (4.10, 6.5)', () => {
  it('gives a test its start pace and the warm-up, at most two lines', () => {
    const rd = buildRunDetail(fastStartTest(), OPTS)!;
    const a = runAdvice(rd, 'test')!;
    expect(a.title).toBe('Voor de volgende test');
    expect(a.lines[0]).toMatch(/^Begin de volgende test op/);
    expect(a.lines.length).toBeLessThanOrEqual(2);
    expect(a.lines.join(' ')).not.toMatch(/dan loop je|haal je/);
  });

  it('stays away after pain or a worse feeling, and when there is nothing to say', () => {
    const rd = buildRunDetail(fastStartTest(), OPTS)!;
    expect(runAdvice(rd, 'test', { pain: true })).toBeUndefined();
    expect(runAdvice(rd, 'test', { feltWorse: true })).toBeUndefined();
    expect(runAdvice(even(6), 'other')).toBeUndefined();
  });

  it('gives an easy run no pace advice: it goes on feel or heart rate', () => {
    const fast = detailOf(kmsOf([300, 340, 345, 350, 352, 355]));
    expect(runAdvice(fast, 'other')?.lines[0]).toMatch(/^Begin de eerste kilometer/);
    expect(runAdvice(fast, 'easy')).toBeUndefined();
  });
});

describe('the test as a special case (6.2)', () => {
  it('splits warm-up, the best 5 km and cooling down', () => {
    const rd = buildRunDetail(fastStartTest(), OPTS)!;
    const t = testLayout(rd)!;
    expect(t.warm.m).toBeCloseTo(1000, -1);
    expect(t.best.m).toBeCloseTo(5000, -1);
    expect(t.cool.m).toBeCloseTo(600, -1);
    expect(t.warmFrac + t.bestFrac + t.coolFrac).toBeCloseTo(1, 5);
    expect(t.warm.sec).toBeCloseTo(395, -1);
    expect(t.halves!.diffSec).toBeGreaterThan(0);
  });

  it('has nothing to split when the best 5 km is the whole run', () => {
    expect(testLayout(even(5))).toBeUndefined();
    expect(testLayout(detailOf(kmsOf([330, 330])))).toBeUndefined();
  });
});

describe('against similar runs (4.9)', () => {
  it('compares with the middle of at least three earlier runs, in the fixed words', () => {
    const own = even(6, 335, 150);
    const others = [even(6, 340, 150), even(6, 342, 152), even(6, 338, 149)];
    const c = compareWithSimilar(own, others)!;
    expect(c.n).toBe(3);
    expect(c.rows[0]).toMatchObject({ label: 'Tempo', word: 'Normaal' });
    expect(c.rows.map((r) => r.label)).toEqual(['Tempo', 'Hartslag bij je tempo', 'Verdeling']);
    expect(c.medianPerKm[0]).toBeCloseTo(340, 0);
    expect(c.rangePerKm[0]![0]).toBeCloseTo(338, 0);
    expect(c.rangePerKm[0]![1]).toBeCloseTo(342, 0);
    expect(compareWords(c).word).toBe('5 s per km sneller');
    expect(compareWords({ n: 3, paceDiffSec: 2 }).word).toBe('Ongeveer even snel');
    expect(compareWords({ n: 3, paceDiffSec: 12 }).word).toBe('12 s per km trager');
    const faster = compareWithSimilar(even(6, 300, 150), others)!;
    expect(faster.rows[0].word).toBe('Beter');
    expect(compareWithSimilar(own, others.slice(0, 2))).toBeUndefined();
  });

  it('the gate takes the same training of about the same length, and says why not', () => {
    const date = (d: number) => `2026-10-${String(d).padStart(2, '0')}`;
    const withRd = (l: SessionLog, rd: RunDetail): SessionLog => ({ ...l, templateId: 'tpl_easy_run', runDetail: rd });
    const spec = { minutes: 40, pace: 330, hr: 145, seed: 1 } as unknown as Parameters<typeof runLog>[0]['spec'];
    const mk = (id: string, d: number, rd: RunDetail) => withRd(runLog({ id, date: date(d), spec, strap: true }), rd);
    const subject = mk('s', 18, even(6));
    const history = [mk('a', 15, even(6)), mk('b', 12, even(6)), mk('c', 9, even(6)), mk('far', 6, even(10))];
    const c = similarRuns(subject, context([...history, subject]));
    expect(c.enough).toBe(true);
    expect(c.logs.map((l) => l.id)).toEqual(['a', 'b', 'c']);
    const few = similarRuns(subject, context([history[0], history[3], subject]));
    expect(few.enough).toBe(false);
    expect(few.reasons.map((r) => r.code)).toContain('otherDistance');
    expect(similarRuns({ ...subject, runDetail: undefined }, context([subject])).reasons).toEqual([{ code: 'noDetail' }]);
  });
});

describe('notes and lines', () => {
  it('says when there is no heart rate or too little', () => {
    expect(heartNote(buildRunDetail(fastStartTest({ noHr: true }), OPTS)!, undefined)).toBe('Geen hartslag gemeten bij deze loop.');
    expect(heartNote(even(6, 330, 150), 62)).toMatch(/62 procent/);
    expect(heartNote(even(6, 330, 150), 98)).toBeUndefined();
  });

  it('writes the line of the row on the log sheet', () => {
    expect(runDetailRowLine(even(6))).toBe('6,00 km in 5:30 per km');
  });
});

describe('the totals of the log', () => {
  // The detail says 6,00 km in 33:00 moving; the log says 6,1 km in 36 minutes.
  const rd = even(6);
  const log = { id: 'l1', durationMinutes: 36, cardioData: { durationMinutes: 36, distanceKm: 6.1 } } as unknown as SessionLog;

  it('follow the log, not the moving time of the detail', () => {
    const t = runTotalsOf(log, rd);
    expect(t).toEqual({ km: 6.1, sec: 2160 });
    expect(t.sec / t.km).toBeCloseTo(354.1, 1);
  });

  it('give a pace that matches time over distance in the header', () => {
    const t = runTotalsOf(log, rd);
    const pace = runReadout(rd, { kind: 'whole', totals: t }, undefined)[1];
    expect(pace.value).toBe('5:54');
    expect(runDetailRowLine(rd, t)).toBe('6,10 km in 5:54 per km');
  });

  it('fall back to the detail when the log has no distance', () => {
    const bare = { id: 'l2', durationMinutes: 0 } as unknown as SessionLog;
    expect(runTotalsOf(bare, rd)).toEqual({ km: 6, sec: rd.movingSec });
  });
});

describe('heart rate zones for the strip', () => {
  it('follows the split on the threshold, with 5 above the top of 4', () => {
    const hr = { lthr: 170 };
    expect(hrZoneOf(100, hr)).toBe(1);
    expect(hrZoneOf(140, hr)).toBe(2);
    expect(hrZoneOf(155, hr)).toBe(3);
    expect(hrZoneOf(165, hr)).toBe(4);
    expect(hrZoneOf(175, hr)).toBe(5);
    expect(hrZoneOf(150, undefined)).toBeUndefined();
    expect(hrZoneOf(null, hr)).toBeUndefined();
  });
});

// A made-up 5 km test like the one that prompted this: 1,13 km warm-up with one stop of 69 s
// after 669 m, an even test stretch (about 5:12 and 5:21 per km per half) at a high heart rate,
// 540 m cooling down, and a watch that kept running 558 s after the last metre.
const WARM_M = 1130;
const TEST_KM = [310, 313, 316, 320, 322];
function evenTestSet(opts: { tail?: number; gap?: boolean } = {}) {
  const segs: Seg[] = [
    { m: WARM_M, pace: 400, hr: 140 },
    ...TEST_KM.map((pace) => ({ m: 1000, pace, hr: 183 })),
    { m: 540, pace: 420, hr: 160 },
  ];
  const total = WARM_M + 5000 + 540;
  const pauses = [{ atM: 669, seconds: 69 }];
  if (opts.tail && !opts.gap) pauses.push({ atM: total, seconds: opts.tail });
  const set = segmentRun(segs, { pauses });
  if (opts.tail && opts.gap) {
    // One hole in the series: the next reading comes long after the last metre.
    const last = set.timeSec.length - 1;
    set.timeSec.push((set.timeSec[last] as number) + opts.tail);
    set.distanceM!.push(set.distanceM![last]);
    set.speedMs!.push(0);
    set.altitudeM!.push(set.altitudeM![last]);
    for (const key of ['heartRate', 'cadence', 'stepLengthM', 'powerW', 'respirationRpm', 'temperatureC'] as const) set[key]?.push(null);
  }
  return set;
}
const evenTest = (opts: { tail?: number; gap?: boolean } = {}) => buildRunDetail(evenTestSet(opts), OPTS) as RunDetail;

// Five test kilometres around a stretch of warm-up, as a stored detail with a best 5 km.
function testOf(paces: number[]): RunDetail {
  const kms = kmsOf(paces);
  return detailOf(kmsOf([400, ...paces, 420]).map((k) => k), { bestFive: { startM: 1000, endM: 6000, startSec: 400, sec: paces.reduce((a, b) => a + b, 0), kms } });
}

describe('a test with warm-up and cooling down (2026-11-03)', () => {
  const rd = evenTest();

  it('judges the test stretch, not the warm-up: an even test is not mixed', () => {
    const v = runVerdict(rd, 'test');
    expect(v.word).toBe('Vrij gelijkmatig');
    expect(v.sentence).toMatch(/^Je tweede helft ging \d+ seconden per km trager dan je eerste, zonder kilometer die eruit sprong\.$/);
  });

  it('has its own limit of 3,5 percent between the halves over the distance', () => {
    // [a, a, a, b, b] with b = a * (1 + 1,25 x): the second 2,5 km is x slower than the first.
    const at = (x: number) => {
      const b = 300 * (1 + 1.25 * x);
      const rd = testOf([300, 300, 300, b, b]);
      const h = halvesOf(rd.bestFive!.kms)!;
      expect(h.secondPace / h.firstPace - 1).toBeCloseTo(x, 6);
      return runVerdict(rd, 'test');
    };
    expect(at(0.02).tone).toBe('near-even');
    expect(at(0.034).tone).toBe('near-even');
    expect(at(0.036).tone).toBe('mixed');
    expect(at(0.05).tone).not.toBe('near-even');
  });

  it('calls the test of the report vrij gelijkmatig, with its own five kilometres', () => {
    // Halves about 5:12 and 5:21 (+2,9 percent over the distance, +3,8 between the first two and
    // the last two kilometres), km 4 3,9 percent slower than the mean.
    const v = runVerdict(testOf([307.0, 313.1, 320.2, 329.3, 314.3]), 'test');
    expect(v.word).toBe('Vrij gelijkmatig');
    expect(v.sentence).toBe('Je tweede helft ging 9 seconden per km trager dan je eerste, zonder kilometer die eruit sprong.');
  });

  it('names the kilometre that was 4 to 5 percent off when the halves were even', () => {
    // Halves equal, km 3 about 4,5 percent slower than the mean.
    const v = runVerdict(testOf([310, 310, 328, 310, 310]), 'test');
    expect(v.tone).toBe('near-even');
    expect(v.sentence).toBe('Je helften waren even snel. Alleen km 3 van je test week iets meer af.');
    expect(v.sentence).not.toContain('eruit sprong');
  });

  it('gives the heart rate of the test stretch in its own tile', () => {
    const mean = (kind: 'test' | 'other') => {
      const tile = runTiles(rd, rd, { kind, hills: false, indoor: false, formKeys: [] }).find((t) => t.key === 'heart')!;
      return { title: tile.title, value: Number(/\d+/.exec(tile.word)![0]) };
    };
    const heart = mean('test');
    expect(Math.abs(heart.value - 183)).toBeLessThanOrEqual(1);
    expect(heart.title).toBe('Je hart in de test');
    // A plain run keeps its heart rate over the whole run.
    expect(mean('other').value).toBeLessThan(180);
  });

  it('says once that warm-up and cooling down do not count, only for a test', () => {
    expect(testFocusLine(rd, 'test')).toBe('Oordeel, verdeling en hartslag gaan over je 5 km. Inlopen en uitlopen tellen hier niet mee.');
    expect(testFocusLine(rd, 'other')).toBeUndefined();
    // A test that is the whole run has nothing to leave out.
    expect(testFocusLine(even(5, 320, 180), 'test')).toBeUndefined();
  });

  it('leaves a plain run as it was', () => {
    expect(runVerdict(detailOf(kmsOf([310, 313, 316, 320, 322])), 'other').tone).toBe('mixed');
  });
});

describe('standing still before the start and after the end (2026-11-03)', () => {
  it('keeps a stop during the run and splits off the long tail after the last metre', () => {
    for (const gap of [false, true]) {
      const set = evenTestSet({ tail: 558, gap });
      const rd = buildRunDetail(set, OPTS) as RunDetail;
      const before = structuredClone(rd);
      const { rd: shown, edge } = withoutEdgePauses(rd, edgePausesOfStreams(set));
      expect(Math.abs(edge.tailSec - 558)).toBeLessThanOrEqual(5);
      expect(edge.headSec).toBe(0);
      expect(Math.abs(shown.pauseSec - 69)).toBeLessThanOrEqual(5);
      // The moving time and the distance stay exactly as they were, and the stored detail is untouched.
      expect(shown.movingSec).toBe(rd.movingSec);
      expect(shown.totalM).toBe(rd.totalM);
      expect(rd).toEqual(before);
      const last = shown.kms[shown.kms.length - 1];
      expect(last.pauseSec ?? 0).toBeLessThan(1);
      expect(pieceFacts(last).some((f) => f.label === 'stilgestaan')).toBe(false);
      expect(Math.abs((shown.kms[0].pauseSec ?? 0) - 69)).toBeLessThanOrEqual(2);
      expect(edgePauseLine(edge)).toMatch(/^Na afloop liep je horloge nog 9:\d\d door\. Die tijd telt nergens mee\.$/);
    }
  });

  it('sets nothing apart without the series', () => {
    const rd = evenTest({ tail: 558 });
    const { rd: shown, edge } = withoutEdgePauses(rd);
    expect(edge).toEqual({ headSec: 0, tailSec: 0 });
    expect(shown).toEqual(rd);
  });

  it('notices a watch started before you began to move', () => {
    const set = segmentRun([{ m: 3000, pace: 330 }], { pauses: [{ atM: 0, seconds: 90 }] });
    const rd = buildRunDetail(set, OPTS) as RunDetail;
    const { rd: shown, edge } = withoutEdgePauses(rd, edgePausesOfStreams(set));
    expect(Math.abs(edge.headSec - 90)).toBeLessThanOrEqual(5);
    expect(shown.pauseSec).toBeLessThanOrEqual(5);
    expect(edgePauseLine(edge)).toMatch(/^Voor de start stond je horloge al 1:\d\d aan\. Die tijd telt nergens mee\.$/);
  });

  it('changes nothing for a run without a tail', () => {
    const set = evenTestSet();
    const rd = buildRunDetail(set, OPTS) as RunDetail;
    const { rd: shown, edge } = withoutEdgePauses(rd, edgePausesOfStreams(set));
    expect(edge).toEqual({ headSec: 0, tailSec: 0 });
    expect(shown).toEqual(rd);
    expect(edgePauseLine(edge)).toBeUndefined();
  });

  it('keeps a stop 25 m before the end of a half marathon that you ran on from', () => {
    const set = segmentRun([{ m: 21100, pace: 330 }], { pauses: [{ atM: 21075, seconds: 120 }] });
    const rd = buildRunDetail(set, OPTS) as RunDetail;
    const { rd: shown, edge } = withoutEdgePauses(rd, edgePausesOfStreams(set));
    expect(edge.tailSec).toBe(0);
    expect(shown.pauseSec).toBe(rd.pauseSec);
    expect(shown.pauseSec).toBeGreaterThanOrEqual(115);
  });

  it('counts a stop within 10 m of the end as the tail, as the decision says', () => {
    const set = segmentRun([{ m: 3000, pace: 330 }], { pauses: [{ atM: 2994, seconds: 200 }] });
    const rd = buildRunDetail(set, OPTS) as RunDetail;
    const edge = edgePausesOfStreams(set)!;
    expect(Math.abs(edge.tailSec - 200)).toBeLessThanOrEqual(2);
    expect(withoutEdgePauses(rd, edge).rd.pauseSec).toBeLessThanOrEqual(2);
  });

  it('says no stop at all until the edges are read', () => {
    const rd = evenTest({ tail: 558 });
    const hidden = withPausesHidden(rd);
    expect(hidden.pauseSec).toBe(0);
    expect(hidden.kms.every((k) => k.pauseSec === undefined)).toBe(true);
    expect(hidden.kms.flatMap((k) => pieceFacts(k)).some((f) => f.label === 'stilgestaan')).toBe(false);
    expect(hidden.movingSec).toBe(rd.movingSec);
    expect(rd.pauseSec).toBeGreaterThan(600);
  });

  it('never shows the tail in a lap', () => {
    const set = evenTestSet({ tail: 558 });
    const end = set.timeSec[set.timeSec.length - 1] as number;
    const rd = buildRunDetail(set, { ...OPTS, laps: [{ startSec: 0, endSec: 600 }, { startSec: 600, endSec: end }] }) as RunDetail;
    const { rd: shown } = withoutEdgePauses(rd, edgePausesOfStreams(set));
    expect(shown.laps).toHaveLength(2);
    for (const lap of shown.laps ?? []) expect((lap as { pauseSec?: number }).pauseSec).toBeUndefined();
    // A lap counts moving seconds only: the last one does not hold the 558 seconds.
    const last = shown.laps![1];
    expect(last.sec).toBeLessThan(last.endSec - last.startSec - 500);
  });
});

describe('balance in words', () => {
  it('names left and right, not left twice', async () => {
    const { formFactLine } = await import('./detailView/runFormFacts');
    const rd = { kms: [49.8, 49.2, 49.4, 49.6, 49.3, 49].map((b, i) => ({ index: i + 1, distanceM: 1000, stanceBalanceLeftPct: b })) } as unknown as Parameters<typeof formFactLine>[0];
    const line = formFactLine(rd, 'stanceBalanceLeftPct');
        expect(line).toBe('Links 49 tot 49,8 %, rechts 50,2 tot 51 %. Dat is mooi in evenwicht.');
  });
});

describe('runGainTotal', () => {
  it('adds up the climb of all kilometres, rounded, and says nothing without elevation data', () => {
    const withGain = detailOf(kmsOf([330, 330, 330], [{ gainM: 12.4 }, { gainM: 30 }, { gainM: 8.3 }]));
    expect(runGainTotal(withGain)).toBe(51);
    const noAltitude = detailOf(kmsOf([330, 330]).map((k) => ({ ...k, gainM: undefined })));
    expect(runGainTotal(noAltitude)).toBeUndefined();
  });
});
