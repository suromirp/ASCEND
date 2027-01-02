import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AnchorEntry } from '../../models/heartAnchor';
import type { SessionLog } from '../../models/training';
import { evenStreams, raceRun, testRun } from '../../test/fixtures/thresholdRuns';
import { addDays } from '../../utils/dates';
import { heartPicture } from './heartPicture';
import { basisTitle, heartHead, heartRowLine, noLongerFits, thresholdBasis } from './heartSheet';
import { thresholdMargin } from './thresholdMargin';

// Everything is made up.
const TODAY = '2026-11-17';
const ago = (n: number) => addDays(TODAY, -n);
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 17, 12));
});
afterAll(() => {
  vi.useRealTimers();
});
const options = { ask: false };
const entry = (over: Partial<AnchorEntry>): AnchorEntry => ({ field: 'lthr', value: 176, source: 'testloop', measuredOn: ago(3), changedOn: ago(3), auto: true, ...over });
const withLine = (over: Partial<AnchorEntry>, extra = {}) => ({ heartRate: { lthr: 176, maxHr: 195 }, heartRateHistory: [entry(over)], ...extra });
const withTimes = (log: SessionLog, avg: number, top: number): SessionLog => ({ ...log, hrTime: { version: 1, wholeKm: log.cardioData!.distanceKm!, wholeMinutes: log.durationMinutes!, builtAt: 'x', bins: [[avg, 1200], [top, 20]] } }) as SessionLog;
const head = (s: ReturnType<typeof withLine>, logs: SessionLog[] = []) => heartHead(s, thresholdMargin({ settings: s, logs, options, today: TODAY }));

describe('the first thing you read', () => {
  it('says what the number is, and between which numbers a next test of this person lies', () => {
    const lead = head(withLine({}), [testRun('t', ago(3), 180)]);
    expect(lead.title).toBe('Je drempel is 176');
    expect(lead.lead).toBe('Dat is de hoogste hartslag die je ongeveer een uur volhoudt. Een nieuwe testloop komt waarschijnlijk uit tussen 171 en 181.');
    // Not a fixed sentence: after four months without a test it is wider.
    expect(head(withLine({ measuredOn: ago(150), changedOn: ago(150) }), [testRun('t', ago(150), 180)]).lead).not.toContain('tussen 171 en 181');
  });

  it('gives no range when nothing measured lies under it', () => {
    const typed = head(withLine({ source: 'zelf', auto: undefined, measuredOn: undefined }));
    expect(typed.lead).toBe('Dat is de hoogste hartslag die je ongeveer een uur volhoudt. Het getal blijft een ruwe schatting tot je een testloop met borstband doet.');
  });

  it('without a threshold it says what your zones rest on, or how to get a number', () => {
    expect(heartHead({ heartRate: { maxHr: 190 } }, undefined).title).toBe('Je maximum is 190');
    expect(heartHead({}, undefined)).toMatchObject({ title: 'Je hartslag is nog niet bekend', lead: expect.stringContaining('schatting') });
    expect(heartHead({ ownMaxHr: 'off' }, undefined).lead).not.toContain('schatting');
  });
});

describe('what a number rests on', () => {
  const race = raceRun('r', ago(3));
  const test = testRun('t', ago(60), 180);
  const streams = new Map([['r', evenStreams(3120, 10, () => 182)]]);

  it('names the tests and races under the threshold, newest first', () => {
    const basis = thresholdBasis({ settings: withLine({ source: 'wedstrijd' }), logs: [test, race], options, today: TODAY, streams });
    expect(basis.map((b) => [b.logId, b.lthr, b.race])).toEqual([['r', 178, true], ['t', 176, false]]);
    expect(heartRowLine(withLine({ source: 'wedstrijd' }), 'lthr', basis)).toBe('Automatisch, uit 2 testen en wedstrijden');
  });

  it('a number of your own stands on your tests only when they agree with it', () => {
    const typed = (lthr: number) => ({ heartRate: { lthr } });
    const basis = thresholdBasis({ settings: typed(177), logs: [test], options, today: TODAY });
    expect(basis.map((b) => b.logId)).toEqual(['t']);
    expect(thresholdBasis({ settings: typed(170), logs: [test], options, today: TODAY })).toEqual([]);
  });

  it('a newer test that left the number alone counts along', () => {
    const settings = withLine({ measuredOn: ago(60), changedOn: ago(60) });
    const newer = testRun('n', ago(3), 182);
    const basis = thresholdBasis({ settings, logs: [test, newer], options, today: TODAY });
    expect(basis.map((b) => b.logId)).toEqual(['n', 't']);
    expect(heartRowLine(settings, 'lthr', basis)).toBe('Automatisch, uit 2 testlopen');
    // One that points elsewhere does not stand under this number.
    expect(thresholdBasis({ settings, logs: [test, testRun('n', ago(3), 192)], options, today: TODAY }).map((b) => b.logId)).toEqual(['t']);
  });

  it('calls them the middle only when the number is exactly that, and gives no margin beside your own number', () => {
    const basis = thresholdBasis({ settings: withLine({}), logs: [test, testRun('n', ago(3), 180)], options, today: TODAY });
    expect(basisTitle(basis, 176)).toBe('Je drempel is het midden van deze 2');
    expect(basisTitle(basis, 175)).toBe('Waar het op rust');
    expect(basisTitle(basis.slice(1), 176)).toBe('Waar het op rust');
    const hand = withLine({ source: 'zelf', auto: undefined }, { zonesAfterTest: false });
    expect(head(hand, [test]).lead).toBe('Dat is de hoogste hartslag die je ongeveer een uur volhoudt.');
  });

  it('a race that only raised stands alone', () => {
    const easy = raceRun('r', ago(3), { rpe: 6 });
    expect(thresholdBasis({ settings: withLine({ source: 'wedstrijd' }), logs: [test, easy], options, today: TODAY, streams }).map((b) => b.logId)).toEqual(['r']);
  });

  it('one line per number', () => {
    expect(heartRowLine(withLine({}, { zonesAfterTest: false }), 'lthr', [])).toBe('Zelf ingesteld, blijft staan');
    expect(heartRowLine(withLine({}), 'lthr', [{ race: false }])).toBe('Automatisch, uit 1 testloop');
    expect(heartRowLine(withLine({ source: 'eigen logs' }), 'lthr', [])).toBe('Automatisch, uit 2 stevige lopen');
    expect(heartRowLine(withLine({ source: 'zelf', auto: undefined }), 'lthr', [])).toBe('Door jou ingevuld, past zich aan');
    // No line says who filled it in.
    expect(heartRowLine(withLine({}), 'maxHr', [])).toBe('Eerder ingevuld, past zich aan');
    expect(heartRowLine(withLine({}), 'restingHr', [])).toBe('Nog niet bekend');
  });
});

describe('a number you set yourself', () => {
  const hand = { heartRate: { lthr: 165, maxHr: 195, restingHr: 48 }, zonesAfterTest: false, ownMaxHr: 'off', sourceAnchors: 'off' };
  const args = { logs: [testRun('t', ago(3), 180)], options, today: TODAY };

  it('stays, and the app says when your runs or mornings point elsewhere', () => {
    expect(noLongerFits({ ...args, settings: hand }, 'lthr', { days: 0 })).toContain('Je lopen wijzen nu op 176.');
    expect(noLongerFits({ ...args, settings: hand }, 'restingHr', { days: 20, value: 54 })).toContain('54');
    expect(noLongerFits({ ...args, settings: hand }, 'restingHr', { days: 20, value: 49 })).toBeUndefined();
    expect(noLongerFits({ ...args, settings: { ...hand, heartRate: { ...hand.heartRate, lthr: 175 } } }, 'lthr', { days: 0 })).toBeUndefined();
  });

  it('says nothing on Automatisch, because then the number just changes', () => {
    expect(noLongerFits({ ...args, settings: { heartRate: hand.heartRate } }, 'lthr', { days: 0 })).toBeUndefined();
  });

  it('a maximum above and below, the last only after an effort flat out', () => {
    const at = (top: number) => [withTimes(testRun('t', ago(3), 180), 170, top), withTimes(testRun('u', ago(9), 180, { templateId: 'tpl_easy_run' }), 150, top - 1)];
    expect(noLongerFits({ ...args, logs: at(199), settings: hand }, 'maxHr', { days: 0 })).toContain('199');
    expect(noLongerFits({ ...args, logs: at(184), settings: hand, streams: new Map([['t', evenStreams(1500, 5, () => 175)]]) }, 'maxHr', { days: 0 })).toContain('184');
    expect(noLongerFits({ ...args, logs: at(184).slice(1), settings: hand }, 'maxHr', { days: 0 })).toBeUndefined();
  });
});

describe('the picture of the year', () => {
  const logs = [withTimes(testRun('t', ago(3), 180), 172, 188), withTimes(testRun('old', ago(400), 180), 172, 188), withTimes(testRun('w', ago(30), 180, { strap: false }), 172, 189)];

  it('is not there without zones', () => {
    expect(heartPicture({ settings: {}, logs, options, today: TODAY })).toBeUndefined();
  });

  it('draws only runs of this year with a strap, from average to top', () => {
    const p = heartPicture({ settings: withLine({}), logs, options, today: TODAY })!;
    expect(p.runs).toEqual([{ at: expect.closeTo(362 / 365, 5), avg: 172, peak: 188 }]);
    expect(p.zones).toHaveLength(5);
    expect([...p.zones].sort((a, b) => a - b)).toEqual(p.zones);
    expect(p.high).toBeGreaterThanOrEqual(195);
  });

  it('the line shows the number and the margin as they were on that day, and a mark on every test', () => {
    const settings = { heartRate: { lthr: 176, maxHr: 195 }, heartRateHistory: [entry({ value: 170, source: 'zelf', auto: undefined, measuredOn: undefined, changedOn: ago(200) }), entry({})] };
    const p = heartPicture({ settings, logs, options, today: TODAY })!;
    expect(p.line[0]).toMatchObject({ value: 170 });
    expect(p.line[0].at).toBeCloseTo(165 / 365, 2);
    expect(p.line.at(-1)).toMatchObject({ at: 1, value: 176, margin: 5 });
    expect(p.line[0].margin).toBeGreaterThan(5);
    expect(p.marks).toEqual([{ at: expect.closeTo(362 / 365, 5), value: 176 }]);
  });
});
