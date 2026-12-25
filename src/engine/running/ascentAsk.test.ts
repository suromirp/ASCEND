import { describe, expect, it } from 'vitest';
import type { RouteTarget } from '../../models/route';
import { ascentAsk, ascentWays, askFor, cleanAsks, loweredAscent, withAsk, TREADMILL_COUNT_LINE } from './ascentAsk';
import { routeTarget } from '../route/routeTarget';
import { routeSheetParts } from '../route/routeSheet';
import type { OutdoorPlus } from '../route/routeClimbPlan';

const run: RouteTarget = { distanceKm: 11, ascentM: 300, hillRepeats: false };
const base = { target: run, bestAscentM: 124, enabled: true };
const spot: OutdoorPlus = { kind: 'spot', title: 't', facts: 'f', sum: 's', spotLine: 'De berg, 40 m per keer, 18 minuten rijden.', spotId: 'x', info: 'i' };
const belt: OutdoorPlus = { kind: 'treadmill', title: 't', facts: 'f', sum: 's', noSpotLine: 'n', info: 'i' };

describe('ascentAsk', () => {
  it('proposes towards the loop that there is, to ten metres', () => {
    const v = ascentAsk(base);
    expect(v).toMatchObject({ kind: 'offer', from: 300, to: 120 });
    expect(v?.kind === 'offer' && v.question).toBe('Hier haal je ongeveer 120 m; de training vraagt 300 m. Vraag voor deze training 120 m?');
  });
  it('stays silent if the loop meets the request, without a loop, off, or with a walk', () => {
    expect(ascentAsk({ ...base, bestAscentM: 230 })).toBeUndefined();
    expect(ascentAsk({ ...base, bestAscentM: undefined })).toBeUndefined();
    expect(ascentAsk({ ...base, enabled: false })).toBeUndefined();
    expect(ascentAsk({ ...base, target: { ...run, minutes: 120 } })).toBeUndefined();
    expect(ascentAsk({ ...base, target: { ...run, plannedWalk: true } })).toBeUndefined();
    expect(ascentAsk({ ...base, target: { ...run, ascentM: 10 } })).toBeUndefined();
  });
  it('offers no lowering below the lower limit of an elevation training', () => {
    expect(ascentAsk({ ...base, bestAscentM: 4 })).toBeUndefined();
  });
  it('Niet nu for a request that is not on ten metres (345 m): the proposal does not come straight back', () => {
    const target = { ...run, ascentM: 345 };
    const first = ascentAsk({ ...base, target, bestAscentM: 100 });
    expect(first).toMatchObject({ kind: 'offer', from: 350 });
    const saved = first?.kind === 'offer' ? first.from : undefined;
    expect(ascentAsk({ ...base, target, bestAscentM: 100, ask: { date: '2026-12-20', declined: saved } })).toBeUndefined();
  });
  it('Niet nu: the proposal does not come back for that number, for another number it does', () => {
    expect(ascentAsk({ ...base, ask: { date: '2026-12-20', declined: 300 } })).toBeUndefined();
    expect(ascentAsk({ ...base, ask: { date: '2026-12-20', declined: 250 } })?.kind).toBe('offer');
  });
  it('after Akkoord there is one line with the lowered number', () => {
    const v = ascentAsk({ ...base, target: { ...run, ascentM: 120 }, ask: { date: '2026-12-20', lowered: { from: 300, to: 120 } } });
    expect(v).toEqual({ kind: 'lowered', from: 300, to: 120, line: 'De training vraagt voor nu 120 m in plaats van 300 m.' });
  });
  it('the ways are in the order of the owner and only with grounds', () => {
    const found = { hills: 2, unknown: 0, lower: 0, tallestM: 45, radiusM: 3000 };
    expect(ascentWays(300, found, spot)).toEqual(['Dezelfde helling herhalen: 45 m boven je plek, 7 keer op en neer.', 'Ernaartoe gaan: De berg, 40 m per keer, 18 minuten rijden.']);
    expect(ascentWays(300, undefined, belt)).toEqual([TREADMILL_COUNT_LINE]);
    // No hill nearby and no place in the guide: invent nothing.
    expect(ascentWays(300, { hills: 0, unknown: 0, lower: 3, radiusM: 3000 }, undefined)).toEqual([]);
    // A hill that does not reach it in twenty repeats does not count.
    expect(ascentWays(300, { hills: 1, unknown: 0, lower: 0, tallestM: 12, radiusM: 3000 }, undefined)).toEqual([]);
  });
});

describe('saved choice', () => {
  it('reads only what is right and lets it drop after the day', () => {
    const map = cleanAsks({ a: { date: '2026-12-20', lowered: { from: 300, to: 120 } }, b: { date: 'x' }, c: { date: '2026-12-20', lowered: { from: 100, to: 120 } }, d: 5 });
    expect(Object.keys(map)).toEqual(['a']);
    expect(loweredAscent(askFor(map, 'a', '2026-12-20', '2026-12-19'))).toBe(120);
    expect(askFor(map, 'a', '2026-12-21', '2026-12-19')).toBeUndefined();
    expect(askFor(map, 'a', '2026-12-20', '2026-12-21')).toBeUndefined();
    expect(askFor(map, undefined, '2026-12-20', '2026-12-19')).toBeUndefined();
    expect(withAsk(map, 'a', undefined, '2026-12-19')).toEqual({});
  });
});

describe('the training itself stays', () => {
  it('routeTarget lowers only with a lower number', () => {
    const template = { id: 'tpl_long_run', name: 'Lange duurloop', type: 'hiking', sport: 'running', durationVariants: { full: 75, short: 45 }, outdoorTarget: { targetElevationM: 300 } } as never;
    expect(routeTarget({ template, date: '2026-12-20' }).ascentM).toBe(300);
    expect(routeTarget({ template, date: '2026-12-20', loweredAscentM: 120 }).ascentM).toBe(120);
    expect(routeTarget({ template, date: '2026-12-20', loweredAscentM: 500 }).ascentM).toBe(300);
  });
  it('the proposal gets a place in the sheet', () => {
    const plans = { anyOk: true, anyFailed: false };
    expect(routeSheetParts('plans', { ...plans, ascent: true })).toContain('ascent');
    expect(routeSheetParts('plans', plans)).not.toContain('ascent');
    expect(routeSheetParts('plans', { ...plans, ascent: true, adviceFirst: true })[1]).toBe('ascent');
  });
});
