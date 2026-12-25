import { describe, expect, it } from 'vitest';
import { weekHeading, weekPositionLabel } from './weekLabel';
import { isBuildUpWeek } from './weekLoadChange';
import { setCalmStart } from '../today/calmStart';
import { layoutWaves, PHASE_WAVE_START } from '../planning/programLayout';
import { addDays, resolveProgramWeek } from '../../utils/dates';
import type { Program } from '../../models/program';

describe('weekPositionLabel', () => {
  it('counts the week within the phase, with the phase first', () => {
    const position = { weekInPhase: 2, phase: { name: 'OPBOUW', weekCount: 18 } } as never;
    expect(weekPositionLabel(position)).toBe('Opbouw, week 2 van 18');
    expect(weekPositionLabel({ weekInPhase: 1, phase: { name: 'NAAR DE START', weekCount: 2 } } as never)).toBe('Naar de start, week 1 van 2');
  });
});

describe('weekHeading', () => {
  const phased = (weekInPhase: number) => ({ weekInPhase, weekInProgram: 1, phase: { id: 'phase_1', name: 'Basisfase', weekCount: 4 } }) as never;
  const START = '2026-10-26';
  const wave = (light: boolean): Program => ({ id: 'p', name: 'P', startDate: START, phases: layoutWaves(START, START, 12, START, 0, { length: 4, light }) });

  it('without a position the heading stays "Week" and the line is empty', () => {
    expect(weekHeading(null)).toEqual({ title: 'Week', line: '' });
    expect(weekHeading(undefined)).toEqual({ title: 'Week', line: '' });
  });

  it('the big number is the week in the phase, the small line names the phase and its length without repeating the week number', () => {
    expect(weekHeading(phased(1))).toEqual({ title: 'Week', number: 1, line: 'Basisfase van 4 weken' });
    expect(weekHeading(phased(4))).toEqual({ title: 'Week', number: 4, line: 'Basisfase van 4 weken' });
    expect(weekHeading({ weekInPhase: 1, weekInProgram: 1, phase: { id: 'x', name: 'NAAR DE START', weekCount: 1 } } as never).line).toBe('Naar de start van 1 week');
  });

  it('the same week and phase as the text on Vandaag', () => {
    const p = phased(3);
    const h = weekHeading(p);
    expect(weekPositionLabel(p)).toBe(`Basisfase, week ${h.number} van 4`);
  });

  it('in a wave the line holds the wave\'s text', () => {
    expect(weekHeading(resolveProgramWeek(wave(true), addDays(START, 7 * 5)))).toEqual({ title: 'Week', number: 2, line: 'van 4 van je golf' });
  });

  it('a fixed week without a light week says "Je vaste week"', () => {
    expect(weekHeading(resolveProgramWeek(wave(false), START))).toEqual({ title: 'Je vaste week', line: '' });
  });
});

describe('a week of a build-up', () => {
  const position = (phase: object) => ({ weekInPhase: 4, phase } as unknown as Parameters<typeof isBuildUpWeek>[0]);

  it('is one in the quiet phases, so no screen calls it a rest week', () => {
    expect(isBuildUpWeek(position({ id: 'phase_1', racePhase: 'calm' }), '2027-01-11')).toBe(true);
    expect(isBuildUpWeek(position({ id: PHASE_WAVE_START }), '2027-01-11')).toBe(true);
    expect(isBuildUpWeek(position({ id: 'phase_1' }), '2027-01-11')).toBe(false);
  });

  it('is one in the four walking weeks of a ladder', () => {
    setCalmStart('2026-12-21', { start: '2026-12-21', races: [] });
    try {
      expect(isBuildUpWeek(position({ id: 'phase_1' }), '2027-01-11')).toBe(true);
      expect(isBuildUpWeek(position({ id: 'phase_1' }), '2027-01-18')).toBe(false);
    } finally {
      setCalmStart(undefined);
    }
  });
});
