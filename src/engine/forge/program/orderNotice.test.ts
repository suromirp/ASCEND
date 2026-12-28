import { describe, expect, it } from 'vitest';
import type { ExercisePrescription } from '../../../models/training';
import { strengthBlockText } from '../../../text/strengthBlock';
import { orderNotice } from './orderNotice';

const slot = (id: string, exerciseName: string): ExercisePrescription => ({ id, exerciseName, sets: 3, reps: '6-10', priority: 'accessory' });
const press = slot('a', 'Pin-Loaded Machine Chest Press');
const bench = slot('b', 'Dumbbell Bench Press');
const pull = slot('c', 'Underhand Grip Cable Lat Pulldown');
const templates = [{ id: 'tpl_kb_x_1', exercises: [press, bench, pull] }, { id: 'tpl_kb_x_2', exercises: [press, pull] }];
const log = (templateId: string, completedAt: string) => ({ templateId, completedAt });
const BEFORE = log('tpl_kb_x_1', '2026-12-20T18:00:00.000Z');
const LATER = '2026-12-30T18:00:00.000Z';
const base = { given: ['a', 'b', 'c'], order: ['a', 'c', 'b'], templateId: 'tpl_kb_x_1', templates, logs: [BEFORE] };

describe('the line that the order changed', () => {
  it('stands above a training you did before in the old order', () => {
    expect(orderNotice(base)).toBe(strengthBlockText.orderChanged);
  });
  it('is gone once you finished one that changed, and waits when the one you did had not changed', () => {
    expect(orderNotice({ ...base, logs: [BEFORE, log('tpl_kb_x_1', LATER)] })).toBeUndefined();
    expect(orderNotice({ ...base, logs: [BEFORE, log('tpl_kb_x_2', LATER)] })).toBe(strengthBlockText.orderChanged);
  });
  it('is gone after this training too when only its short version changed', () => {
    const short = { ...base, templateId: 'tpl_kb_x_2', given: ['a', 'c'], order: ['c', 'a'], logs: [log('tpl_kb_x_2', BEFORE.completedAt)] };
    expect(orderNotice(short)).toBe(strengthBlockText.orderChanged);
    expect(orderNotice({ ...short, logs: [...short.logs, log('tpl_kb_x_2', LATER)] })).toBeUndefined();
  });
  it('does not come in a new block, nor back in an adjusted one, whose trainings are new', () => {
    const adjusted = [{ id: 'tpl_kb_y_1', exercises: templates[0].exercises }];
    expect(orderNotice({ ...base, templateId: 'tpl_kb_y_1', templates: adjusted, logs: [] })).toBeUndefined();
    expect(orderNotice({ ...base, templateId: 'tpl_kb_y_1', templates: adjusted, logs: [BEFORE, log('tpl_kb_x_1', LATER)] })).toBeUndefined();
  });
  it('is not there when nothing changed places, or when the training was already under way', () => {
    expect(orderNotice({ ...base, order: ['a', 'b', 'c'] })).toBeUndefined();
    expect(orderNotice({ ...base, given: ['a', 'c'], order: ['a', 'c', 'b'] })).toBeUndefined();
    expect(orderNotice({ ...base, order: undefined })).toBeUndefined();
  });
});
