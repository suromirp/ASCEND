import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { strengthTargetFor, reshapeStrength } from './directionStrength';
import { isStrengthTemplateId } from '../week/weekShape';

const templates = buildDefaultProgramData().templates;
const strengthIn = (days: Record<string, number>) => Object.keys(days).filter(isStrengthTemplateId);

describe('strengthTargetFor', () => {
  it('follows the direction and at most three, the number of strength templates', () => {
    expect(strengthTargetFor('stronger', {})).toBe(3);
    expect(strengthTargetFor('maintain', {})).toBe(2);
    expect(strengthTargetFor('improve', {})).toBe(2);
    expect(strengthTargetFor('easy', {})).toBe(1);
    expect(strengthTargetFor('easy', { strength: 4 })).toBe(3);
  });
});

describe('reshapeStrength', () => {
  it('a week with four times strength to three drops Benen B, not Bovenlichaam B', () => {
    const r = reshapeStrength({ templates, weekShape: { days: { tpl_upper_a: 2, tpl_lower_a: 3, tpl_upper_b: 5, tpl_lower_b: 6, tpl_herstel: 1 } }, target: 3 })!;
    expect(r.from).toBe(4);
    expect(r.to).toBe(3);
    expect(r.removed).toEqual(['tpl_lower_b']);
    expect(r.added).toEqual([]);
    expect(strengthIn(r.shape.days).sort()).toEqual(['tpl_lower_a', 'tpl_upper_a', 'tpl_upper_b']);
    expect(strengthTargetFor('stronger', { strength: 4 })).toBe(3);
  });

  it('leaves a week with the right number of strength untouched', () => {
    expect(reshapeStrength({ templates, weekShape: { days: { tpl_upper_a: 2, tpl_lower_a: 4, tpl_easy_run: 3, tpl_long_run: 6 } }, target: 2 })).toBeUndefined();
  });

  it('removes strength down to the goal, the last in the order first, and leaves the other days', () => {
    const r = reshapeStrength({ templates, weekShape: { days: { tpl_upper_a: 2, tpl_lower_a: 4, tpl_upper_b: 5, tpl_easy_run: 3, tpl_long_run: 6, tpl_herstel: 1 } }, target: 1 })!;
    expect(r.from).toBe(3);
    expect(r.to).toBe(1);
    expect(r.removed).toEqual(['tpl_upper_b', 'tpl_lower_a']);
    expect(r.added).toEqual([]);
    expect(r.shape.days).toEqual({ tpl_upper_a: 2, tpl_easy_run: 3, tpl_long_run: 6, tpl_herstel: 1 });
    expect(r.strategy).toEqual({ sessionsPerWeek: 1, keepFirst: ['tpl_upper_a'] });
    expect(r.target).toBe(1);
  });

  it('without an own week shape the normal pattern goes out, with everything on its fixed day', () => {
    const r = reshapeStrength({ templates, target: 2 })!;
    expect(r.from).toBe(3);
    expect(strengthIn(r.shape.days)).toHaveLength(2);
    expect(r.removed).toEqual(['tpl_upper_b']);
    expect(r.shape.days.tpl_long_run).toBeDefined();
    expect(r.shape.days.tpl_herstel).toBeDefined();
  });

  it('adds strength on a free day where you can, never on the rest day and never on a taken day', () => {
    const r = reshapeStrength({ templates, weekShape: { days: { tpl_upper_a: 2, tpl_easy_run: 4, tpl_long_run: 6, tpl_herstel: 1 }, allowed: [1, 2, 3, 4, 5, 6, 7] }, target: 3, restDay: 1 })!;
    expect(r.from).toBe(1);
    expect(r.to).toBe(3);
    expect(r.added).toEqual(['tpl_lower_a', 'tpl_upper_b']);
    const days = Object.entries(r.shape.days).filter(([id]) => id !== 'tpl_herstel').map(([, d]) => d);
    expect(new Set(days).size).toBe(days.length);
    expect(days).not.toContain(1);
    expect(r.shape.days.tpl_upper_a).toBe(2);
    expect(r.shape.allowed).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('puts strength only on days you can', () => {
    const r = reshapeStrength({ templates, weekShape: { days: { tpl_upper_a: 2, tpl_easy_run: 4, tpl_long_run: 7 }, allowed: [2, 4, 5, 7] }, target: 2 })!;
    expect(r.shape.days.tpl_lower_a).toBe(5);
  });

  it('changes nothing when there is no free day', () => {
    expect(reshapeStrength({ templates, weekShape: { days: { tpl_upper_a: 2, tpl_easy_run: 4, tpl_long_run: 7 }, allowed: [2, 4, 7] }, target: 2 })).toBeUndefined();
  });

  it('keeps a week without strength without strength', () => {
    expect(reshapeStrength({ templates, weekShape: { days: { tpl_easy_run: 2, tpl_long_run: 6 } }, target: 3 })).toBeUndefined();
  });

  it('describes what is added and what drops in normal sentences', () => {
    const r = reshapeStrength({ templates, weekShape: { days: { tpl_upper_a: 2, tpl_lower_a: 4, tpl_upper_b: 5, tpl_easy_run: 3, tpl_long_run: 6 } }, target: 1 })!;
    expect(r.lines[0]).toBe('Kracht gaat van 3 naar 1 keer per week.');
    expect(r.lines[1]).toMatch(/^Vervalt: /);
    expect(r.lines.join(' ')).not.toMatch(/[–—]/);
    const up = reshapeStrength({ templates, weekShape: { days: { tpl_upper_a: 2, tpl_easy_run: 4, tpl_long_run: 6 } }, target: 2 })!;
    expect(up.lines[0]).toBe('Kracht gaat van 1 naar 2 keer per week.');
    expect(up.lines[1]).toMatch(/^Erbij: .* op (maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\.$/);
  });

  it('never puts a leg-heavy template next to a leg-heavy day, also not across the weekend', () => {
    const r = reshapeStrength({ templates, weekShape: { days: { tpl_upper_a: 2, tpl_easy_run: 4, tpl_long_run: 7 }, allowed: [1, 2, 3, 4, 5, 6, 7] }, target: 2 })!;
    expect([1, 6]).not.toContain(r.shape.days.tpl_lower_a);
    expect([3, 5]).toContain(r.shape.days.tpl_lower_a);
    // Only Monday and Saturday are free, so it does not fit.
    expect(reshapeStrength({ templates, weekShape: { days: { tpl_upper_a: 2, tpl_easy_run: 3, tpl_long_run: 7, tpl_upper_b: 4 }, allowed: [1, 2, 3, 4, 6, 7] }, target: 4 })).toBeUndefined();
  });
});
