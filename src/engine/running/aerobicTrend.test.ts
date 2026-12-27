import { describe, it, expect } from 'vitest';
import { aerobicTrend, bandPhrase, formatPace, leftOutNotes, progressMoment, tempoPiecesOn, trendHeadline, trendVerdict, celebratedChange, zone2Criteria, type AerobicTrend } from './aerobicTrend';
import { zoneBpm } from '../body/heartRateZones';
import { restoreManual } from '../integrations/watchAlign';
import type { Zone2Piece } from '../../models/zone2Pieces';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SessionLog } from '../../models/training';

const { templates, program } = buildDefaultProgramData();
const run = (id: string, templateId: string, date: string, km: number, minutes: number, bpm: number, climb = 0): SessionLog => ({
  id, templateId, type: templates.find((t) => t.id === templateId)!.type, completedDate: date, completedAt: `${date}T17:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual', sport: 'running',
  // Only road runs count; where a run was has its own tests below.
  groundAnswer: 'road',
  cardioData: { durationMinutes: minutes, distanceKm: km, avgHeartRate: bpm, elevationGainM: climb, source: 'manual' },
});
const hr = { lthr: 168 }; // zone 2: 136-150, reference 143

describe('aerobicTrend', () => {
  it('shows pace at zone 2 per week, and with four runs only a first estimate', () => {
    const logs = [
      run('a', 'tpl_easy_run', '2026-09-15', 5, 42.5, 143), // 8:30
      run('b', 'tpl_long_run', '2026-09-20', 8, 68, 143), // 8:30
      run('c', 'tpl_easy_run', '2026-10-13', 5, 40, 143), // 8:00
      run('d', 'tpl_long_run', '2026-10-18', 8, 64, 143), // 8:00
    ];
    const t = aerobicTrend(logs, templates, program, hr, '2026-10-19');
    expect(t.referenceHr).toBe(143);
    expect(t.points.map((p) => formatPace(p.paceSec))).toEqual(['8:30', '8:00']);
    expect(t.statement?.kind).toBe('eerste-schatting');
    expect(t.changeSec).toBeUndefined();
    expect(trendVerdict(t)).toMatch(/^Eerste schatting: rond 8:\d\d per km bij 143 slagen\./);
  });

  it('leaves out runs outside zone 2, hilly runs and hard sessions', () => {
    const logs = [
      run('low', 'tpl_long_run', '2026-10-12', 7.5, 64, 128), // a little under zone 2: counts
      run('tempo', 'tpl_easy_run', '2026-10-16', 5, 30, 159), // above zone 2: no easy run
      run('hilly', 'tpl_easy_run', '2026-10-13', 5, 40, 141, 200),
      run('hills', 'tpl_hill_intervals', '2026-10-14', 5, 40, 141),
      run('ok', 'tpl_easy_run', '2026-10-15', 5, 40, 141),
    ];
    const t = aerobicTrend(logs, templates, program, hr, '2026-10-19');
    expect(t.runs).toBe(2);
    expect(t.outsideZone).toBe(1);
  });

  it('corrects for a few beats higher or lower', () => {
    const same = aerobicTrend([run('a', 'tpl_easy_run', '2026-10-13', 5, 40, 143)], templates, program, hr, '2026-10-19').points[0].paceSec;
    const lowerHr = aerobicTrend([run('a', 'tpl_easy_run', '2026-10-13', 5, 40, 136)], templates, program, hr, '2026-10-19').points[0].paceSec;
    expect(lowerHr).toBeLessThan(same);
  });
});

describe('aerobicTrend: flat pace and climb', () => {
  // Made up: 8.84 km in 80 minutes, 133 m of climb on the watch (15.04 m per km).
  const hilly = (over: Partial<SessionLog> = {}, withDetail = true, gapFactor = 0.95): SessionLog => {
    const base = run('h', 'tpl_long_run', '2026-10-18', 8.84, 80, 143, 133);
    const kms = Array.from({ length: 9 }, (_, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: i < 8 ? 1000 : 840, sec: 540, paceSecKm: 543, gapSecKm: 543 * gapFactor, gainM: 15 }));
    return { ...base, ...(withDetail ? { externalId: 'intervals.icu:h', runDetail: { version: 1 as const, wholeKm: 8.84, wholeMinutes: 80, builtAt: '', totalM: 8840, movingSec: 4800, pauseSec: 0, kms, line: { n: 0, distM: [], timeSec: [], paceSecKm: [], hr: [], altitudeM: [] } } } : {}), ...over };
  };
  const pace = (l: SessionLog) => aerobicTrend([l], templates, program, hr, '2026-10-19');

  it('leaves out a run just above 15 m per km without run in detail', () => {
    expect(pace(hilly({}, false)).runs).toBe(0);
  });

  it('counts the same run with the flat pace per km', () => {
    // Shown among the hill runs, so not in the line.
    const t = pace(hilly());
    expect(t.runs).toBe(0);
    expect(t.measurements[0]).toMatchObject({ ground: 'hills', climbM: 133 });
    const plain = pace(run('p', 'tpl_long_run', '2026-10-18', 8.84, 80, 143, 0));
    expect(t.measurements[0].paceSec / plain.points[0].paceSec).toBeCloseTo(0.95, 2);
  });

  it('calculates with the normal pace if no km has a corrected pace (no elevation data)', () => {
    const l = hilly();
    l.runDetail!.kms = l.runDetail!.kms.map(({ gapSecKm: _g, gainM: _m, ...k }) => k);
    l.cardioData!.elevationGainM = 0;
    const t = pace(l);
    const plain = pace(run('p', 'tpl_long_run', '2026-10-18', 8.84, 80, 143, 0));
    expect(t.points[0].paceSec).toBeCloseTo(plain.points[0].paceSec, 5);
  });

  it('takes its own sum if the watch cannot be trusted', () => {
    // The watch says 133 m, the own count 20 m: far outside the margin, so the own 2 m per km counts.
    const l = hilly();
    l.detail = { version: 1, source: 'import', sliceCount: 0, slices: [], stretches: [], movingSec: 4800, quality: { heartRateCoveragePct: 100, gainAgreementPct: 15 } };
    l.cardioData!.elevationGainM = 400; // The watch says 45 m per km: out without an own count.
    l.runDetail!.kms = l.runDetail!.kms.map((k) => ({ ...k, gainM: 2 }));
    expect(pace(l).runs).toBe(1);
    // Without that disagreement the watch holds.
    l.detail.quality.gainAgreementPct = 100;
    expect(pace(l).runs).toBe(0);
  });

  it('without run in detail with a deviating watch the climb of the watch stays', () => {
    const l = hilly({}, false);
    l.detail = { version: 1, source: 'import', sliceCount: 0, slices: [], stretches: [], movingSec: 4800, quality: { heartRateCoveragePct: 100, gainAgreementPct: 15 } };
    expect(pace(l).runs).toBe(0);
  });

  // The floor of 20 m in climbPerKm, and a run without a watch number.
  const short = (watch: number | undefined, ownPerKm: number, profileGain?: number): SessionLog => {
    const base = run('s', 'tpl_easy_run', '2026-10-18', 3, 27, 143, watch ?? 0);
    if (watch === undefined) delete base.cardioData!.elevationGainM;
    const kms = Array.from({ length: 3 }, (_, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: 540, paceSecKm: 540, gainM: ownPerKm }));
    return {
      ...base,
      // A run in detail only comes with an activity of a source.
      externalId: 'intervals.icu:s',
      runDetail: { version: 1 as const, wholeKm: 3, wholeMinutes: 27, builtAt: '', totalM: 3000, movingSec: 1620, pauseSec: 0, kms, line: { n: 0, distM: [], timeSec: [], paceSecKm: [], hr: [], altitudeM: [] } },
      ...(profileGain !== undefined && watch
        ? { detail: { version: 1 as const, source: 'import' as const, sliceCount: 1, slices: [{ sec: 1620, distanceM: 3000, gainM: profileGain, lossM: profileGain }], stretches: [], movingSec: 1620, quality: { heartRateCoveragePct: 100, gainAgreementPct: Math.round((profileGain / watch) * 100) } } }
        : {}),
    };
  };

  it('flat: an own count well above the watch but less than 20 m apart keeps the watch', () => {
    // Watch 31 m (10 m per km), own count 50 m (161%, 19 m apart): the watch holds and the run counts.
    expect(pace(short(31, 17, 50)).measurements).toHaveLength(1);
    // 20 m or more apart: the own count of 17 m per km, too hilly.
    expect(pace(short(30, 17, 51)).measurements).toHaveLength(0);
  });

  it('without a number from the watch the own climb counts, not zero', () => {
    expect(pace(short(undefined, 17)).runs).toBe(0);
    expect(pace(short(undefined, 3)).runs).toBe(1);
  });

  it('own numbers put back: the climb you typed, not the sum of the source', () => {
    const back = (l: SessionLog): SessionLog => ({ ...l, externalId: undefined });
    // Typed 60 m (20 per km) is too hilly, whatever the flat count of the source says.
    expect(pace(short(60, 3, 9)).runs).toBe(1);
    expect(pace(back(short(60, 3, 9))).runs).toBe(0);
    expect(pace(back(short(undefined, 17))).runs).toBe(1);
  });

  it('ignores a run in detail that belongs to other totals', () => {
    const l = hilly();
    l.runDetail!.wholeKm = 9.5;
    expect(pace(l).runs).toBe(0);
  });
});

describe('aerobicTrend: steady pieces', () => {
  const TODAY = '2026-10-19';
  // Ten easy runs, six days apart, the last today, oldest first.
  const DATES = ['2026-08-26', '2026-09-01', '2026-09-07', '2026-09-13', '2026-09-19', '2026-09-25', '2026-10-01', '2026-10-07', '2026-10-13', '2026-10-19'];
  const piece = (over: Partial<Zone2Piece> = {}): Zone2Piece => ({ from: 'stream', startSec: 700, endSec: 1900, sec: 1200, distanceM: 3600, hr: 143, paceSecKm: 333, flat: true, gradePct: 0, ...over });
  const pieceRun = (id: string, date: string, pieces: Zone2Piece[], o: { templateId?: string; feelsC?: number } = {}): SessionLog => {
    // Pieces only come with an activity of a source.
    const l: SessionLog = { ...run(id, o.templateId ?? 'tpl_easy_run', date, 8, 48, 141), externalId: `intervals.icu:${id}` };
    l.zone2Pieces = { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', pieces };
    if (o.feelsC !== undefined) l.detail = { version: 1, source: 'import', sliceCount: 0, slices: [], stretches: [], movingSec: 2880, quality: { heartRateCoveragePct: 100 }, conditions: { source: 'lookup', feelsC: o.feelsC } };
    return l;
  };
  const series = (from: number, to: number, wobble = 0) => DATES.map((d, i) => pieceRun(`s${i}`, d, [piece({ paceSecKm: from + ((to - from) * i) / (DATES.length - 1) + (i % 2 ? wobble : -wobble) })]));
  const trend = (logs: SessionLog[]) => aerobicTrend(logs, templates, program, hr, TODAY);

  it('counts a run with pieces, also an interval training, but no test', () => {
    const t = trend([pieceRun('i', '2026-10-15', [piece()], { templateId: 'tpl_hill_intervals' }), pieceRun('t', '2026-10-16', [piece()], { templateId: 'tpl_test_run' })]);
    expect(t.runs).toBe(1);
    expect(t.measurements[0]).toMatchObject({ logId: 'i', from: 'stream', pieces: 1, minutes: 20, weight: 20 });
  });

  it('one measurement per run, weighted by minutes with a cap of 30', () => {
    const t = trend([pieceRun('a', '2026-10-15', [piece(), piece({ startSec: 2000, endSec: 3500, sec: 1500, paceSecKm: 339 })])]);
    expect(t.measurements).toHaveLength(1);
    expect(t.measurements[0].pieces).toBe(2);
    expect(t.measurements[0].weight).toBe(30);
    expect(t.measurements[0].paceSec).toBeCloseTo((333 * 1200 + 339 * 1500) / 2700, 5);
  });

  it('leaves out a piece above zone 2 and then counts the run as outside zone 2', () => {
    const t = trend([pieceRun('a', '2026-10-15', [piece({ hr: 161 })])]);
    expect(t.runs).toBe(0);
    expect(t.outsideZone).toBe(1);
  });

  it('own numbers put back: your pace and heart rate, never the pieces or kilometres of the source', () => {
    const synced = { ...pieceRun('a', '2026-10-15', [piece({ paceSecKm: 300 })]), externalId: 'intervals.icu:a' };
    const kms = Array.from({ length: 8 }, (_, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: 300, paceSecKm: 300, hrAvg: 141 }));
    synced.runDetail = { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', totalM: 8000, movingSec: 2400, pauseSec: 0, kms, line: { n: 0, distM: [], timeSec: [], paceSecKm: [], hr: [], altitudeM: [] } } as SessionLog['runDetail'];
    expect(trend([synced]).measurements[0].from).toBe('stream');
    const back = restoreManual({ ...synced, manualMeasured: { at: '', block: 'cardioData', values: { avgHeartRate: 138 } } });
    const typed = trend([back]).measurements[0];
    // The totals still fit those of the source, so staleness does not catch it. The same outcome as without a source.
    const plain = run('a', 'tpl_easy_run', '2026-10-15', 8, 48, 138);
    expect(typed).toEqual(trend([plain]).measurements[0]);
    expect(typed.from).toBe('whole');
    // The weather of that day was true, whoever measured the run.
    const hot: SessionLog = { ...back, detail: pieceRun('w', '2026-10-15', [], { feelsC: 34 }).detail };
    expect(trend([hot]).leftOut).toEqual([{ logId: 'a', date: '2026-10-15', reason: 'warm' }]);
    // Without a heart rate of your own there is nothing to measure.
    delete back.cardioData!.avgHeartRate;
    expect(trend([back]).leftOut).toEqual([{ logId: 'a', date: '2026-10-15', reason: 'noHeartRate' }]);
  });

  it('a run without a steady piece (too short, only hills) gives no measurement and does not fall back on the whole run', () => {
    const t = trend([pieceRun('a', '2026-10-15', [])]);
    expect(t.runs).toBe(0);
    expect(t.measurements).toEqual([]);
  });

  it('an easy run without a steady piece counts for half with its kilometres after ten minutes, a hard session does not', () => {
    const km = (i: number, over: object = {}) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: 360, paceSecKm: 360, hrAvg: 141, ...over });
    // The first two kilometres start within ten minutes, the fifth has a long stop.
    const kms = [km(0, { hrAvg: 120 }), km(1, { hrAvg: 135 }), km(2), km(3, { pauseSec: 30 }), km(4, { pauseSec: 200, hrAvg: 110 }), km(5), km(6)];
    const withKms = (id: string, templateId: string, over: object[] = kms): SessionLog => {
      const l = pieceRun(id, '2026-10-15', [], { templateId });
      l.runDetail = { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', totalM: 8000, movingSec: 2880, pauseSec: 0, kms: over, line: { n: 0, distM: [], timeSec: [], paceSecKm: [], hr: [], altitudeM: [] } } as SessionLog['runDetail'];
      return l;
    };
    const t = trend([withKms('easy', 'tpl_easy_run')]);
    expect(t.measurements[0]).toMatchObject({ from: 'rest', minutes: 24, weight: 12, pieces: 0 });
    expect(trend([withKms('hills', 'tpl_hill_intervals')]).leftOut).toEqual([{ logId: 'hills', date: '2026-10-15', reason: 'hard' }]);
    expect(trend([withKms('short', 'tpl_easy_run', kms.slice(0, 5))]).leftOut[0].reason).toBe('unsteady');
    expect(trend([withKms('fast', 'tpl_easy_run', kms.map((k) => ({ ...k, hrAvg: 159 })))]).leftOut[0].reason).toBe('outsideZone');
  });

  it('names the true reason for a run outside the plan, a run with walking and a short run with a late hard stretch', () => {
    const kms = Array.from({ length: 8 }, (_, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: 360, paceSecKm: 360, hrAvg: 141 }));
    const above = zoneBpm(3, hr)![1] + 5;
    const reasonOf = (templateId: string, count: number, hardFrom?: number) => {
      const l = { ...pieceRun('x', '2026-10-15', []), templateId };
      const timeSec = hardFrom === undefined ? [] : Array.from({ length: 100 }, (_, k) => k * 30);
      l.runDetail = { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', totalM: 8000, movingSec: 2880, pauseSec: 0, kms: kms.slice(0, count), line: { n: timeSec.length, distM: timeSec.map((s) => s * 3), timeSec, paceSecKm: timeSec.map(() => 360), hr: timeSec.map((s) => (s >= hardFrom! && s <= hardFrom! + 200 ? above : 141)), altitudeM: timeSec.map(() => null) } } as SessionLog['runDetail'];
      return trend([l]).leftOut[0]?.reason;
    };
    expect(reasonOf('own-run', 8)).toBe('unplanned');
    expect(reasonOf('tpl_walk_jog', 8)).toBe('walking');
    expect(reasonOf('tpl_easy_run', 3, 900)).toBe('unsteady');
    expect(reasonOf('tpl_easy_run', 5, 700)).toBe('afterHard');
  });

  it('gives every run that does not count one reason, newest first', () => {
    const noHr = pieceRun('nohr', '2026-10-12', []);
    delete noHr.zone2Pieces;
    noHr.cardioData!.avgHeartRate = undefined;
    const logs = [pieceRun('test', '2026-10-10', [piece()], { templateId: 'tpl_test_run' }), pieceRun('zone', '2026-10-11', [piece({ hr: 161 })]), noHr, pieceRun('warm', '2026-10-13', [piece()], { feelsC: 30 }), pieceRun('off', '2026-10-14', [piece()]), pieceRun('ok', '2026-10-15', [piece()])];
    const t = aerobicTrend(logs, templates, program, hr, TODAY, new Set(['off']));
    expect(t.leftOut.map((r) => [r.logId, r.reason])).toEqual([['off', 'excluded'], ['warm', 'warm'], ['nohr', 'noHeartRate'], ['zone', 'outsideZone'], ['test', 'test']]);
    expect(t.runs + t.leftOut.length).toBe(logs.length);
  });

  it('counts nothing more after a hard repeat above zone 3', () => {
    const l = pieceRun('a', '2026-10-15', [piece({ startSec: 700, endSec: 1100, sec: 900 }), piece({ startSec: 1800, endSec: 2400, sec: 900 })], { templateId: 'tpl_hill_intervals' });
    const above = zoneBpm(3, hr)![1] + 5;
    const timeSec = Array.from({ length: 100 }, (_, k) => k * 30);
    l.runDetail = { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', totalM: 8000, movingSec: 2880, pauseSec: 0, kms: [], line: { n: 100, distM: timeSec.map((t) => t * 3), timeSec, paceSecKm: timeSec.map(() => 333), hr: timeSec.map((t) => (t >= 1200 && t <= 1400 ? above : 141)), altitudeM: timeSec.map(() => null) } };
    const t = trend([l]);
    expect(t.measurements[0].pieces).toBe(1);
  });

  // Made-up heart line of one sample per 30 s; `hard` are [from, to] seconds above zone 3.
  // Every piece weighs 15 minutes, so that the minimum per run stays out of these tests.
  // `at` sets single readings afterwards: 'limit' is the top of zone 3, null is a dropout.
  const hardRun = (hard: [number, number][], starts: number[], at: Record<number, 'limit' | null> = {}) => {
    const l = pieceRun('a', '2026-10-15', starts.map((startSec) => piece({ startSec, endSec: startSec + 300, sec: 900 })));
    const above = zoneBpm(3, hr)![1] + 5;
    const timeSec = Array.from({ length: 101 }, (_, k) => k * 30);
    l.runDetail = { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', totalM: 8000, movingSec: 2880, pauseSec: 0, kms: [], line: { n: 101, distM: timeSec.map((t) => t * 3), timeSec, paceSecKm: timeSec.map(() => 333), hr: timeSec.map((t) => (hard.some(([a, b]) => t >= a && t <= b) ? above : 141)), altitudeM: timeSec.map(() => null) } };
    const { line } = l.runDetail;
    line.hr = line.hr.map((h, k) => (timeSec[k] in at ? (at[timeSec[k]] === null ? null : above - 5) : h));
    return l;
  };
  const piecesLeft = (hard: [number, number][], starts: number[], at?: Record<number, 'limit' | null>) => trend([hardRun(hard, starts, at)]).measurements[0]?.pieces ?? 0;

  it('one short hard stretch only blocks itself and the 10 minutes after it', () => {
    // 4 minutes hard from minute 10, stable pieces from minute 26.
    expect(piecesLeft([[600, 840]], [1560, 2100])).toBe(2);
    // Inside the recovery it does not count, from exactly 10 minutes after it does.
    expect(piecesLeft([[600, 840]], [1410])).toBe(0);
    expect(piecesLeft([[600, 840]], [1440])).toBe(1);
    // Exactly 6 minutes is still short.
    expect(piecesLeft([[600, 960]], [1560])).toBe(1);
  });

  it('a longer or a second hard stretch blocks everything from the first', () => {
    expect(piecesLeft([[600, 990]], [1800])).toBe(0);
    // Four repeats: nothing after the first counts, also not after a long rest.
    expect(piecesLeft([[900, 1080], [1260, 1440], [1620, 1800], [1980, 2160]], [600, 2580])).toBe(1);
    expect(piecesLeft([[600, 840], [2400, 2580]], [300, 1560])).toBe(1);
  });

  it('one loose reading above zone 3 elsewhere does not matter, more than one does', () => {
    expect(piecesLeft([[600, 840], [1800, 1800]], [1560, 2100])).toBe(2);
    expect(piecesLeft([[600, 840], [1800, 1920]], [1560, 2100])).toBe(0);
  });

  it('a hard block in parts is still a hard block', () => {
    const every = (from: number, to: number, step: number, v: 'limit' | null) =>
      Object.fromEntries(Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, k) => [from + k * step, v]));
    // 20 minutes hard, and the same with one reading at the limit every 2 minutes from minute 14.
    expect(piecesLeft([[600, 1800]], [2430])).toBe(0);
    expect(piecesLeft([[600, 1800]], [2430], every(840, 1800, 120, 'limit'))).toBe(0);
    expect(piecesLeft([[600, 1800]], [2430], every(840, 1800, 120, null))).toBe(0);
    // The strap is silent from minute 14 to 30.
    expect(piecesLeft([[600, 1800]], [2430], every(840, 1800, 30, null))).toBe(0);
    // One repeat of 2:30 and five of 2:00, in either order.
    const repeats: [number, number][] = [240, 480, 720, 960, 1200].map((s) => [600 + s, 720 + s]);
    expect(piecesLeft([[600, 750], ...repeats], [2580])).toBe(0);
    expect(piecesLeft([[600, 720], [840, 960], [1080, 1230]], [2580])).toBe(0);
    // One wobble inside the short stretch itself changes nothing.
    expect(piecesLeft([[600, 840]], [1560], { 780: 'limit' })).toBe(1);
  });

  describe('why a run is left out', () => {
    const reasons = (logs: SessionLog[]) => {
      const { runs, outsideZone, afterHard } = trend(logs);
      return { runs, outsideZone, afterHard };
    };
    const LONG_HARD: [number, number][] = [[600, 990]];
    // hardRun with its own id and a heart rate per piece.
    const hardWith = (id: string, starts: number[], hrs: number[]): SessionLog => {
      const l = { ...hardRun(LONG_HARD, starts), id };
      l.zone2Pieces!.pieces.forEach((p, i) => { p.hr = hrs[i]; });
      return l;
    };

    it('a piece in zone 2 after a long hard stretch is not called too far from zone 2', () => {
      expect(reasons([hardWith('h', [1800], [143])])).toEqual({ runs: 0, outsideZone: 0, afterHard: 1 });
    });

    it('a run outside zone 2 stays that, also when it lies after the hard stretch', () => {
      expect(reasons([pieceRun('o', '2026-10-15', [piece({ hr: 161 })])])).toEqual({ runs: 0, outsideZone: 1, afterHard: 0 });
      expect(reasons([hardWith('b', [1800], [161])])).toEqual({ runs: 0, outsideZone: 1, afterHard: 0 });
    });

    it('a run with both reasons counts once', () => {
      // Free but above zone 2 before the hard stretch, in zone 2 but blocked after it.
      expect(reasons([hardWith('both', [300, 1800], [161, 143])])).toEqual({ runs: 0, outsideZone: 0, afterHard: 1 });
    });

    it('a free piece in zone 2 lets the run count, without a reason', () => {
      expect(reasons([hardWith('free', [300, 1800], [143, 143])])).toEqual({ runs: 1, outsideZone: 0, afterHard: 0 });
    });

    it('the runs that count and the reasons add up to all runs with pieces', () => {
      const logs = [
        hardWith('h', [1800], [143]),
        hardWith('b', [1800], [161]),
        hardWith('both', [300, 1800], [161, 143]),
        hardWith('free', [300, 1800], [143, 143]),
        pieceRun('o', '2026-10-15', [piece({ hr: 161 })]),
        pieceRun('ok', '2026-10-15', [piece()]),
      ];
      const r = reasons(logs);
      expect(r).toEqual({ runs: 2, outsideZone: 2, afterHard: 2 });
      expect(r.runs + r.outsideZone + r.afterHard).toBe(logs.length);
    });

    it('each reason has its own sentence, for one and for more runs', () => {
      expect(leftOutNotes({ outsideZone: 0, afterHard: 0 })).toEqual([]);
      expect(leftOutNotes({ outsideZone: 1, afterHard: 1 })).toEqual([
        '1 loop lag te ver van zone 2 en telt niet mee.',
        '1 loop telt niet mee: na een hard stuk zegt je hartslag te weinig.',
      ]);
      expect(leftOutNotes({ outsideZone: 2, afterHard: 3 })).toEqual([
        '2 lopen lagen te ver van zone 2 en tellen niet mee.',
        '3 lopen tellen niet mee: na een hard stuk zegt je hartslag te weinig.',
      ]);
    });
  });

  it('heat: up to 25 degrees a small correction, above that the run does not count', () => {
    const cool = trend([pieceRun('a', '2026-10-15', [piece()])]).measurements[0];
    const mild = trend([pieceRun('a', '2026-10-15', [piece()], { feelsC: 22 })]).measurements[0];
    expect(mild.paceSec).toBeLessThan(cool.paceSec);
    expect(mild).toMatchObject({ counts: true, warmthC: 22 });
    const hot = trend([pieceRun('a', '2026-10-15', [piece()], { feelsC: 27 })]);
    expect(hot.measurements[0]).toMatchObject({ counts: false, warm: true });
    expect(hot.runs).toBe(0);
    expect(hot.points).toEqual([]);
  });

  it('without a series roughly from the kilometres with heart rate', () => {
    const l: SessionLog = { ...run('k', 'tpl_easy_run', '2026-10-15', 8, 48, 141), externalId: 'intervals.icu:k' };
    const kms = Array.from({ length: 8 }, (_, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: 360, paceSecKm: 360, hrAvg: 141, gainM: 0, lossM: 0 }));
    l.runDetail = { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', totalM: 8000, movingSec: 2880, pauseSec: 0, kms, line: { n: 0, distM: [], timeSec: [], paceSecKm: [], hr: [], altitudeM: [] } };
    const t = trend([l]);
    expect(t.measurements[0]).toMatchObject({ from: 'km', pieces: 1 });
  });

  it('pieces that belong to other totals do not count: then the old path', () => {
    const l = pieceRun('a', '2026-10-15', [piece()]);
    l.zone2Pieces!.wholeKm = 9;
    expect(trend([l]).measurements[0].from).toBe('whole');
  });

  it('fewer than 6 runs, or 9 runs within 3 weeks: first estimate', () => {
    expect(trend(series(360, 330).slice(-5)).statement?.kind).toBe('eerste-schatting');
    const close = Array.from({ length: 9 }, (_, i) => pieceRun(`c${i}`, `2026-10-${String(1 + 2 * i).padStart(2, '0')}`, [piece()]));
    expect(trend(close).statement?.kind).toBe('eerste-schatting');
  });

  it('faster with a band, rounded to 5 seconds; text and line from the same function', () => {
    const t = trend(series(360, 330));
    const s = t.statement!;
    if (s.kind !== 'uitspraak') throw new Error('verwacht een uitspraak');
    expect(s.verdict).toBe('sneller');
    expect(Math.abs(s.roundedLow % 5)).toBe(0);
    expect(Math.abs(s.roundedHigh % 5)).toBe(0);
    expect(s.roundedHigh).toBeLessThan(0);
    expect(t.recentSec).toBe(s.line.toSec);
    expect(t.changeSec).toBe(s.changeSec);
    expect(t.recentSec! - t.earlierSec!).toBeCloseTo(s.changeSec, 9);
    const text = trendVerdict(t)!;
    expect(text).toContain(`${-s.roundedHigh} tot ${-s.roundedLow} seconden sneller per km`);
    expect(progressMoment(t, undefined, TODAY)).toContain(`ongeveer ${-s.roundedHigh} tot ${-s.roundedLow} seconden sneller per km`);
  });

  it('band across zero: no clear change yet, no celebration', () => {
    const t = trend(series(333, 333));
    const s = t.statement!;
    if (s.kind !== 'uitspraak') throw new Error('verwacht een uitspraak');
    expect(s.verdict).toBe('geen-duidelijke-verandering');
    expect(s.lowSec).toBeLessThan(0);
    expect(s.highSec).toBeGreaterThan(0);
    expect(trendVerdict(t)).toMatch(/^Nog geen duidelijke verandering/);
    expect(progressMoment(t, undefined, TODAY)).toBeUndefined();
  });

  it('too much difference between the runs: no statement about faster or slower', () => {
    const t = trend(series(360, 330, 40));
    expect(t.statement).toMatchObject({ kind: 'uitspraak', verdict: 'te-veel-verschil' });
    expect(trendVerdict(t)).toMatch(/^Nog te veel verschil/);
    expect(progressMoment(t, undefined, TODAY)).toBeUndefined();
  });
});

describe('progressMoment: hearing about it', () => {
  const trend = (lowSec: number, highSec: number): Pick<AerobicTrend, 'statement'> => ({
    statement: { kind: 'uitspraak', runs: 10, changeSec: (lowSec + highSec) / 2, lowSec, highSec, verdict: highSec < 0 ? 'sneller' : lowSec > 0 ? 'langzamer' : 'geen-duidelijke-verandering', roundedLow: Math.round(lowSec / 5) * 5, roundedHigh: Math.round(highSec / 5) * 5, line: { fromDate: '', toDate: '', fromSec: 0, toSec: 0 } },
  });

  it('reads the side of the band closest to zero and says it is a trend', () => {
    const msg = progressMoment(trend(-19, -11), undefined, '2026-12-01')!;
    expect(msg).toContain('ongeveer 10 tot 20 seconden sneller per km');
    expect(msg).toContain('de trend over weken');
    expect(celebratedChange(trend(-19, -11))).toBe(-11);
    // The middle is 8 seconds faster but the side nearest zero only 3: not yet.
    expect(progressMoment(trend(-13, -3), undefined, '2026-12-01')).toBeUndefined();
    expect(progressMoment(trend(2, 10), undefined, '2026-12-01')).toBeUndefined();
    expect(progressMoment({ statement: { kind: 'eerste-schatting', paceSec: 330, runs: 4 } }, undefined, '2026-12-01')).toBeUndefined();
  });

  it('not again within two weeks, and only when it got better again', () => {
    const last = { date: '2026-12-01', changeSec: -12 };
    expect(progressMoment(trend(-28, -20), last, '2026-12-10')).toBeUndefined();
    expect(progressMoment(trend(-21, -13), last, '2026-12-20')).toBeUndefined();
    expect(progressMoment(trend(-24, -16), last, '2026-12-20')).toBeDefined();
  });
});

describe('one way of saying the band', () => {
  it('phrases every rounded band in one way, also the edge cases', () => {
    expect(bandPhrase({ roundedLow: -20, roundedHigh: -10 })).toBe('ongeveer 10 tot 20 seconden sneller');
    expect(bandPhrase({ roundedLow: -10, roundedHigh: 0 })).toBe('tot ongeveer 10 seconden sneller');
    expect(bandPhrase({ roundedLow: 0, roundedHigh: 5 })).toBe('tot ongeveer 5 seconden langzamer');
    expect(bandPhrase({ roundedLow: 0, roundedHigh: 0 })).toBe('gelijk');
    expect(bandPhrase({ roundedLow: -10, roundedHigh: -10 })).toBe('ongeveer 10 seconden sneller');
    expect(bandPhrase({ roundedLow: -5, roundedHigh: 10 })).toBe('tussen 5 seconden sneller en 10 seconden langzamer');
  });
});

describe('the setting Tempo uit stabiele stukken', () => {
  const piece: Zone2Piece = { from: 'stream', startSec: 700, endSec: 1900, sec: 1200, distanceM: 3600, hr: 143, paceSecKm: 333, flat: true, gradePct: 0 };
  const withPieces = (id: string, templateId: string) => {
    const l: SessionLog = { ...run(id, templateId, '2026-10-15', 8, 48, 141), externalId: `intervals.icu:${id}` };
    l.zone2Pieces = { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', pieces: [piece] };
    return l;
  };

  it('off: every run takes the old path, an interval training then does not count', () => {
    const logs = [withPieces('e', 'tpl_easy_run'), withPieces('i', 'tpl_hill_intervals')];
    const on = aerobicTrend(logs, templates, program, hr, '2026-10-19');
    const off = aerobicTrend(logs, templates, program, hr, '2026-10-19', undefined, { pieces: false });
    expect(on.measurements.map((m) => m.from)).toEqual(['stream', 'stream']);
    expect(off.measurements.map((m) => [m.logId, m.from])).toEqual([['e', 'whole']]);
    expect(trendVerdict(off)).toMatch(/^Eerste schatting/);
    expect(zone2Criteria(off, false)[0]).toContain('gemiddelde hartslag van de hele loop');
    expect(zone2Criteria(on, true)[0]).toContain('op de weg, stukken van minstens 5 minuten stabiel in zone 2 op vlak terrein, samen minstens 15 minuten');
    expect(tempoPiecesOn(undefined)).toBe(true);
    expect(tempoPiecesOn({ tempoStablePieces: false })).toBe(false);
  });

  it('the big number is the first estimate or the line today, and absent without a road run', () => {
    const one = aerobicTrend([withPieces('e', 'tpl_easy_run')], templates, program, hr, '2026-10-19');
    expect(trendHeadline(one)).toBeCloseTo(333, 5);
    expect(trendHeadline({ statement: undefined })).toBeUndefined();
  });
});

describe('road apart from hills and trail', () => {
  const TODAY = '2026-10-19';
  const DATES = ['2026-08-26', '2026-09-01', '2026-09-07', '2026-09-13', '2026-09-19', '2026-09-25', '2026-10-01', '2026-10-07', '2026-10-13', '2026-10-19'];
  const piece = (paceSecKm: number, sec = 1200): Zone2Piece => ({ from: 'stream', startSec: 700, endSec: 700 + sec, sec, distanceM: 3600, hr: 143, paceSecKm, flat: true, gradePct: 0 });
  const at = (id: string, date: string, over: Partial<SessionLog> = {}, climb = 0, pieces = [piece(400)]): SessionLog => {
    const l: SessionLog = { ...run(id, 'tpl_easy_run', date, 8, 48, 141, climb), externalId: `intervals.icu:${id}`, zone2Pieces: { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', pieces } };
    delete l.groundAnswer;
    return { ...l, ...over };
  };
  const ground = (paved: number, unpaved: number) => ({ ground: { version: 1 as const, wholeKm: 8, wholeMinutes: 48, builtAt: '', paved, unpaved } });
  const trend = (logs: SessionLog[]) => aerobicTrend(logs, templates, program, hr, TODAY);

  it('hill runs that got slower do not touch the line: the same statement with and without them', () => {
    const road = DATES.map((d, i) => at(`r${i}`, d, ground(0.9, 0.05), 0, [piece(360)]));
    const hills = ['2026-10-04', '2026-10-11', '2026-10-18'].map((d, i) => at(`h${i}`, d, ground(0.3, 0.6), 120, [piece(480 + i * 20)]));
    const without = trend(road);
    const all = trend([...road, ...hills]);
    expect(all.statement).toEqual(without.statement);
    expect(all.runs).toBe(road.length);
    expect(all.points).toEqual(without.points);
    // They are shown, with their climb, and each has its reason.
    expect(all.measurements.filter((m) => m.ground === 'hills').map((m) => [m.counts, m.climbM])).toEqual([[false, 120], [false, 120], [false, 120]]);
    expect(all.leftOut.map((r) => r.reason)).toEqual(['hills', 'hills', 'hills']);
  });

  it('a run nobody knows the ground of is shown and does not count, until you answer', () => {
    const t = trend([at('a', '2026-10-15')]);
    expect(t.measurements[0]).toMatchObject({ ground: 'unknown', counts: false });
    expect(t.leftOut).toEqual([{ logId: 'a', date: '2026-10-15', reason: 'unknownGround' }]);
    expect(t.statement).toBeUndefined();
    expect(trend([at('a', '2026-10-15', { groundAnswer: 'road' })]).runs).toBe(1);
    expect(trend([at('a', '2026-10-15', { groundAnswer: 'trail' })]).measurements[0].ground).toBe('hills');
  });

  it('under 15 minutes in pieces an easy run counts with its whole kilometres, another run not at all', () => {
    const kms = Array.from({ length: 8 }, (_, i) => ({ index: i + 1, startM: i * 1000, endM: (i + 1) * 1000, distanceM: 1000, sec: 360, paceSecKm: 360, gapSecKm: 350, hrAvg: 143 }));
    const runDetail = { version: 1, wholeKm: 8, wholeMinutes: 48, builtAt: '', totalM: 8000, movingSec: 2880, pauseSec: 0, kms, line: { n: 0, distM: [], timeSec: [], paceSecKm: [], hr: [], altitudeM: [] } } as SessionLog['runDetail'];
    const short = at('s', '2026-10-15', { ...ground(1, 0), runDetail }, 0, [piece(300, 899)]);
    const t = trend([short]);
    expect(t.measurements[0]).toMatchObject({ from: 'rest', pieces: 0 });
    expect(t.measurements[0].paceSec).toBeCloseTo(350, 5);
    expect(trend([at('l', '2026-10-15', { ...ground(1, 0), runDetail }, 0, [piece(300, 900)])]).measurements[0].from).toBe('stream');
    expect(trend([{ ...short, templateId: 'tpl_hill_intervals' }]).leftOut[0].reason).toBe('unsteady');
    // Without kilometres there is nothing to fall back on.
    expect(trend([{ ...short, runDetail: undefined }]).leftOut[0].reason).toBe('unsteady');
  });
});
