import { describe, expect, it } from 'vitest';
import { directionChangeLines, directionChangeTitle } from './directionChange';
import { DIRECTION_IDS } from '../../data/directions';

describe('directionChangeLines', () => {
  it('says the direction and the week in normal sentences', () => {
    const lines = directionChangeLines('maintain', {});
    expect(lines[0]).toBe('Richting: Fit blijven.');
    expect(lines[1]).toBe('Je week: 150 minuten en 2 keer kracht.');
    expect(lines.join(' ')).toMatch(/Geen bergtocht en geen rugzak/);
    expect(lines.join(' ')).toMatch(/Andere sporten die je doet tellen straks gewoon mee/);
  });

  it('names it when you choose below the guideline, without warning', () => {
    const lines = directionChangeLines('easy', {});
    expect(lines[1]).toBe('Je week: 90 minuten en 1 keer kracht. Dat is onder de richtlijn, en dat mag een keuze zijn.');
    expect(lines.join(' ')).toMatch(/herstelloop/);
  });

  it('follows your own week budget', () => {
    expect(directionChangeLines('maintain', { weekBudget: { minutes: 180 } })[1]).toBe('Je week: 180 minuten en 2 keer kracht.');
  });

  it('has a title per direction', () => {
    expect(directionChangeTitle('improve')).toBe('Richting: Fitter worden');
  });

  it('no dash characters and no exclamation marks', () => {
    for (const id of DIRECTION_IDS) expect(directionChangeLines(id, {}).join(' ')).not.toMatch(/[\u2013\u2014!]/);
  });
  it('with strength off names no strength and checks only the minutes', () => {
    const lines = directionChangeLines('easy', { strengthTraining: false });
    expect(lines[1]).toBe('Je week: 90 minuten. Dat is onder de richtlijn, en dat mag een keuze zijn.');
    expect(directionChangeLines('maintain', { strengthTraining: false })[1]).toBe('Je week: 150 minuten.');
    expect(lines[4]).toBe('Je week bestaat uit lopen. Andere sporten die je doet tellen straks gewoon mee.');
    expect(directionChangeLines('maintain', { strengthTraining: false }).join(' ')).not.toMatch(/kracht/i);
  });
  it('with Sterker worden and strength off does not say strength comes first', () => {
    const lines = directionChangeLines('stronger', { strengthTraining: false });
    expect(lines[2]).toBe('De duur loopt rustig mee en is elke vierde week wat korter.');
    expect(lines.join(' ')).not.toMatch(/kracht/i);
    expect(directionChangeLines('stronger', {})[2]).toContain('Kracht staat voorop');
  });
});

describe('a first week without a run', () => {
  it('names no minutes', () => {
    expect(directionChangeLines('stronger', {}, { strength: 3, days: 3, runs: false })[1]).toBe('Je week: 3 keer kracht.');
  });
});
