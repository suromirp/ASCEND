import { describe, expect, it } from 'vitest';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { groundSettings, resolveMapBase, resolveMapGround, resolveMapPhoto } from '../../engine/route/routeMap';

// "Kaart" or "Luchtfoto" in a backup is optional, so no migration. Old or broken reads as
// "Kaart".
describe('Kaart or aerial photo in a backup', () => {
  it('an old backup without the field stays as it is and reads as Kaart', () => {
    const skipped = { n: 0 };
    const cleaned = cleanSettings({ routeMapBase: 'dark' }, skipped) as Record<string, unknown>;
    expect('routeMapPhoto' in cleaned).toBe(false);
    expect(skipped.n).toBe(0);
    expect(resolveMapPhoto(cleaned.routeMapPhoto)).toBe('map');
  });

  it('Luchtfoto stays; an unknown value drops out and counts as skipped', () => {
    expect((cleanSettings({ routeMapPhoto: 'photo' }, { n: 0 }) as Record<string, unknown>).routeMapPhoto).toBe('photo');
    const skipped = { n: 0 };
    const cleaned = cleanSettings({ routeMapPhoto: 'satelliet' }, skipped) as Record<string, unknown>;
    expect('routeMapPhoto' in cleaned).toBe(false);
    expect(skipped.n).toBe(1);
  });
});

describe('Ondergrond: one setting with four positions in two fields', () => {
  it('reads every old backup defensively', () => {
    expect(resolveMapGround({})).toBe('dark');
    expect(resolveMapGround({ routeMapBase: 'light' })).toBe('light');
    // An old backup with the aerial photo on keeps it, and the map behind stays light.
    expect(resolveMapGround({ routeMapBase: 'light', routeMapPhoto: 'photo' })).toBe('photo');
    expect(resolveMapBase('light')).toBe('light');
    // "Geen" wins: no tiles, no photo either.
    expect(resolveMapGround({ routeMapBase: 'none', routeMapPhoto: 'photo' })).toBe('none');
    expect(resolveMapGround({ routeMapBase: 'kaartje', routeMapPhoto: 'satelliet' })).toBe('dark');
  });

  it('a choice in Ondergrond keeps both fields', () => {
    expect(groundSettings('light', {})).toEqual({ routeMapBase: 'light', routeMapPhoto: undefined });
    expect(groundSettings('photo', { routeMapBase: 'light' })).toEqual({ routeMapPhoto: 'photo' });
    expect(groundSettings('photo', { routeMapBase: 'none' })).toEqual({ routeMapPhoto: 'photo', routeMapBase: undefined });
    expect(groundSettings('none', { routeMapBase: 'dark' })).toEqual({ routeMapBase: 'none', routeMapPhoto: undefined });
  });
});
