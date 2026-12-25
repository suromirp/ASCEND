import { describe, expect, it } from 'vitest';
import type { AppSettings } from '../../storage/core/database';
import { FIXED_SETTINGS, isOutOfSight } from './fixedSettings';
import { ADVICE_SPECS, resetPatch } from './settingsDiff';
import { DEFS } from './settingsDefs/index';

const fresh = {} as AppSettings;

describe('settings that are out of sight', () => {
  it('every id has a definition and a way to see a changed value', () => {
    const ruled = new Set(ADVICE_SPECS.map((s) => s.id));
    expect(FIXED_SETTINGS.filter((id) => !DEFS[id])).toEqual([]);
    expect(FIXED_SETTINGS.filter((id) => !ruled.has(id))).toEqual([]);
    expect(new Set(FIXED_SETTINGS).size).toBe(FIXED_SETTINGS.length);
  });

  it('a phone that never chose anything shows none of them', () => {
    expect(FIXED_SETTINGS.filter((id) => !isOutOfSight(id, fresh))).toEqual([]);
  });

  it('a value you chose yourself keeps its row, and the way back hides it again', () => {
    const own: AppSettings = { ...fresh, hrTimeMaxGapSec: 30, strengthModel: { forgeTrimOrder: 'vulgraad' } };
    expect(isOutOfSight('hartslag-gat', own)).toBe(false);
    expect(isOutOfSight('forge-inkorten', own)).toBe(false);
    const { now, plan } = resetPatch(own, ['hartslag-gat', 'forge-inkorten']);
    const back = { ...own, ...now, ...plan };
    expect(isOutOfSight('hartslag-gat', back)).toBe(true);
    expect(isOutOfSight('forge-inkorten', back)).toBe(true);
  });

  it('a stored value that changes behaviour is seen, also when it equals the advice of the choice', () => {
    expect(isOutOfSight('langer-voor-hoogte', { ...fresh, routeAscentLength: 1.3 })).toBe(false);
  });

  it('switches of questions and cards, and what leaves the phone, stay in sight', () => {
    for (const id of ['benen-na-test', 'korter-vandaag', 'rijden-advies', 'wat-oorzaak', 'forge-onderbreking', 'run-detail', 'run-detail-patronen', 'advies-blad', 'run-detail-advies', 'plek-onthouden', 'hoogte-bij-plekken', 'weer-plek', 'ochtend-backup']) {
      expect(isOutOfSight(id, fresh), id).toBe(false);
    }
  });
});
