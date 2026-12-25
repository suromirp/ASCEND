import { describe, it, expect } from 'vitest';
import { previewProposal } from './proposalPreview';
import { prescriptionSummary } from './changeImpact';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import type { PlanChangeItem } from '../../models/planChange';

const { templates } = buildDefaultProgramData();
const s = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-10-26', status: 'planned', order: 0 });
const week = [s('a', 'tpl_upper_a', '2026-10-27'), s('b', 'tpl_lower_a', '2026-10-28'), s('t', 'tpl_test_run', '2026-10-29'), s('r', 'tpl_herstel', '2026-10-29'), s('c', 'tpl_upper_b', '2026-10-30')];

describe('the week as a proposal would leave it', () => {
  it('marks the moved test: away from Thursday, here on Tuesday, the rest unchanged; one summary line', () => {
    const move: PlanChangeItem = { plannedSessionId: 't', action: 'move', fromDate: '2026-10-29', toDate: '2026-10-27', reason: '', generatedBy: ['x'] };
    const { moves, weeks: [w] } = previewProposal([move], week, templates);
    expect(moves.map(({ sessionId: _id, isNew: _new, ...m }) => m)).toEqual([{ name: 'Testloop 5 km', action: 'move', from: '2026-10-29', to: '2026-10-27' }]);
    expect(w.weekStart).toBe('2026-10-26');
    const day = (d: string) => w.days.find((x) => x.date === d)!;
    expect(day('2026-10-27').entries.map((e) => [e.name, e.change])).toEqual([['Bovenlichaam A', undefined], ['Testloop 5 km', 'hierheen']]);
    expect(day('2026-10-29').entries.find((e) => e.name === 'Testloop 5 km')).toMatchObject({ change: 'weg', otherDate: '2026-10-27' });
    expect(day('2026-10-29').entries.some((e) => e.type === 'recovery' && !e.change)).toBe(true);
    expect(day('2026-10-28').changed).toBe(false);
    // Nothing in the input was changed.
    expect(week.find((x) => x.id === 't')!.scheduledDate).toBe('2026-10-29');
  });

  it('shows what the rest of the planning run does with it too (the proefrun)', () => {
    const move: PlanChangeItem = { plannedSessionId: 't', action: 'move', fromDate: '2026-10-29', toDate: '2026-10-28', reason: '', generatedBy: ['x'] };
    // The planning run moves the leg day off the day of the test, as the race block would.
    const pass = (list: PlannedSession[]) => list.map((x) => (x.id === 'b' ? { ...x, scheduledDate: '2026-10-30' } : x));
    const { moves } = previewProposal([move], week, templates, pass);
    expect(moves.map(({ sessionId: _id, isNew: _new, ...m }) => m)).toEqual([
      { name: 'Benen A (zwaar)', action: 'move', from: '2026-10-28', to: '2026-10-30' },
      { name: 'Testloop 5 km', action: 'move', from: '2026-10-29', to: '2026-10-28' },
    ]);
  });

  it('shows a removal struck through, and nothing for content-only changes', () => {
    const remove: PlanChangeItem = { plannedSessionId: 'c', action: 'remove', reason: '', generatedBy: ['x'] };
    const { moves, weeks: [w] } = previewProposal([remove], week, templates);
    expect(moves.map(({ sessionId: _id, isNew: _new, ...m }) => m)).toEqual([{ name: 'Bovenlichaam B', action: 'remove', from: '2026-10-30' }]);
    expect(w.days.find((d) => d.date === '2026-10-30')!.entries).toEqual([{ name: 'Bovenlichaam B', type: 'strength', templateId: 'tpl_upper_b', plannedMinutes: undefined, change: 'vervalt' }]);
    expect(previewProposal([{ plannedSessionId: 'c', action: 'replace', reason: '', generatedBy: ['x'] }], week, templates).weeks).toEqual([]);
  });

  it('shows a training that becomes another one on the same day (a long run that becomes a mountain hike)', () => {
    const plan = [...week, s('l', 'tpl_long_run', '2026-11-01')];
    const change: PlanChangeItem = { plannedSessionId: 'l', action: 'move', fromDate: '2026-11-01', toDate: '2026-11-01', templateId: 'tpl_mountain_hike', restore: true };
    const { moves, weeks: [w] } = previewProposal([change], plan, templates);
    expect(moves.map(({ sessionId: _id, isNew: _new, ...m }) => m)).toEqual([{ name: 'Lange duurloop', action: 'change', to: '2026-11-01', newName: 'Bergtocht' }]);
    expect(w.days.find((d) => d.date === '2026-11-01')!.entries[0]).toMatchObject({ name: 'Bergtocht', change: 'anders', otherName: 'Lange duurloop' });
  });
});

describe('a training that becomes a rest day', () => {
  it('keeps its own name before the change', () => {
    const items: PlanChangeItem[] = [{ plannedSessionId: 'b', action: 'move', toDate: '2026-10-28', templateId: 'tpl_herstel', reason: '', generatedBy: ['test'] }];
    const [move] = previewProposal(items, week, templates).moves;
    expect(move).toMatchObject({ action: 'change', name: 'Benen A (zwaar)', newName: 'Rustdag', newRest: true });
    expect(move.rest).toBeUndefined();
  });
});

describe('the notice after the weekly prescription', () => {
  const item = (action: PlanChangeItem['action']): PlanChangeItem => ({ action, reason: '', generatedBy: ['x'] });
  it('does not call content adjustments "85 sessies aangepast"', () => {
    expect(prescriptionSummary(Array.from({ length: 85 }, () => item('replace')))).toBe('De inhoud van 85 trainingen in de komende weken bijgesteld');
    expect(prescriptionSummary([item('remove'), item('replace'), item('replace')])).toBe('1 training verplaatst, toegevoegd of vervallen, de inhoud van 2 trainingen in de komende weken bijgesteld');
  });
});
