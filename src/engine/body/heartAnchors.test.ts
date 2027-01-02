import { describe, expect, it } from 'vitest';
import type { AnchorEntry } from '../../models/heartAnchor';
import type { ZoneAnswer } from '../../models/zoneAnswer';
import { zoneBpm } from './heartRateZones';
import { heartRateOn, runHeartRate, trimAnchors, anchorHistory, anchorStack, backAnchor, currentAnchor, previousAnchor, typeAnchor, type AnchorSettings } from './heartAnchors';
import { addDays } from '../../utils/dates';

// Made-up numbers: threshold 170, maximum 190.
const D1 = '2026-10-01';
const D2 = '2026-11-03';
const TODAY = '2026-12-13';

describe('origin and history of your heart rate numbers', () => {
  it('a number that you type becomes a new line on Zelf, and the same value makes none', () => {
    const first = typeAnchor({}, 'lthr', 170, D1)!;
    expect(first.heartRate).toEqual({ lthr: 170 });
    expect(first.heartRateHistory).toEqual([{ field: 'lthr', value: 170, source: 'zelf', changedOn: D1 }]);
    expect(typeAnchor({ ...first }, 'lthr', 170, D2)).toBeUndefined();
    const second = typeAnchor({ ...first }, 'lthr', 168, D2)!;
    expect(second.heartRateHistory).toHaveLength(2);
    expect(second.heartRate.lthr).toBe(168);
  });

  it('a number outside the limits goes in nowhere', () => {
    expect(typeAnchor({}, 'lthr', 1700, D1)).toBeUndefined();
    expect(typeAnchor({ heartRate: { maxHr: 180 } }, 'lthr', 190, D1)).toBeUndefined();
  });

  it('a number without a line (old back-up) first gets a line without known origin', () => {
    const settings = { heartRate: { lthr: 170 } };
    expect(currentAnchor(settings, 'lthr')).toBeUndefined();
    const patch = typeAnchor(settings, 'lthr', 166, D2)!;
    expect(patch.heartRateHistory.map((e) => [e.value, e.baseline === true])).toEqual([[170, true], [166, false]]);
    const next = { ...settings, ...patch };
    // One tap back gives the number of then, with the honest line.
    const back = backAnchor(next, 'lthr', TODAY)!;
    expect(back.heartRate.lthr).toBe(170);
    expect(currentAnchor({ ...next, ...back }, 'lthr')).toMatchObject({ value: 170, baseline: true });
  });

  it('one tap back puts a new line, erases nothing and can go one step further', () => {
    let s: { heartRate: { lthr?: number }; heartRateHistory: AnchorEntry[] } = { heartRate: {}, heartRateHistory: [] };
    for (const [v, day] of [[170, '2026-10-01'], [172, '2026-10-20'], [175, '2026-11-03']] as const) {
      s = { ...s, ...typeAnchor(s, 'lthr', v, day)! };
    }
    expect(previousAnchor(s, 'lthr')?.value).toBe(172);
    s = { ...s, ...backAnchor(s, 'lthr', TODAY)! };
    expect(s.heartRate.lthr).toBe(172);
    expect(s.heartRateHistory).toHaveLength(4);
    expect(s.heartRateHistory.at(-1)).toMatchObject({ value: 172, back: true });
    expect(previousAnchor(s, 'lthr')?.value).toBe(170);
    s = { ...s, ...backAnchor(s, 'lthr', TODAY)! };
    expect(s.heartRate.lthr).toBe(170);
    expect(previousAnchor(s, 'lthr')).toBeUndefined();
    expect(backAnchor(s, 'lthr', TODAY)).toBeUndefined();
    expect(anchorStack(anchorHistory(s), 'lthr').map((e) => e.value)).toEqual([170]);
  });

  it('the accepted answers to Zones bijwerken are the first lines, a rejected one not', () => {
    const settings = {
      heartRate: { lthr: 172 },
      zoneAnswers: [
        { logId: 't1', answer: 'accepted' as const, date: '2026-10-21', lthrFrom: 165, lthrTo: 172 },
        { logId: 't0', answer: 'declined' as const, date: '2026-09-21', lthrTo: 160 },
      ],
    };
    const history = anchorHistory(settings);
    expect(history).toEqual([{ field: 'lthr', value: 172, source: 'testloop', measuredOn: '2026-10-21', changedOn: '2026-10-21' }]);
    // Typing goes after it.
    const patch = typeAnchor(settings, 'lthr', 169, D2)!;
    expect(anchorHistory({ ...settings, ...patch }).map((e) => e.value)).toEqual([172, 169]);
  });

  it('keeps at most a hundred lines and the last one stays', () => {
    let s: { heartRate: { lthr?: number }; heartRateHistory: AnchorEntry[] } = { heartRate: {}, heartRateHistory: [] };
    for (let i = 0; i < 120; i++) s = { ...s, ...typeAnchor(s, 'lthr', 150 + (i % 2 === 0 ? 0 : 5) + (i % 7), '2026-10-01')! };
    expect(s.heartRateHistory.length).toBe(100);
  });
});

describe('the limit of a hundred lines', () => {
  it('a line with back never points to a dropped line', () => {
    const hist: AnchorEntry[] = [{ field: 'lthr', value: 150, source: 'testloop', measuredOn: '2026-01-01', changedOn: '2026-01-02' }];
    for (let i = 0; i < 60; i++) {
      hist.push({ field: 'lthr', value: 160, source: 'zelf', changedOn: '2026-02-01' });
      hist.push({ field: 'lthr', value: 150, source: 'testloop', measuredOn: '2026-01-01', changedOn: '2026-02-02', back: true });
    }
    const trimmed = trimAnchors(hist);
    expect(trimmed.length).toBe(100);
    // No `back` without an entry to take off the stack, and the stack ends on the current number.
    const stack = anchorStack(trimmed, 'lthr');
    expect(stack.at(-1)?.value).toBe(150);
    expect(stack.length).toBeGreaterThan(0);
    expect(typeof trimmed[0].back).toBe('undefined');
  });

  it('typing keeps working after a hundred lines and still gives an honest line', () => {
    let s: { heartRate: { lthr?: number }; heartRateHistory: AnchorEntry[] } = { heartRate: {}, heartRateHistory: [] };
    for (let i = 0; i < 130; i++) s = { ...s, ...(i % 3 === 2 ? backAnchor(s, 'lthr', TODAY) : typeAnchor(s, 'lthr', 150 + (i % 11), TODAY))! };
    expect(s.heartRateHistory.length).toBeLessThanOrEqual(100);
    expect(currentAnchor(s, 'lthr')?.value).toBe(s.heartRate.lthr);
  });

  it('a lab value keeps its line, however often another number moves', () => {
    let list: AnchorEntry[] = [
      { field: 'lthr', value: 171, source: 'labtest', method: 'modifiedDmax', measuredOn: D1, changedOn: D1 },
      { field: 'lt1Hr', value: 150, source: 'labtest', measuredOn: D1, changedOn: D1 },
    ];
    for (let i = 0; i < 250; i++) list = trimAnchors([...list, { field: 'restingHr', value: 50 + (i % 5), source: 'ochtenden', changedOn: D2, auto: true }]);
    expect(list).toHaveLength(100);
    expect(currentAnchor({ heartRate: { lthr: 171 }, heartRateHistory: list }, 'lthr')).toMatchObject({ source: 'labtest', method: 'modifiedDmax' });
    expect(currentAnchor({ heartRate: { lt1Hr: 150 }, heartRateHistory: list }, 'lt1Hr')?.source).toBe('labtest');
  });
});

describe('heartRateOn: a run counts with the numbers of its own day', () => {
  const line = (value: number, changedOn: string, over: Partial<AnchorEntry> = {}): AnchorEntry => ({ field: 'lthr', value, source: 'testloop', changedOn, ...over });
  const on = (value: number, history: AnchorEntry[], day: string) => heartRateOn({ heartRate: { lthr: value, maxHr: 190 }, heartRateHistory: history }, day)?.lthr;

  it('leaves out what the app adjusted later; a number you put back counts for all days', () => {
    const first = line(170, '2026-01-01', { source: 'zelf' });
    const down = line(165, '2026-02-01', { auto: true });
    expect(on(165, [first, down], '2026-01-20')).toBe(170);
    expect(on(165, [first, down], '2026-02-01')).toBe(165);
    const back = [first, down, line(170, '2026-02-10', { back: true })];
    for (const day of ['2026-01-20', '2026-02-05', '2026-03-01']) expect(on(170, back, day)).toBe(170);
  });
  it('a number you typed later counts, and so does one without a line; before the first number there was none', () => {
    expect(on(172, [line(165, '2026-01-01', { auto: true }), line(172, '2026-02-01', { source: 'zelf' })], '2026-01-20')).toBe(172);
    expect(on(180, [line(165, '2026-02-01', { auto: true })], '2026-01-20')).toBe(180);
    expect(on(165, [line(165, '2026-02-01', { auto: true })], '2026-01-20')).toBeUndefined();
  });
  // Made-up steps in a random but fixed order: the app adjusts, you type, go back or clear, on the same or later days.
  it('an adjustment never moves an earlier day, and without one the current number counts for every day', () => {
    let seed = 7;
    const pick = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    let adjusted = 0;
    for (let run = 0; run < 400; run++) {
      const adjusts = run % 3 !== 0;
      let day = '2026-01-10';
      let s: AnchorSettings = pick(2) ? { heartRate: { lthr: 170 } } : { heartRate: { lthr: 170 }, zoneAnswers: [{ date: '2026-01-05', lthrFrom: 166, lthrTo: 170, answer: 'accepted' } as ZoneAnswer] };
      for (let i = 0; i < 14; i++) {
        day = addDays(day, pick(4));
        const days = Array.from({ length: 60 }, (_, d) => addDays(day, -d - 1));
        const kind = pick(adjusts ? 5 : 3);
        const value = 160 + pick(6);
        const patch = kind === 0 ? backAnchor(s, 'lthr', day) : kind === 1 ? typeAnchor(s, 'lthr', undefined, day) : typeAnchor(s, 'lthr', value, day, kind > 2 ? 'testloop' : 'zelf');
        if (!patch) continue;
        const was = days.map((d) => heartRateOn(s, d)?.lthr);
        if (kind > 2) patch.heartRateHistory = patch.heartRateHistory.map((e, at, all) => (at === all.length - 1 ? { ...e, auto: true as const } : e));
        s = { ...s, ...patch };
        if (kind > 2) {
          expect(days.map((d) => heartRateOn(s, d)?.lthr)).toEqual(was);
          adjusted++;
        } else if (!adjusts) {
          for (const d of days) expect(heartRateOn(s, d)?.lthr).toBe(s.heartRate?.lthr);
        }
      }
    }
    expect(adjusted).toBeGreaterThan(500);
  });
  it('a full history keeps the number under the first adjustment', () => {
    const rest = Array.from({ length: 100 }, (_, i) => line(50 + (i % 5), addDays('2026-01-02', i), { field: 'restingHr', source: 'ochtenden', auto: true }));
    const kept = trimAnchors([line(176, '2026-01-01', { source: 'zelf' }), ...rest, line(165, '2026-05-01', { auto: true })]);
    expect(kept.length).toBeLessThanOrEqual(100);
    expect(on(165, kept, '2026-04-20')).toBe(176);
    expect(previousAnchor({ heartRate: { lthr: 165 }, heartRateHistory: kept }, 'lthr')?.value).toBe(176);
  });
});

describe('runHeartRate: an old run is read with the zones of then', () => {
  const settings: AnchorSettings = {
    heartRate: { lthr: 176, maxHr: 196 },
    heartRateHistory: [
      { field: 'lthr', value: 170, source: 'testloop', changedOn: '2026-02-01', auto: true },
      { field: 'lthr', value: 176, source: 'testloop', changedOn: '2026-05-01', auto: true },
      { field: 'maxHr', value: 196, source: 'eigen logs', changedOn: '2026-03-01', auto: true },
    ],
  };
  it('the number of its own day, and the first one for a run from before any number', () => {
    expect(runHeartRate(settings, '2026-05-02')).toEqual({ lthr: 176, maxHr: 196 });
    expect(runHeartRate(settings, '2026-04-30')).toEqual({ lthr: 170, maxHr: 196 });
    expect(runHeartRate(settings, '2026-01-10')).toMatchObject({ lthr: 170 });
    expect(heartRateOn(settings, '2026-01-10')?.lthr).toBeUndefined();
    expect(runHeartRate({}, '2026-01-10')).toBeUndefined();
  });
  it('also before a test, a race or a lab; a number you typed puts the old one right for the runs before it', () => {
    const on = (last: Partial<AnchorEntry>, day: string) => runHeartRate({
      heartRate: { lthr: 176 },
      heartRateHistory: [{ field: 'lthr', value: 160, source: 'testloop', changedOn: '2026-02-01' }, { field: 'lthr', value: 176, source: 'testloop', changedOn: '2026-06-10', ...last }],
    }, day)?.lthr;
    for (const source of ['testloop', 'wedstrijd', 'labtest'] as const) {
      expect(on({ source }, '2026-05-01')).toBe(160);
      expect(on({ source }, '2026-06-10')).toBe(176);
    }
    expect(on({ source: 'zelf' }, '2026-05-01')).toBe(176);
    const lab = { heartRate: { lthr: 170, lt1Hr: 133 }, heartRateHistory: [
      { field: 'lthr' as const, value: 165, source: 'testloop' as const, changedOn: '2026-02-01' },
      { field: 'lthr' as const, value: 170, source: 'labtest' as const, changedOn: '2026-06-10' },
      { field: 'lt1Hr' as const, value: 133, source: 'labtest' as const, changedOn: '2026-06-10', wasEmpty: true as const },
    ] };
    expect(zoneBpm(2, runHeartRate(lab, '2026-05-01'))).toEqual(zoneBpm(2, { lthr: 165 }));
    expect(zoneBpm(2, runHeartRate(lab, '2026-06-10'))).toEqual(zoneBpm(2, lab.heartRate));
    // A restored back-up writes its own day on an old measurement.
    expect(on({ measuredOn: '2026-04-01' }, '2026-05-01')).toBe(176);
    const accepted = { heartRate: { lthr: 176 }, heartRateHistory: [{ field: 'lthr' as const, value: 160, source: 'zelf' as const, changedOn: '2026-02-01' }], zoneAnswers: [{ date: '2026-06-10', lthrFrom: 160, lthrTo: 176, answer: 'accepted' } as ZoneAnswer] };
    expect([runHeartRate(accepted, '2026-05-01')?.lthr, runHeartRate(accepted, '2026-06-11')?.lthr]).toEqual([160, 176]);
  });
});
