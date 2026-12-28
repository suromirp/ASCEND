import { describe, expect, it } from 'vitest';
import type { ExercisePrescription } from '../../../models/training';
import { strengthBlockText } from '../../../text/strengthBlock';
import { ORDER_SINCE, orderNotice } from './orderNotice';

const slot = (id: string, exerciseName: string): ExercisePrescription => ({ id, exerciseName, sets: 3, reps: '6-10', priority: 'accessory' });
const press = slot('a', 'Pin-Loaded Machine Chest Press');
const bench = slot('b', 'Dumbbell Bench Press');
const pull = slot('c', 'Underhand Grip Cable Lat Pulldown');
const templates = [{ id: 'tpl_kb_x_1', exercises: [press, bench, pull] }, { id: 'tpl_kb_x_2', exercises: [press, pull] }];
const base = {
  given: ['a', 'b', 'c'], order: ['a', 'c', 'b'], templateId: 'tpl_kb_x_1', templates, logs: [],
  block: { createdAt: '2026-12-01T10:00:00.000Z', sessionTemplateIds: ['tpl_kb_x_1', 'tpl_kb_x_2'] },
};
const log = (templateId: string, completedAt: string) => ({ templateId, completedAt });
const LATER = '2026-12-30T18:00:00.000Z';

describe('the line that the order changed', () => {
  it('stands above the first training that changed in a block that already ran', () => {
    expect(orderNotice(base)).toBe(strengthBlockText.orderChanged);
    expect(orderNotice({ ...base, logs: [log('tpl_kb_x_1', '2026-12-20T18:00:00.000Z')] })).toBe(strengthBlockText.orderChanged);
  });
  it('is gone once you finished such a training, and waits when the one you did had not changed', () => {
    expect(orderNotice({ ...base, logs: [log('tpl_kb_x_1', LATER)] })).toBeUndefined();
    expect(orderNotice({ ...base, logs: [log('tpl_kb_x_2', LATER)] })).toBe(strengthBlockText.orderChanged);
  });
  it('is not there in a new block, without a block, or for another training', () => {
    expect(orderNotice({ ...base, block: { ...base.block, createdAt: ORDER_SINCE } })).toBeUndefined();
    expect(orderNotice({ ...base, block: undefined })).toBeUndefined();
    expect(orderNotice({ ...base, templateId: 'tpl_kb_y_1' })).toBeUndefined();
  });
  it('is not there when nothing changed places, or when the training was already under way', () => {
    expect(orderNotice({ ...base, order: ['a', 'b', 'c'] })).toBeUndefined();
    expect(orderNotice({ ...base, given: ['a', 'c'], order: ['a', 'c', 'b'] })).toBeUndefined();
    expect(orderNotice({ ...base, order: undefined })).toBeUndefined();
  });
});
