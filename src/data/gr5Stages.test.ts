import { describe, it, expect } from 'vitest';
import { GR5_SECTIONS, GR5_STAGES, stagesOfSection, STAGES_TAKEN_ON } from './gr5Stages';
import { BIVOUAC_REGIMES } from './gr5Bivouac';

describe('the 36 official stages', () => {
  it('there are 36, in four parts of 7, 10, 10 and 9', () => {
    expect(GR5_STAGES).toHaveLength(36);
    expect(GR5_SECTIONS.map((s) => stagesOfSection(s.id).length)).toEqual([7, 10, 10, 9]);
    expect(GR5_SECTIONS.map((s) => s.count)).toEqual([7, 10, 10, 9]);
  });

  it('are numbered consecutively from Saint-Gingolph to Nice', () => {
    GR5_STAGES.forEach((s, i) => {
      expect(s.overall).toBe(i + 1);
      expect(s.id).toBe(`t${s.section}e${s.number}`);
    });
    expect(GR5_STAGES[0].from).toBe('Saint-Gingolph');
    expect(GR5_STAGES[35].to).toBe('Nice');
  });

  it('give unknown as null and never as 0 or a guess', () => {
    const unknown = GR5_STAGES.filter((s) => s.km === null || s.up === null || s.down === null || s.minutes === null);
    expect(unknown.map((s) => s.id)).toEqual(['t2e6', 't3e1']);
    for (const s of GR5_STAGES) {
      for (const v of [s.km, s.up, s.down, s.minutes]) expect(v === null || v > 0).toBe(true);
    }
  });

  it('have the values that the report names as example', () => {
    const byId = Object.fromEntries(GR5_STAGES.map((s) => [s.id, s]));
    expect(byId.t2e6).toMatchObject({ km: 14.7, up: 1297 });
    expect(byId.t2e5).toMatchObject({ km: 22.2, down: 1398 });
    expect(byId.t2e10).toMatchObject({ km: 16.2, down: 1656 });
  });

  it('name where the site contradicts itself', () => {
    expect(GR5_STAGES.filter((s) => s.alt).map((s) => s.id)).toEqual(['t2e3', 't2e8', 't4e3']);
  });

  it('have a GPX per stage and only known bivouac areas', () => {
    for (const s of GR5_STAGES) {
      expect(s.gpx).toBe(`https://www.grande-traversee-alpes.com/wp-content/uploads/2026/02/GTA_troncon${s.section}_etape${s.number}.gpx`);
      for (const area of s.bivouac) expect(BIVOUAC_REGIMES[area]).toBeDefined();
    }
  });

  it('have a date of take-over', () => {
    expect(STAGES_TAKEN_ON).toBe('2026-10-22');
  });

  it('use no dash in any text', () => {
    expect(JSON.stringify([GR5_STAGES, BIVOUAC_REGIMES])).not.toMatch(/[–—]/);
  });
});
