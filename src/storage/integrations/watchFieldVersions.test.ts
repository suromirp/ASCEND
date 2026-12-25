import { describe, expect, it } from 'vitest';
import { cleanSettings } from './backupClean/cleanSettings';
import { resolveVersion, resolveWatchModel } from '../../engine/integrations/watchFields';

describe('data fields for your watch in a backup', () => {
  const good = { pages: [['hrZone', 'heartRate', 'cadence'], ['distance']] };

  it('an old backup without the fields stays as it is', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ stravaText: true }, skipped)!;
    expect('watchFieldsShown' in out || 'watchModel' in out || 'watchFieldVersions' in out).toBe(false);
    expect(skipped.n).toBe(0);
  });

  it('keeps valid values, also through export and import', () => {
    const skipped = { n: 0 };
    const settings = { watchFieldsShown: false, watchModel: 'fr255', watchFieldVersions: { zone2: { v2: good }, hills: { v3: good } } };
    const out = cleanSettings(JSON.parse(JSON.stringify(settings)), skipped)!;
    expect(out).toMatchObject(settings);
    expect(skipped.n).toBe(0);
  });

  it('a broken value drops out and is counted', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ watchFieldsShown: 'ja', watchModel: 'onbekend', watchFieldVersions: { zone2: { v2: good, v3: { pages: 'kapot' } }, onzin: 3 } }, skipped)!;
    expect('watchFieldsShown' in out).toBe(false);
    expect('watchModel' in out).toBe(false);
    expect(out.watchFieldVersions).toEqual({ zone2: { v2: good } });
    expect(skipped.n).toBe(3);
  });

  it('completely broken: the field is gone', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ watchFieldVersions: 'kapot' }, skipped)!;
    expect('watchFieldVersions' in out).toBe(false);
    expect(skipped.n).toBe(1);
  });

  it('a field the model does not know stays in the backup and is replaced on reading', () => {
    const skipped = { n: 0 };
    const out = cleanSettings({ watchFieldVersions: { zone2: { v2: { pages: [['heartRate', 'veldVanLater']] } } } }, skipped)!;
    expect(skipped.n).toBe(0);
    expect(out.watchFieldVersions?.zone2?.v2?.pages[0]).toEqual(['heartRate', 'veldVanLater']);
    const read = resolveVersion(out.watchFieldVersions, 'zone2', 'v2', resolveWatchModel(out.watchModel))!;
    expect(read.replaced).toBe(1);
    expect(read.version.pages[0][0]).toBe('heartRate');
    expect(read.version.pages[0][1]).not.toBe('veldVanLater');
  });
});
