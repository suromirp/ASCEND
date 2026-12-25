import { describe, expect, it } from 'vitest';
import { searchSettings } from './settingsSearch';
import { SETTINGS_INDEX } from '../../data/settingsIndex';
import { placementOf } from '../../data/settingsLayout';

const GROUP = Object.values(import.meta.glob<string>('../../components/settings/groups/ForgeGroup.tsx', { query: '?raw', import: 'default', eager: true }))[0] ?? '';

describe('IJkset, the place in Instellingen', () => {
  it('"ijkset" finds the row on the Forge page, not in a sheet', () => {
    expect(searchSettings('ijkset', SETTINGS_INDEX)[0]?.item.id).toBe('forge-ijkset');
    expect(placementOf('forge-ijkset')).toEqual({ page: 'forge', row: 'forge-ijkset' });
    expect(placementOf('forge-stapvoorstel')).toEqual({ page: 'laat-zien', row: 'forge-stapvoorstel' });
  });

  it('the group shows the row under Voorstellen and the sheet Bij het invullen no longer', () => {
    const src = GROUP;
    expect(src).not.toBe('');
    const fill = src.slice(src.indexOf("sheet === 'bundel-invullen'"), src.indexOf("sheet === 'forge-tijdsgrens'"));
    expect(fill).not.toContain('forge-ijkset');
    expect(src.indexOf('id="forge-ijkset"')).toBeGreaterThan(src.indexOf('id="bundel-weergave"'));
    expect(src.indexOf('id="forge-ijkset"')).toBeLessThan(src.indexOf('title="In de sportschool"'));
  });

  it('"ziek" and "per week" find the IJkset again', () => {
    for (const q of ['ziek', 'per week']) {
      expect(searchSettings(q, SETTINGS_INDEX).map((r) => r.item.id), q).toContain('forge-ijkset');
    }
  });
});
