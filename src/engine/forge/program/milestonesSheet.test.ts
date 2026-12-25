import { describe, expect, it } from 'vitest';
import type { StrengthMilestoneRow } from '../../../models/strengthMilestone';
import {
  AFTER_TRAINING_MAX, FIGURE_SAVE_FAILED, FIGURE_SHEET_LINE, MILESTONES_EMPTY, MILESTONES_FAILED, MILESTONES_TITLE, MILESTONES_TOOL_NOTE,
  afterTrainingLines, latestMilestoneLine, milestoneInputFrom, milestonesView,
} from './milestonesSheet';

const TODAY = '2026-12-07';
const row = (id: string, milestoneId: string, clearedDate: string, log: string, extra: Partial<StrengthMilestoneRow> = {}): StrengthMilestoneRow =>
  ({ id, milestoneId, clearedDate, sourceSessionLogId: log, ...extra });

describe('sheet Mijlpalen', () => {
  it('without rows it is empty and asks for man or woman with an unknown figure', () => {
    const v = milestonesView({ rows: [], logs: [], weights: [], figure: undefined, today: TODAY });
    expect(v.empty).toBe(true);
    expect(v.figureAsk).toBeTruthy();
    expect(v.cleared).toEqual([]);
    expect(v.toolNote).toBe(MILESTONES_TOOL_NOTE);
  });

  it('with a known figure it asks nothing', () => {
    expect(milestonesView({ rows: [], logs: [], weights: [], figure: 'man', today: TODAY }).figureAsk).toBeUndefined();
  });

  it('the newest is on top and the row on Forge names it', () => {
    const rows = [
      row('volhouden:10', 'volhouden:10', '2026-11-01', 'a'),
      row('lift:squat:1|man', 'lift:squat:1', '2026-12-03', 'b', { weightKg: 100, reps: 5, figure: 'man' }),
    ];
    const v = milestonesView({ rows, logs: [], weights: [], figure: 'man', today: TODAY });
    expect(v.cleared.map((c) => c.id)).toEqual(['lift:squat:1|man', 'volhouden:10']);
    expect(latestMilestoneLine(rows, TODAY)).toMatch(/^Squat: 100 kg voor 5, /);
    expect(latestMilestoneLine([], TODAY)).toBeUndefined();
  });

  it('the lines after a training: only of this log and at most two', () => {
    const added = [
      row('v1', 'volhouden:10', '2026-12-07', 'dit'),
      row('v2', 'volhouden:25', '2026-12-07', 'dit'),
      row('v3', 'volhouden:50', '2026-12-07', 'dit'),
      row('v4', 'volhouden:100', '2026-12-06', 'ander'),
    ];
    const lines = afterTrainingLines(added, 'dit');
    expect(lines.length).toBeLessThanOrEqual(AFTER_TRAINING_MAX);
    expect(lines.length).toBeGreaterThan(0);
    expect(afterTrainingLines(added, 'niemand')).toEqual([]);
  });

  it('the input follows the settings: without a figure no figure', () => {
    const input = milestoneInputFrom({ logs: [], settings: {}, strategies: [{ startDate: '2026-10-01', plannedEndDate: '2026-11-26' }], today: TODAY });
    expect(input.figure).toBeUndefined();
    expect(input.blocks).toEqual([{ startDate: '2026-10-01', plannedEndDate: '2026-11-26' }]);
    expect(milestoneInputFrom({ logs: [], settings: { figure: 'vrouw' }, strategies: [], today: TODAY }).figure).toBe('vrouw');
  });

  it('all sentences keep to the voice: no level, rank, points, your max or dashes', () => {
    const v = milestonesView({ rows: [], logs: [], weights: [], figure: undefined, today: TODAY });
    for (const t of [MILESTONES_TITLE, MILESTONES_EMPTY, MILESTONES_FAILED, MILESTONES_TOOL_NOTE, FIGURE_SHEET_LINE, FIGURE_SAVE_FAILED, v.figureAsk ?? '', ...v.upcoming]) {
      expect(t, t).not.toMatch(/\b(level|rang|punten)\b|je max/i);
      expect(t, t).not.toMatch(/[–—]/);
    }
  });
});
