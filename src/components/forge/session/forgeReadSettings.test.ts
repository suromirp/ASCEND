import { describe, expect, it } from 'vitest';
import { PAGE_ROWS, isAdvancedRow, placementOf } from '../../../data/settingsLayout';
import readSheetSource from './ForgeReadSheet.tsx?raw';
import { FORGE_READ_LINES } from '../../../data/forgeReadLines';

describe('Afvinken telt als het doel and Hoeveel over after a set', () => {
  it('are no longer under Geavanceerd but a row of their own on the page Forge', () => {
    for (const id of ['forge-afvinken-doel', 'forge-rir-snel']) {
      expect(isAdvancedRow('forge', id), id).toBe(false);
      expect(PAGE_ROWS.forge.rows, id).toContain(id);
      expect(placementOf(id), id).toEqual({ page: 'forge', row: id });
    }
    expect(PAGE_ROWS.forge.advanced).not.toContain('forge-afvinken-doel');
  });
  it('are in the sheet Zo lees je dit, with the same storage as the settings page', () => {
    expect(readSheetSource).toContain('Afvinken telt als het doel');
    expect(readSheetSource).toContain('Hoeveel over na een set');
    expect(readSheetSource).toContain('assumedCounts');
    expect(readSheetSource).toContain('Gelaten doel telt als antwoord');
    expect(readSheetSource).toContain('leftCounts');
    expect(readSheetSource).toContain('quickRirMode');
    expect(readSheetSource).toContain('strengthModel');
    expect(readSheetSource).toContain('CHOICES.rirSnel');
  });
  it('the sheet explains F too', () => {
    expect(FORGE_READ_LINES.find((l) => l.head === 'F')?.text).toContain('Tot falen');
  });
});
