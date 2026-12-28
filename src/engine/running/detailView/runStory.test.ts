import { describe, expect, it } from 'vitest';
import type { RunDetail, RunKm, RunLap } from '../../../models/runDetail';
import { fastStartTest } from '../../../test/fixtures/testRun';
import { buildRunDetail } from '../detail/buildRunDetail';
import { runReadout } from './runReadout';
import { heartBand, pieceBetween } from './runPieces';
import { runAdvice, runPatterns } from './runPatterns';
import { heartDrops, runRepeats } from './runRepeats';
import { runStretches } from './runStretches';
import type { RunKind } from './runKind';
import { runTiles, type TileInput } from './runTiles';

// The run in words and tiles. Made-up kilometres only.

const km = (i: number, sec: number, hr?: number, over: Partial<RunKm> = {}): RunKm => ({
  index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec, paceSecKm: sec, ...(hr ? { hrAvg: hr, hrMax: hr + 5 } : {}), gainM: 2, lossM: 2, ...over,
});
function run(kms: RunKm[], over: Partial<RunDetail> = {}): RunDetail {
  const totalM = kms[kms.length - 1].endM;
  const movingSec = kms.reduce((n, k) => n + k.sec, 0);
  return {
    version: 1, wholeKm: totalM / 1000, wholeMinutes: movingSec / 60, builtAt: '', totalM, movingSec, pauseSec: 0, kms,
    line: { n: 2, distM: [0, totalM], timeSec: [0, movingSec], paceSecKm: [kms[0].sec, kms[0].sec], hr: [null, null], altitudeM: [null, null] }, ...over,
  };
}
const long = run([km(0, 495, 125), km(1, 488, 140), ...Array.from({ length: 6 }, (_, i) => km(i + 2, 486 + (i % 2) * 3, 144 + (i % 2))), km(8, 487, 154), km(9, 486, 158), km(10, 488, 160)]);

function repeats(n: number, metres: number, paces: number[], drop: number | undefined = 25): RunDetail {
  const laps: RunLap[] = [];
  let at = 0;
  const add = (m: number, pace: number, kind?: 'work' | 'recovery', over: Partial<RunLap> = {}) => {
    laps.push({ index: laps.length + 1, startSec: 0, endSec: 0, startM: at, endM: at + m, distanceM: m, sec: (m * pace) / 1000, paceSecKm: pace, ...(kind ? { kind } : {}), ...over });
    at += m;
  };
  add(2000, 430);
  for (let i = 0; i < n; i++) {
    add(metres, paces[i], 'work');
    add(300, 560, 'recovery', drop === undefined ? {} : { hrDropFirstMinute: drop });
  }
  add(1500, 440);
  const whole = Math.floor(at / 1000);
  return run(Array.from({ length: whole }, (_, i) => km(i, 430, 150)), { laps, totalM: at });
}

const stretches = (rd: RunDetail, kind: RunKind, hills = false, rules = rd) => runStretches(rd, rules, kind, hills);
const input = (over: Partial<TileInput> = {}): TileInput => ({ kind: 'long', hills: false, indoor: false, formKeys: [], ...over });
const keys = (rd: RunDetail, o: Partial<TileInput> = {}) => runTiles(rd, rd, input(o)).map((t) => t.key);

describe('a piece of the run', () => {
  it('takes part of a kilometre by distance, and the heart rate by time', () => {
    const p = pieceBetween([km(0, 300, 120), km(1, 600, 150)], 500, 2000);
    expect(p.sec).toBeCloseTo(750, 5);
    expect(p.hr).toBeCloseTo((150 * 120 + 600 * 150) / 750, 5);
    expect(p.gainM).toBeCloseTo(3, 5);
  });
  it('has no heart rate when too little of its time has one', () => {
    expect(pieceBetween([km(0, 300, 120), km(1, 300)], 0, 2000).hr).toBeUndefined();
  });
});

describe('the zone the training asked for', () => {
  const hr = { lthr: 170 };
  it('is zone 2 for easy and long, and the zone of the hard steps for hills', () => {
    expect(heartBand({ templateId: 'tpl_long_run' }, 'long', false, hr)?.zone).toBe(2);
    expect(heartBand({ templateId: 'tpl_hill_intervals' }, 'blocks', true, hr)?.zone).toBe(4);
  });
  it('is absent for a test, a race, an unknown run and without an anchor', () => {
    expect(heartBand({ templateId: 'tpl_test_run' }, 'test', false, hr)).toBeUndefined();
    expect(heartBand({ templateId: 'tpl_race' }, 'race', false, hr)).toBeUndefined();
    expect(heartBand({ templateId: 'own' }, 'other', false, hr)).toBeUndefined();
    expect(heartBand({ templateId: 'tpl_long_run' }, 'long', false, undefined)).toBeUndefined();
  });
});

describe('the run in three stretches', () => {
  it('starts the last one where the heart rate rises and stays up', () => {
    const s = stretches(long, 'long');
    expect(s.map((x) => x.label)).toEqual(['km 1 tot 2', 'km 3 tot 8', 'km 9 tot 11']);
    expect(s.map((x) => x.words)).toEqual(['Rustig op gang', 'Mooi in je ritme', 'Je hart werkt harder']);
  });
  it('covers the whole run without a gap, whatever its length', () => {
    for (let n = 3; n <= 43; n++) {
      const s = stretches(run(Array.from({ length: n }, (_, i) => km(i, 330 + ((i * 7) % 11), 140))), 'easy', false);
      expect(s).toHaveLength(3);
      expect([s[0].startM, s[1].startM, s[2].startM, s[2].endM]).toEqual([0, s[0].endM, s[1].endM, n * 1000]);
    }
  });
  it('names a fast start, a slower end and a slower end uphill', () => {
    const fast = stretches(run([km(0, 300), km(1, 330), km(2, 330), km(3, 330), km(4, 350), km(5, 350)]), 'other', false);
    expect(fast[0].words).toBe('Snel van start');
    expect(fast[2].words).toBe('Het ging langzamer');
    const up = stretches(run([km(0, 330), km(1, 330), km(2, 330), km(3, 330), km(4, 350, undefined, { gainM: 30 }), km(5, 350, undefined, { gainM: 30 })]), 'other', false);
    expect(up[2].words).toBe('Langzamer, met klimmen');
  });
  it('splits a test on its best 5 km and repeats on the first and last one', () => {
    const test = buildRunDetail(fastStartTest(), { logKm: 6.6, logMinutes: 38, builtAt: '' })!;
    const s = stretches(test, 'test', false);
    expect(s.map((x) => x.words)).toEqual(['Inlopen', 'Beste 5 km', 'Uitlopen']);
    expect(s[1].paceSecKm).toBeCloseTo(test.bestFive!.sec / 5, 0);
    expect(stretches(repeats(6, 300, [370, 370, 370, 370, 370, 370]), 'blocks', true).map((x) => x.words)).toEqual(['Inlopen', '6 heuvels', 'Uitlopen']);
  });
  it('never makes a stretch of the short piece at the end', () => {
    const tail: RunKm = { ...km(3, 300), endM: 3110, distanceM: 110, sec: 33, partial: true };
    const s = stretches(run([km(0, 330), km(1, 330), km(2, 330), tail]), 'easy');
    expect(s[2]).toMatchObject({ label: 'km 3 tot 4', words: 'Je hield het vol' });
  });
  it('does not call the fastest kilometre calm because the heart rate still had to rise', () => {
    expect(stretches(run([km(0, 318, 125), km(1, 330, 140), km(2, 330, 140), km(3, 330, 140), km(4, 330, 140)]), 'easy')[0].words).toBe('Meteen op tempo');
  });
  it('takes the word about climbing from the count and the metres from the screen', () => {
    const at = (gain: number) => run([...Array.from({ length: 6 }, (_, i) => km(i, 330, undefined, { gainM: gain })), km(6, 352, undefined, { gainM: gain }), km(7, 352, undefined, { gainM: gain })]);
    const s = stretches(at(15), 'other', false, at(4));
    expect(s[2].words).toBe('Het ging langzamer');
    expect(s[2].gainM).toBeCloseTo(30, 5);
  });
  it('gives a warm-up and a cool-down their own pace, also inside a kilometre and past the last one', () => {
    const paceAt = (d: number) => (d < 600 ? 480 : d < 5600 ? 300 : 480);
    const distM = Array.from({ length: 151 }, (_, i) => (i * 5750) / 150);
    const line = { n: 151, distM, timeSec: distM, paceSecKm: distM.map(paceAt), hr: distM.map(() => 150), altitudeM: distM.map(() => null) };
    const kms = [km(0, 408), ...Array.from({ length: 4 }, (_, i) => km(i + 1, 300))];
    const best = { startM: 600, endM: 5600, startSec: 288, sec: 1500, kms: Array.from({ length: 5 }, (_, i) => km(i, 300, undefined, { startM: 600 + i * 1000, endM: 1600 + i * 1000 })) };
    const s = stretches(run(kms, { totalM: 5750, line, bestFive: best }), 'test');
    expect(s.map((x) => x.label)).toEqual(['600 m', '5 km in 25:00', '150 m']);
    expect(Math.abs((s[0].paceSecKm as number) - 480)).toBeLessThan(8);
    expect(Math.abs((s[2].paceSecKm as number) - 480)).toBeLessThan(25);
  });
  it('says no pace where the line has none', () => {
    const rd = repeats(4, 1000, [300, 300, 300, 300]);
    expect(stretches(rd, 'blocks')[0].paceSecKm).toBeDefined();
    const bare = { ...rd, line: { ...rd.line, paceSecKm: [null, null] } };
    expect(stretches(bare, 'blocks')[0].paceSecKm).toBeUndefined();
  });
  it('counts the blocks themselves and not the recovery between', () => {
    const s = stretches(repeats(4, 1000, [300, 300, 300, 300]), 'blocks');
    expect(s[1]).toMatchObject({ words: '4 blokken', label: '4,00 km' });
    expect(s[1].paceSecKm).toBeCloseTo(300, 5);
  });
  it('shows the time of the best 5 km at the top', () => {
    const test = buildRunDetail(fastStartTest(), { logKm: 6.6, logMinutes: 38, builtAt: '' })!;
    const best = stretches(test, 'test')[1];
    const cells = runReadout(test, { kind: 'piece', piece: best, label: 'dit stuk', timed: best.timed }, undefined);
    expect(cells.map((c) => c.key)).toContain('time');
    expect(cells.map((c) => c.key)).not.toContain('height');
    expect(runTiles(test, test, input({ kind: 'test' }))[0].facts[0].label).toBe('je beste 5 km');
  });
  it('stays away under three kilometres', () => {
    expect(stretches(run([km(0, 330), km(1, 330)]), 'easy', false)).toEqual([]);
  });
});

describe('repeats', () => {
  it('have no pace each when they are short', () => {
    const r = runRepeats(repeats(6, 200, [300, 310, 320, 330, 340, 400]))!;
    expect(r.spread).toBeUndefined();
    expect(r.fade).toBeUndefined();
  });
  it('are even within four percent, else they fade or vary', () => {
    expect(runRepeats(repeats(3, 1000, [300, 305, 303]))!.spread!.even).toBe(true);
    expect(runRepeats(repeats(3, 1000, [300, 305, 320]))!.fade).toBeDefined();
    const varied = runRepeats(repeats(3, 1000, [300, 330, 301]))!;
    expect(varied.spread!.even).toBe(false);
    expect(varied.fade).toBeUndefined();
  });
  it('read the drop from the recovery after each, and never a drop that was a rise', () => {
    expect(heartDrops(repeats(3, 1000, [300, 300, 300]))).toEqual([{ after: 1, beats: 25 }, { after: 2, beats: 25 }, { after: 3, beats: 25 }]);
    expect(heartDrops(repeats(3, 1000, [300, 300, 300], -4))).toEqual([]);
  });
});

describe('the tiles', () => {
  it('are pacing, heart and climbing for a run, and repeats with recovery for hills', () => {
    expect(keys(long)).toEqual(['split', 'heart', 'climb']);
    expect(keys(repeats(4, 1000, [300, 300, 300, 300]), { kind: 'blocks', hills: true })).toEqual(['reps', 'rest', 'climb']);
    expect(keys(long, { indoor: true })).toEqual(['split', 'heart']);
  });
  it('warn only when the heart rate really crept up or the pace fell', () => {
    const [split, heart] = runTiles(long, long, input());
    expect(split.warn).toBeFalsy();
    expect(heart).toMatchObject({ word: 'Liep op', warn: true });
    const even = run(Array.from({ length: 11 }, (_, i) => km(i, 487, 144)));
    expect(runTiles(even, even, input())[1]).toMatchObject({ word: 'Bleef in de pas', warn: false });
  });
  it('says the sentence of the verdict or the pattern that says the same, never both', () => {
    const fast = run([km(0, 300), km(1, 340), km(2, 345), km(3, 350), km(4, 352), km(5, 355)]);
    expect(runTiles(fast, fast, input({ kind: 'other' }))[0].lines).toHaveLength(1);
    const t = runTiles(fast, fast, input({ kind: 'other', patterns: runPatterns(fast, { kind: 'other' }) }))[0];
    expect(t.lines).toHaveLength(0);
    expect(t.patterns.map((p) => p.topic)).toContain('Tempo');
  });
  it('loses no pattern and no advice, also when the tile it belongs to is absent', () => {
    const patterns = runPatterns(long, { kind: 'long' });
    const advice = runAdvice(long, 'long')!;
    const wrong = run([km(0, 487), km(1, 487), km(2, 150), km(3, 487)]);
    for (const rd of [long, wrong]) {
      const tiles = runTiles(rd, rd, input({ patterns, advice }));
      expect(tiles.flatMap((t) => t.patterns)).toHaveLength(patterns.length);
      expect(tiles.flatMap((t) => t.advice)).toEqual(advice.lines);
    }
    expect(runTiles(long, long, input({ patterns, advice })).find((t) => t.key === 'heart')!.advice).toHaveLength(1);
  });
  it('judges no pace, spread or heart rate of a run that was measured wrong', () => {
    const wrong = run([km(0, 487, 140), km(1, 487, 140), km(2, 150, 140), km(3, 487, 140)]);
    expect(keys(wrong)).toEqual(['climb']);
  });
  it('calls it no rising heart rate when only the pace went down', () => {
    const slower = run([...Array.from({ length: 7 }, (_, i) => km(i, 330, 150)), ...Array.from({ length: 5 }, (_, i) => km(i + 7, 350, 148))]);
    const heart = runTiles(slower, slower, input({ kind: 'easy' })).find((t) => t.key === 'heart')!;
    expect(heart.warn).toBe(false);
    expect(heart.word).toMatch(/^Gemiddeld 1\d\d$/);
    expect(runPatterns(slower, { kind: 'easy' }).some((p) => p.topic === 'Hartslag')).toBe(false);
    expect(runAdvice(slower, 'easy')).toBeUndefined();
  });
  it('claims the same pace only when the pace was the same', () => {
    const at = (sec: number, hr: number) => run([...Array.from({ length: 7 }, (_, i) => km(i, 330, 150)), ...Array.from({ length: 5 }, (_, i) => km(i + 7, sec, hr))]);
    const heart = (rd: RunDetail) => runTiles(rd, rd, input({ kind: 'easy' })).find((t) => t.key === 'heart')!;
    const said = (rd: RunDetail) => runPatterns(rd, { kind: 'easy' }).find((p) => p.topic === 'Hartslag')!.text;
    expect(heart(at(330, 164)).note).toMatch(/bij hetzelfde tempo$/);
    expect(said(at(330, 164))).toContain('tempo ongeveer gelijk');
    expect(heart(at(350, 154))).toMatchObject({ word: 'Liep op' });
    expect(heart(at(350, 154)).note).toMatch(/hoger in de tweede helft$/);
    expect(said(at(350, 154))).not.toContain('gelijk');
  });
  it('leaves out a word about climbing that does not fit the metres beside it', () => {
    const at = (gain: number) => run(Array.from({ length: 10 }, (_, i) => km(i, 330, undefined, { gainM: gain })));
    expect(runTiles(at(15), at(4), input()).find((t) => t.key === 'climb')).toMatchObject({ word: '150 m omhoog' });
    expect(runTiles(at(15), at(4), input()).find((t) => t.key === 'climb')!.note).toBeUndefined();
  });
  it('keeps patterns and advice of a run without any other tile', () => {
    const flat = (i: number, sec: number) => km(i, sec, undefined, { gainM: undefined, lossM: undefined });
    const odd = run([flat(0, 330), flat(1, 150), flat(2, 330), flat(3, 330)]);
    const patterns = runPatterns(long, { kind: 'long' });
    expect(runTiles(odd, odd, input({ kind: 'race', patterns }))).toMatchObject([{ key: 'noticed', patterns }]);
    expect(runTiles(odd, odd, input({ kind: 'race', patterns: [] }))).toEqual([]);
  });
  it('invents no halves for one kilometre', () => {
    const heart = runTiles(run([km(0, 330, 150)]), run([km(0, 330, 150)]), input({ kind: 'easy' })).find((t) => t.key === 'heart')!;
    expect(heart.note).toBeUndefined();
    expect(heart.facts.map((f) => f.label)).toEqual(['hoogst']);
  });
  it('does not judge the start of hills without laps', () => {
    const rd = run([km(0, 300), km(1, 345), km(2, 345), km(3, 345), km(4, 345)]);
    expect(keys(rd, { kind: 'blocks', hills: true })).toEqual(['climb']);
  });
  it('a climb on a hill training is no news', () => {
    const rd = run([km(0, 330), km(1, 400, undefined, { gainM: 40 }), km(2, 330), km(3, 330)]);
    expect(runPatterns(rd, { kind: 'other' }).some((p) => p.topic === 'Terrein')).toBe(true);
    expect(runPatterns(rd, { kind: 'blocks', hills: true }).some((p) => p.topic === 'Terrein')).toBe(false);
  });
});
