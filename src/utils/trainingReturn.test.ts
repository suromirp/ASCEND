import { describe, expect, it } from 'vitest';
import { decideReturn } from './trainingReturn';
import { RETURN_VALID_MS, rememberTrainingReturn, trainingReturn } from './forgeSessionStore';

describe('the way back to the training', () => {
  it('POP after a visit opens', () => {
    expect(decideReturn({ pending: true, seen: true, onSettings: false, type: 'POP' })).toEqual({ seen: false, action: 'openen' });
  });
  it('PUSH or REPLACE after a visit clears', () => {
    expect(decideReturn({ pending: true, seen: true, onSettings: false, type: 'PUSH' })).toEqual({ seen: false, action: 'wissen' });
    expect(decideReturn({ pending: true, seen: true, onSettings: false, type: 'REPLACE' }).action).toBe('wissen');
  });
  it('without a visit nothing happens, not on POP either', () => {
    expect(decideReturn({ pending: true, seen: false, onSettings: false, type: 'POP' }).action).toBe('niets');
  });
  it('on the settings themselves it remembers the visit', () => {
    expect(decideReturn({ pending: true, seen: false, onSettings: true, type: 'PUSH' })).toEqual({ seen: true, action: 'niets' });
  });
  it('the second POP does not open again: the way back is cleared then', () => {
    rememberTrainingReturn({ templateId: 't' });
    expect(trainingReturn()).toBeDefined();
    rememberTrainingReturn(undefined);
    expect(decideReturn({ pending: trainingReturn() !== undefined, seen: false, onSettings: false, type: 'POP' }).action).toBe('niets');
  });
  it('an expired value is empty and does not open', () => {
    const t0 = 1_000_000;
    rememberTrainingReturn({ templateId: 't' }, t0);
    expect(trainingReturn(t0 + RETURN_VALID_MS)).toBeDefined();
    expect(trainingReturn(t0 + RETURN_VALID_MS + 1)).toBeUndefined();
    expect(decideReturn({ pending: trainingReturn(t0 + RETURN_VALID_MS + 1) !== undefined, seen: true, onSettings: false, type: 'POP' }).action).toBe('niets');
    rememberTrainingReturn(undefined);
  });
});
