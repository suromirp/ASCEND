import { describe, expect, it } from 'vitest';
import { FORGE } from '../../../engine/settings/settingsDefs/forge';
import sheet from './ForgeSettingsSheet.tsx?raw';

// The sheet reads the same declarations as the settings page. The scan takes the rows from the sheet itself, so that
// a renamed id in the declarations fails here.
describe('Forge settings in a sheet while training', () => {
  it('has eight rows, each a declaration of the group Forge', () => {
    const rows = [...sheet.matchAll(/<SummaryRow id="([^"]+)"/g)].map((m) => m[1]);
    expect(rows).toEqual(['forge-rust', 'forge-signaal', 'forge-volume', 'forge-schijven', 'forge-1rm', 'forge-bijsturen', 'forge-uitleg-open', 'forge-plaatjes']);
    const ids = new Set(FORGE.map((d) => d.id));
    for (const id of rows) expect(ids.has(id)).toBe(true);
  });
});
