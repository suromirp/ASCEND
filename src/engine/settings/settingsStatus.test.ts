import { describe, expect, it } from 'vitest';
import { backupAge, backupAgoText, backupNeedsAttention } from './settingsAttention';
import { backupSpoken, directionStatus, goalTitle, shortGoalName, statusCells, type StatusFacts } from './settingsStatus';

const TODAY = '2026-10-22';

const base: StatusFacts = {
  today: TODAY,
  position: { weekInProgram: 9, totalWeeks: 45, phaseName: 'OPBOUW', phaseWeek: 3, phaseWeeks: 18 },
  goal: { name: 'GR5 / ALPENKLAAR', date: '2027-07-04' },
  lastExportedAt: '2026-10-10T09:00:00.000Z',
};

describe('backupAge', () => {
  it('never, old or in order', () => {
    expect(backupAge(undefined, TODAY)).toEqual({ days: null, level: 'never' });
    expect(backupAge('2026-10-10T09:00:00.000Z', TODAY)).toEqual({ days: 12, level: 'old' });
    expect(backupAge('2026-10-15T09:00:00.000Z', TODAY)).toEqual({ days: 7, level: 'ok' });
    expect(backupAge('2026-10-14T09:00:00.000Z', TODAY)).toEqual({ days: 8, level: 'old' });
    expect(backupAge('2026-10-22T07:00:00.000Z', TODAY)).toEqual({ days: 0, level: 'ok' });
  });

  it('a backup from the future counts as today', () => {
    expect(backupAge('2026-10-30T09:00:00.000Z', TODAY).days).toBe(0);
  });

  it('words for the age, and what asks for attention', () => {
    expect(backupAgoText(backupAge(undefined, TODAY))).toBe('Nog nooit');
    expect(backupAgoText(backupAge('2026-10-22T07:00:00.000Z', TODAY))).toBe('Vandaag');
    expect(backupAgoText(backupAge('2026-10-21T07:00:00.000Z', TODAY))).toBe('Gisteren');
    expect(backupAgoText(backupAge('2026-10-10T07:00:00.000Z', TODAY))).toBe('12 dagen geleden');
    expect(backupNeedsAttention(backupAge(undefined, TODAY))).toBe(true);
    expect(backupNeedsAttention(backupAge('2026-10-10T07:00:00.000Z', TODAY))).toBe(true);
    expect(backupNeedsAttention(backupAge('2026-10-20T07:00:00.000Z', TODAY))).toBe(false);
  });
});

describe('statusCells', () => {
  it('phase, goal and an old backup in gold', () => {
    const [phase, goalCell, backup] = statusCells(base);
    expect(phase).toMatchObject({ label: 'Fase', value: 'Opbouw', detail: 'week 3 van 18', attention: false });
    expect(goalCell).toMatchObject({ label: 'Doel', value: 'GR5', detail: 'nog 255 dagen', attention: false });
    expect(backup).toMatchObject({ label: 'Back-up', value: '12 dagen', detail: 'Nu maken', attention: true });
  });

  it('a recent backup gets no gold', () => {
    const [, , backup] = statusCells({ ...base, lastExportedAt: '2026-10-20T09:00:00.000Z' });
    expect(backup).toMatchObject({ value: '2 dagen', attention: false });
    expect(backup.detail).not.toBe('Nu maken');
  });

  it('a new device: no goal, no backup yet', () => {
    const [phase, goalCell, backup] = statusCells({ ...base, position: null, goal: null, lastExportedAt: undefined });
    expect(phase).toMatchObject({ value: 'Geen', dim: true });
    expect(goalCell).toMatchObject({ value: 'Geen', detail: 'kies een doel', dim: true });
    expect(backup).toMatchObject({ value: 'Nog nooit', detail: 'Nu maken', attention: true });
  });

  it('without a goal the first box shows the direction instead of a phase', () => {
    const direction = directionStatus({ direction: 'maintain', directionStart: '2026-10-12' }, TODAY);
    expect(direction).toMatchObject({ label: 'Fit blijven', chosen: true });
    expect(direction.detail).toMatch(/^golf, week \d van \d$/);
    const [first] = statusCells({ ...base, position: null, goal: null, direction });
    expect(first).toMatchObject({ key: 'richting', label: 'Richting', value: 'Fit blijven', dim: false });
    expect(first.target).toEqual({ page: 'doel', row: 'richting', sheet: true });
  });

  it('a direction that is not chosen yet is dimmed, a goal always wins', () => {
    const direction = directionStatus({}, TODAY);
    expect(direction.chosen).toBe(false);
    expect(statusCells({ ...base, goal: null, direction })[0]).toMatchObject({ key: 'richting', dim: true });
    expect(statusCells({ ...base, direction })[0].key).toBe('fase');
  });

  it('every box says where you change it', () => {
    const [phase, goalCell, backup] = statusCells(base);
    expect(phase.target).toEqual({ page: 'doel', row: 'programma', sheet: true });
    expect(goalCell.target).toEqual({ page: 'doel', row: 'doelen' });
    expect(backup.target).toEqual({ page: 'app', row: 'backup', sheet: true });
  });

  it('one day before the goal', () => {
    expect(statusCells({ ...base, goal: { name: 'GR5', date: '2026-10-23' } })[1].detail).toBe('nog 1 dag');
  });

  it('the sentence for screen readers', () => {
    expect(backupSpoken('2026-10-10T09:00:00.000Z', TODAY)).toBe('Back-up: 12 dagen geleden, nu maken');
    expect(backupSpoken('2026-10-21T09:00:00.000Z', TODAY)).toBe('Back-up: gisteren');
  });
});

describe('shortGoalName', () => {
  it('keeps a goal name short enough for a box', () => {
    expect(shortGoalName('GR5 / ALPENKLAAR')).toBe('GR5');
    expect(shortGoalName('Marathon')).toBe('Marathon');
    expect(shortGoalName('Mont Blanc rondom')).toBe('Mont');
    expect(shortGoalName('Dolomietenhoogroute')).toBe('Dolomiete…');
  });
});

describe('a race goal stays readable', () => {
  it('says what the goal is in the narrow box, never a bare number or a cut word', () => {
    expect(shortGoalName('Hardloopwedstrijd')).toBe('Wedstrijd');
    expect(shortGoalName('5 km wedstrijd')).toBe('5 km');
    expect(shortGoalName('10 km wedstrijd')).toBe('10 km');
    expect(shortGoalName('Halve marathon')).toBe('Halve');
    expect(shortGoalName('Hele marathon')).toBe('Marathon');
    expect(shortGoalName('Trailrun 30 km')).toBe('Trailrun');
    expect(shortGoalName('10 kilometer')).toBe('10 km');
    expect(shortGoalName('15 km door het bos')).toBe('15 km');
    expect(shortGoalName('4 daagse Nijmegen')).toBe('4 daagse');
  });

  it('keeps the whole name where there is room', () => {
    expect(goalTitle('10 km wedstrijd')).toBe('10 km wedstrijd');
    expect(goalTitle('GR5 / ALPENKLAAR')).toBe('GR5');
  });
});
