import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../models/training';
import type { RunDetail, RunKm } from '../../models/runDetail';
import { TEST_TEMPLATE_ID } from '../running/raceBlock';
import { recordStrapWorn, zoneBlocked, zoneChange, zoneNotice, zoneSteady } from './zoneUpdate';
import type { AnchorEntry } from '../../models/heartAnchor';
import { MAX_ZONE_ANSWERS } from '../../models/zoneAnswer';

// Made-up test runs: 5 km on the watch, with the heart rate per kilometre.
function km(index: number, hr: number | undefined, sec = 300): RunKm {
  return { index, startM: (index - 1) * 1000, endM: index * 1000, distanceM: 1000, sec, paceSecKm: sec, ...(hr ? { hrAvg: hr } : {}) };
}

function detail(totalKm: number, minutes: number, hrs: (number | undefined)[]): RunDetail {
  const kms = hrs.map((hr, i) => km(i + 1, hr));
  return {
    version: 1, wholeKm: totalKm, wholeMinutes: minutes, builtAt: '2026-10-20T10:00:00.000Z', totalM: totalKm * 1000, movingSec: minutes * 60, pauseSec: 0, kms,
    line: { n: 2, distM: [0, totalKm * 1000], timeSec: [0, minutes * 60], paceSecKm: [300, 300], hr: [150, 170], altitudeM: [0, 0] },
    bestFive: { startM: 0, endM: 5000, startSec: 0, sec: 1500, kms },
  };
}

function test(id: string, date: string, minutes: number, hrs?: (number | undefined)[], strap = true): SessionLog {
  return {
    id, templateId: TEST_TEMPLATE_ID, type: 'cardio', completedDate: date, completedAt: `${date}T09:00:00.000Z`, variant: 'full', durationMinutes: minutes,
    cardioData: { distanceKm: 5, durationMinutes: minutes },
    ...(hrs ? { runDetail: detail(5, minutes, hrs) } : {}),
    ...(strap ? { detail: { quality: { chestStrapSeen: true } } } : {}),
  } as unknown as SessionLog;
}

const opts = { judgments: [], ask: true };

describe('what a test did to your zones', () => {
  const older = test('t0', '2026-09-20', 26);
  const fresh = test('t1', '2026-10-20', 25, [160, 172, 174, 176, 178]);
  // The threshold after the app read this test.
  const history: AnchorEntry[] = [
    { field: 'lthr', value: 165, source: 'zelf', changedOn: '2026-10-20', baseline: true },
    { field: 'lthr', value: 172, source: 'testloop', measuredOn: '2026-10-20', changedOn: '2026-10-20', auto: true },
  ];
  const settings = { heartRate: { lthr: 172 }, heartRateHistory: history };

  it('shows per zone the old and the new number, and the paces that change along', () => {
    const change = zoneChange({ logId: 't1', logs: [older, fresh], options: opts, settings })!;
    expect(change).toMatchObject({ lthrFrom: 165, lthrTo: 172 });
    expect(change.hrRows).toHaveLength(4);
    expect(change.hrRows[0]).toEqual({ label: 'Heel rustig', from: '109 tot 134 bpm', to: '114 tot 139 bpm' });
    expect(change.paceRows.map((r) => r.label)).toContain('Tempoloop');
  });

  it('with an empty threshold before: the zones of then came from your maximum, or there were none', () => {
    const first = history.slice(1);
    const none = zoneChange({ logId: 't1', logs: [fresh], options: opts, settings: { heartRate: { lthr: 172 }, heartRateHistory: first } })!;
    expect(none.lthrFrom).toBeUndefined();
    expect(none.hrRows[1].from).toBe('nog geen');
    expect(zoneChange({ logId: 't1', logs: [fresh], options: opts, settings: { heartRate: { lthr: 172, maxHr: 190 }, heartRateHistory: first } })!.hrRows[0].from).toBe('95 tot 114 bpm');
  });

  it('only next to the run the threshold rests on, not after you typed or put back a number', () => {
    expect(zoneChange({ logId: 't0', logs: [older, fresh], options: opts, settings })).toBeUndefined();
    const typed = { heartRate: { lthr: 168 }, heartRateHistory: [...history, { field: 'lthr' as const, value: 168, source: 'zelf' as const, changedOn: '2026-10-25' }] };
    expect(zoneChange({ logId: 't1', logs: [older, fresh], options: opts, settings: typed })).toBeUndefined();
    const back = { heartRate: { lthr: 165 }, heartRateHistory: [...history, { field: 'lthr' as const, value: 165, source: 'zelf' as const, changedOn: '2026-10-25', back: true as const }] };
    expect(zoneChange({ logId: 't1', logs: [older, fresh], options: opts, settings: back })).toBeUndefined();
  });

  it('with a small difference one dry line; with a change or a test that does not count no line', () => {
    const base = { logId: 't1', logs: [fresh], options: opts, enabled: true };
    expect(zoneSteady({ ...base, heartRate: { lthr: 171 } })?.line).toBe('Je test wijst op 172, je drempel blijft 171: het verschil is te klein.');
    expect(zoneSteady({ ...base, heartRate: { lthr: 172 } })?.line).toBe('Je test wijst op 172, net als je drempel.');
    expect(zoneSteady({ ...base, heartRate: { lthr: 165 } })).toBeUndefined();
    expect(zoneSteady({ ...base, heartRate: { lthr: 171 }, enabled: false })).toBeUndefined();
    expect(zoneSteady({ ...base, heartRate: undefined })).toBeUndefined();
    const ignored = { judgments: [{ logId: 't1', verdict: 'ignore' as const, date: '2026-10-21' }], ask: true };
    expect(zoneSteady({ ...base, options: ignored, heartRate: { lthr: 171 } })).toBeUndefined();
  });

  it('next to a lab value a test changes nothing at any difference, and gives a line with both numbers', () => {
    const base = { logId: 't1', logs: [fresh], options: opts, enabled: true, lab: true };
    for (const lthr of [160, 171, 172, 185]) {
      expect(zoneBlocked({ ...base, heartRate: { lthr, maxHr: 171 } })).toBeUndefined();
      expect(zoneSteady({ ...base, heartRate: { lthr } })?.line).toBe(`Je test wijst op 172. Je drempel uit het lab blijft ${lthr}.`);
    }
  });

});

describe('three tests together', () => {
  // Kilometres 2 to 5 at `hr`: times 0.98 gives the estimate.
  const at = (id: string, date: string, hr: number, strap = true) => test(id, date, 25, [150, hr, hr, hr, hr], strap);
  // 174
  const a = at('a', '2026-06-01', 178);
  // 177
  const b = at('b', '2026-08-01', 181);
  // 176
  const c = at('c', '2026-10-01', 180);
  const today = '2026-11-17';

  it('with a small difference the line speaks of the tests together, not of this test', () => {
    const base = { logId: 'c', logs: [a, b, c], options: opts, enabled: true, today };
    expect(zoneSteady({ ...base, heartRate: { lthr: 174 } })?.line).toBe('Je tests wijzen samen op 176, je drempel blijft 174: het verschil is te klein.');
    expect(zoneSteady({ ...base, heartRate: { lthr: 176 } })?.line).toBe('Je tests wijzen samen op 176, net als je drempel.');
  });

  it('a test without a strap does not count; the last test says why and asks when the strap was mostly there', () => {
    const wrist = at('d', '2026-11-10', 190, false);
    const notice = zoneNotice({ logId: 'd', logs: [a, b, c, wrist], options: opts, heartRate: { lthr: 176 }, enabled: true, today });
    expect(notice!.line).toBe("Bij deze test zag ASCEND geen borstband. Je tempo's tellen. Je drempel blijft 176.");
    expect(notice!.askStrap).toBe(true);
    // After "Ik had hem wel om" it counts: the median of 177, 176 and 186.
    const worn = recordStrapWorn(undefined, 'd');
    expect(zoneSteady({ logId: 'd', logs: [a, b, c, wrist], options: opts, heartRate: { lthr: 176 }, enabled: true, today, strapWorn: worn })!.line).toContain('samen op 177');
    expect(zoneNotice({ logId: 'd', logs: [a, b, c, wrist], options: opts, heartRate: { lthr: 176 }, enabled: true, today, strapWorn: worn })).toBeUndefined();
  });

  it('no question when the strap was mostly not there for your runs', () => {
    const logs = [at('a', '2026-06-01', 178, false), at('b', '2026-08-01', 181, false), at('d', '2026-11-10', 190, false)];
    const notice = zoneNotice({ logId: 'd', logs, options: opts, heartRate: { lthr: 176 }, enabled: true, today });
    expect(notice!.askStrap).toBe(false);
  });
});

describe('a threshold that cannot change because your maximum is lower', () => {
  const fresh = test('t1', '2026-10-20', 25, [160, 172, 174, 176, 178]);
  const base = { logId: 't1', logs: [fresh], options: opts, enabled: true };

  it('says why nothing changed, instead of keeping quiet', () => {
    const heartRate = { lthr: 165, maxHr: 168 };
    const blocked = zoneBlocked({ ...base, heartRate });
    expect(blocked).toContain('172');
    expect(blocked).toContain('168');
    expect(blocked).not.toMatch(/[\u2013\u2014]/);
  });

  it('keeps quiet when the maximum is amply enough, or when there is another reason', () => {
    expect(zoneBlocked({ ...base, heartRate: { lthr: 165, maxHr: 190 } })).toBeUndefined();
    expect(zoneBlocked({ ...base, heartRate: { lthr: 165 } })).toBeUndefined();
    // The difference is too small: nothing changes, and no sentence about the maximum either.
    expect(zoneBlocked({ ...base, heartRate: { lthr: 171, maxHr: 168 } })).toBeUndefined();
    expect(zoneBlocked({ ...base, heartRate: { lthr: 165, maxHr: 168 }, enabled: false })).toBeUndefined();
  });
});

describe('Ik had hem wel om', () => {
  it('is kept per test, once, for the last tests', () => {
    let list = recordStrapWorn(['t1'], 't1');
    expect(list).toEqual(['t1']);
    for (let i = 0; i < MAX_ZONE_ANSWERS + 5; i++) list = recordStrapWorn(list, `t${i}`);
    expect(list).toHaveLength(MAX_ZONE_ANSWERS);
    expect(list.at(-1)).toBe(`t${MAX_ZONE_ANSWERS + 4}`);
  });
});
