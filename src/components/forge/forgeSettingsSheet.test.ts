import { describe, expect, it } from 'vitest';
import { FORGE } from '../../engine/settingsDefs/forge';
import { FORGE_WORKOUT_ROWS } from './forgeWorkoutRows';

// Het blad Instellen tijdens het trainen leest dezelfde verklaringen als de pagina: geen tweede kopie (I-34, keuze 5).
describe('Forge-instellingen in een blad tijdens het trainen', () => {
  it('heeft acht rijen, elk een verklaring van de groep Forge', () => {
    expect(FORGE_WORKOUT_ROWS).toHaveLength(8);
    const ids = new Set(FORGE.map((d) => d.id));
    for (const id of FORGE_WORKOUT_ROWS) expect(ids.has(id)).toBe(true);
  });
});
