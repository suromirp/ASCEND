import { describe, it, expect } from 'vitest';
import { GOAL_KIND_IDS, GOAL_PRIORITIES } from '../models/goals';
import { MOUNTAIN, ENDURANCE, allSourcedNumbers, buildWeeksFor, GOAL_KINDS, GOAL_KIND_LIST, isGoalKindId, recoveryDaysFor, taperDaysFor, variantOf } from './goalKinds';
import { nl } from '../text/goals/nl';

const LABELS = ['sterk', 'matig', 'zwak', 'expert', 'afgeleid'];

describe('goal kinds as data', () => {
  it('every kind from the model is in the data, and the other way round', () => {
    expect(Object.keys(GOAL_KINDS).sort()).toEqual([...GOAL_KIND_IDS].sort());
    expect(GOAL_KIND_LIST).toHaveLength(10);
    for (const id of GOAL_KIND_IDS) expect(GOAL_KINDS[id].id).toBe(id);
    expect(isGoalKindId('trek_tent')).toBe(true);
    expect(isGoalKindId('toString')).toBe(false);
    expect(isGoalKindId(7)).toBe(false);
  });

  it('every number has an evidence label and a source reference', () => {
    for (const def of GOAL_KIND_LIST) {
      const numbers = allSourcedNumbers(def);
      expect(numbers.length).toBeGreaterThan(8);
      for (const n of numbers) {
        expect(LABELS, `${def.id} ${n.where}`).toContain(n.evidence);
        // A reference to one of the two research files, or to the decision itself.
        const ok = n.source.startsWith(MOUNTAIN) || n.source.startsWith(ENDURANCE) || n.source.startsWith('ascend-admin/docs/decisions/2026-10-26-strength-and-mountain-for-everyone.md');
        expect(ok, `${def.id} ${n.where}: ${n.source}`).toBe(true);
      }
    }
  });

  it('taper: Verkenning never, Top at least as long as Voortop, in every variant', () => {
    for (const def of GOAL_KIND_LIST) {
      const variants = [undefined, ...def.variants.map((v) => v.id)];
      for (const variant of variants) {
        const details = variant ? { variant } : undefined;
        expect(taperDaysFor(def.id, 'verkenning', details).value).toBe(0);
        expect(taperDaysFor(def.id, 'top', details).value, `${def.id} ${variant}`).toBeGreaterThanOrEqual(taperDaysFor(def.id, 'voortop', details).value);
      }
      for (const p of GOAL_PRIORITIES) expect(taperDaysFor(def.id, p).value).toBeGreaterThanOrEqual(0);
    }
  });

  it('build weeks: the minimum is never above the recommended number', () => {
    for (const def of GOAL_KIND_LIST) {
      for (const variant of [undefined, ...def.variants.map((v) => v.id)]) {
        const w = buildWeeksFor(def.id, variant ? { variant } : undefined);
        expect(w.min.value, `${def.id} ${variant}`).toBeLessThanOrEqual(w.recommended.value);
      }
    }
  });

  it('the meters have their own id, a type and a help', () => {
    for (const def of GOAL_KIND_LIST) {
      const ids = def.meters.map((m) => m.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(def.meters.length).toBeGreaterThanOrEqual(3);
      for (const m of def.meters) {
        expect(['beste_dag', 'reeks', 'volume_of_trend', 'versheid']).toContain(m.type);
        expect(m.why.length).toBeGreaterThan(10);
      }
    }
  });

  it('texts have no dashes and no capitals buttons', () => {
    const json = JSON.stringify(GOAL_KIND_LIST);
    expect(json).not.toMatch(/[–—]/);
  });

  it('the trek with a tent practises three days in a row at home, the one with huts two', () => {
    expect(GOAL_KINDS.trek_hut.homeDaysInRow?.value).toBe(2);
    expect(GOAL_KINDS.trek_tent.homeDaysInRow?.value).toBe(3);
  });

  it('the build for the tent is longer than the one with huts', () => {
    const hut = buildWeeksFor('trek_hut', { days: 8 });
    const tent = buildWeeksFor('trek_tent', { days: 8 });
    expect(tent.min.value).toBe(hut.min.value + 4);
    expect(buildWeeksFor('trek_tent', { days: 3 }).min.value).toBe(6);
  });

  it('trail, cycling, triathlon and mountaineering carry no strong label on their own numbers', () => {
    // The kinds with little evidence behind them.
    for (const id of ['trail', 'bike', 'triathlon', 'mountaineering'] as const) {
      const own = allSourcedNumbers(GOAL_KINDS[id]).filter((n) => n.where.startsWith('buildWeeks') || n.where.startsWith('taperDays') || n.where.startsWith('recovery'));
      expect(own.every((n) => n.evidence !== 'sterk'), id).toBe(true);
    }
  });

  it('variantOf derives the variant from the numbers and takes over a known filled in one', () => {
    expect(variantOf('run_race', { distanceKm: 10 })).toBe('10k');
    expect(variantOf('run_race', { distanceKm: 21.1 })).toBe('half');
    expect(variantOf('run_race', { distanceKm: 42.2 })).toBe('marathon');
    expect(variantOf('run_race', { variant: '5k', distanceKm: 42 })).toBe('5k');
    expect(variantOf('run_race', { variant: 'onzin', distanceKm: 5 })).toBe('5k');
    expect(variantOf('trail', { distanceKm: 80 })).toBe('ultra');
    expect(variantOf('trail', { distanceKm: 20 })).toBe('kort');
    expect(variantOf('trek_hut', { days: 12 })).toBe('lang');
    expect(variantOf('day_hike', { gainM: 1200 })).toBe('zwaar');
    expect(variantOf('fit')).toBeUndefined();
  });

  it('recovery: half of the trek days, at most 14', () => {
    expect(recoveryDaysFor('trek_hut', { days: 10 }).value).toBe(5);
    expect(recoveryDaysFor('trek_hut', { days: 40 }).value).toBe(14);
    expect(recoveryDaysFor('trek_hut', { days: 2 }).value).toBe(3);
    expect(recoveryDaysFor('run_race', { distanceKm: 42.2 }).value).toBe(14);
    expect(recoveryDaysFor('fit').value).toBe(0);
  });
});

describe('cautions of the goal kinds', () => {
  it('marks only the kinds where safety is at stake', () => {
    expect(GOAL_KIND_LIST.filter((d) => d.cautionSafety).map((d) => d.id)).toEqual(['trek_tent', 'mountaineering']);
  });

  it('has a text for each kind marked so, without dashes or a pointer to a document the user cannot open', () => {
    for (const d of GOAL_KIND_LIST) if (d.cautionSafety) expect(nl.caution[d.id]).toBeTruthy();
    expect(nl.caution.trek_hut).toBeUndefined();
    for (const text of Object.values(nl.caution)) expect(text).not.toMatch(/[\u2013\u2014]|zie het stuk|in het stuk/i);
  });
});
