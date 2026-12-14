import { describe, expect, it } from 'vitest';
import { PAGE_ROWS, isAdvancedRow, placementOf } from '../../data/settingsLayout';
import readSheetSource from './ForgeReadSheet.tsx?raw';
import { FORGE_READ_LINES } from '../../data/forgeReadLines';

// I-179: de twee keuzes bij Over zijn vindbaar vanuit Forge zelf (besluit 2026-11-29-forge-voorschrift-in-de-rij).
describe('Afvinken telt als het doel en Hoeveel over na een set', () => {
  it('staan niet meer onder Geavanceerd maar als eigen rij op de pagina Forge', () => {
    for (const id of ['forge-afvinken-doel', 'forge-rir-snel']) {
      expect(isAdvancedRow('forge', id), id).toBe(false);
      expect(PAGE_ROWS.forge.rows, id).toContain(id);
      expect(placementOf(id), id).toEqual({ page: 'forge', row: id });
    }
    expect(PAGE_ROWS.forge.advanced).not.toContain('forge-afvinken-doel');
  });
  it('staan in het blad Zo lees je dit, met dezelfde opslag als de instellingenpagina', () => {
    expect(readSheetSource).toContain('Afvinken telt als het doel');
    expect(readSheetSource).toContain('Hoeveel over na een set');
    expect(readSheetSource).toContain('assumedCounts');
    expect(readSheetSource).toContain('Gelaten doel telt als antwoord');
    expect(readSheetSource).toContain('leftCounts');
    expect(readSheetSource).toContain('quickRirMode');
    expect(readSheetSource).toContain('strengthModel');
    expect(readSheetSource).toContain('CHOICES.rirSnel');
  });
  it('het blad legt ook F uit', () => {
    expect(FORGE_READ_LINES.find((l) => l.head === 'F')?.text).toContain('Tot falen');
  });
});
