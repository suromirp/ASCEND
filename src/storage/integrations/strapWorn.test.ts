import { describe, expect, it } from 'vitest';
import { migrateShortTestSeries, migrateStrapWorn, migrateZoneAnswers } from '../core/migrations';
import { cleanSettings } from './backupClean/cleanSettings';
import { MAX_ZONE_ANSWERS } from '../../models/zoneAnswer';

describe('"Ik had hem wel om" in a backup', () => {
  it('an older backup without a list stays as it was', () => {
    expect(migrateStrapWorn(undefined)).toEqual({ list: undefined, skipped: 0 });
    expect(migrateStrapWorn(null)).toEqual({ list: undefined, skipped: 0 });
  });

  it('no list is one skipped field', () => {
    expect(migrateStrapWorn({ logId: 't1' })).toEqual({ list: undefined, skipped: 1 });
    expect(migrateStrapWorn('t1')).toEqual({ list: undefined, skipped: 1 });
  });

  it('a wrong item drops out and is counted', () => {
    expect(migrateStrapWorn(['t1', '', '   ', 3, null, 'x'.repeat(81), 't2'])).toEqual({ list: ['t1', 't2'], skipped: 5 });
  });

  it('a double test is there once, in its last place', () => {
    expect(migrateStrapWorn(['t1', 't2', 't1'])).toEqual({ list: ['t2', 't1'], skipped: 0 });
  });

  it('at most the last 60', () => {
    const many = Array.from({ length: MAX_ZONE_ANSWERS + 5 }, (_, i) => `t${i}`);
    const out = migrateStrapWorn(many);
    expect(out.list).toHaveLength(MAX_ZONE_ANSWERS);
    expect(out.list![0]).toBe('t5');
  });
});

describe('answers to the proposal: one per test and number', () => {
  it('two numbers for the same test both stay; the same number twice becomes the last', () => {
    const out = migrateZoneAnswers([
      { logId: 't1', answer: 'declined', date: '2026-10-21', lthrTo: 172 },
      { logId: 't1', answer: 'declined', date: '2026-10-22', lthrTo: 175 },
      { logId: 't1', answer: 'accepted', date: '2026-10-23', lthrTo: 172 },
    ]);
    expect(out.list).toEqual([
      { logId: 't1', answer: 'declined', date: '2026-10-22', lthrTo: 175 },
      { logId: 't1', answer: 'accepted', date: '2026-10-23', lthrTo: 172 },
    ]);
  });
});

describe('cleanSettings: the new keys of the threshold', () => {
  it('strapWorn: the list goes along, junk drops out and is counted', () => {
    const skipped = { n: 0 };
    expect(cleanSettings({ strapWorn: ['t1', 4, 't2'] }, skipped)?.strapWorn).toEqual(['t1', 't2']);
    expect(skipped.n).toBe(1);
    const bad = { n: 0 };
    expect(cleanSettings({ strapWorn: 'alles' }, bad)?.strapWorn).toBeUndefined();
    expect(bad.n).toBe(1);
  });

  it('lthrFactor and noStrapTest: only the choices', () => {
    const fine = { n: 0 };
    const ok = cleanSettings({ lthrFactor: 'friel', noStrapTest: 'margin' }, fine);
    expect([ok?.lthrFactor, ok?.noStrapTest, fine.n]).toEqual(['friel', 'margin', 0]);
    const skipped = { n: 0 };
    const out = cleanSettings({ lthrFactor: 1, noStrapTest: 'soms' }, skipped);
    expect([out?.lthrFactor, out?.noStrapTest, skipped.n]).toEqual([undefined, undefined, 2]);
  });

  it('the short test: shortTest and shortTestWatch only true or false, the series only whole', () => {
    const fine = { n: 0 };
    const ok = cleanSettings({ shortTest: false, shortTestWatch: false, shortTestSeries: { answer: 'accepted', date: '2026-11-18', paceSecKm: 320.4 } }, fine);
    expect([ok?.shortTest, ok?.shortTestWatch, ok?.shortTestSeries, fine.n]).toEqual([false, false, { answer: 'accepted', date: '2026-11-18', paceSecKm: 320 }, 0]);
    const bad = { n: 0 };
    const out = cleanSettings({ shortTest: 'ja', shortTestSeries: { answer: 'accepted', date: '2026-11-18' } }, bad);
    expect([out?.shortTest, out?.shortTestSeries, bad.n]).toEqual([undefined, undefined, 2]);
  });

  it('the series of the short test: an older backup without a series stays as it was', () => {
    expect(migrateShortTestSeries(undefined)).toEqual({ value: undefined, skipped: 0 });
    expect(migrateShortTestSeries({ answer: 'declined', date: '2026-11-18T10:00:00Z', paceSecKm: 'x' })).toEqual({ value: { answer: 'declined', date: '2026-11-18' }, skipped: 0 });
    expect(migrateShortTestSeries({ answer: 'misschien', date: '2026-11-18' })).toEqual({ value: undefined, skipped: 1 });
    expect(migrateShortTestSeries({ answer: 'accepted', date: '2026-11-18', paceSecKm: 40 })).toEqual({ value: undefined, skipped: 1 });
    expect(migrateShortTestSeries('aan')).toEqual({ value: undefined, skipped: 1 });
  });

  it('the series of the short test: only a real day, not later than tomorrow', () => {
    const today = '2026-11-20';
    const ok = (date: unknown) => migrateShortTestSeries({ answer: 'accepted', date, paceSecKm: 320 }, today);
    expect(ok('2026-11-18')).toEqual({ value: { answer: 'accepted', date: '2026-11-18', paceSecKm: 320 }, skipped: 0 });
    // The day itself and tomorrow (a backup from another time zone) are allowed.
    expect(ok('2026-11-20').value?.date).toBe('2026-11-20');
    expect(ok('2026-11-21').value?.date).toBe('2026-11-21');
    // Empty, not a day of the calendar, or further in the future: dropped and counted.
    for (const bad of ['', '   ', '2026-02-31', '2026-13-01', '2026-00-10', '0000-00-00', '2026-11-22', '2031-01-01', 20261118, null, undefined]) {
      expect(ok(bad)).toEqual({ value: undefined, skipped: 1 });
    }
    expect(migrateShortTestSeries({ answer: 'declined', date: '2026-02-30' }, today)).toEqual({ value: undefined, skipped: 1 });
    // Without a series an older backup stays as it was, and through cleanSettings an impossible day is dropped.
    const count = { n: 0 };
    expect(cleanSettings({ shortTestSeries: { answer: 'accepted', date: '2026-02-31', paceSecKm: 320 } }, count)?.shortTestSeries).toBeUndefined();
    expect(count.n).toBe(1);
    expect('shortTestSeries' in (cleanSettings({ shortTestSeries: { answer: 'accepted', date: '2026-02-31', paceSecKm: 320 } }, { n: 0 }) ?? {})).toBe(false);
  });

  it('testReadyLine: only true or false', () => {
    const fine = { n: 0 };
    expect(cleanSettings({ testReadyLine: false }, fine)?.testReadyLine).toBe(false);
    expect(fine.n).toBe(0);
    const skipped = { n: 0 };
    expect(cleanSettings({ testReadyLine: 'nee' }, skipped)?.testReadyLine).toBeUndefined();
    expect(skipped.n).toBe(1);
  });
});
