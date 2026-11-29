import { describe, expect, it } from 'vitest';
import { FORGE } from '../../engine/settingsDefs/forge';
import sheet from './ForgeSettingsSheet.tsx?raw';

// Het blad Instellen tijdens het trainen leest dezelfde verklaringen als de pagina: geen tweede kopie (I-34, keuze 5).
// De scan leest de rijen uit het blad zelf, zodat een hernoemd id in settingsDefs/forge.ts hier rood wordt.
describe('Forge-instellingen in een blad tijdens het trainen', () => {
  it('heeft acht rijen, elk een verklaring van de groep Forge', () => {
    const rows = [...sheet.matchAll(/<SummaryRow id="([^"]+)"/g)].map((m) => m[1]);
    expect(rows).toEqual(['forge-rust', 'forge-signaal', 'forge-volume', 'forge-schijven', 'forge-1rm', 'forge-bijsturen', 'forge-uitleg-open', 'forge-plaatjes']);
    const ids = new Set(FORGE.map((d) => d.id));
    for (const id of rows) expect(ids.has(id)).toBe(true);
  });
});
