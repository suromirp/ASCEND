import { describe, it, expect } from 'vitest';
import { oneVoicePerLog, VOICE_RANK } from './oneVoice';
import type { Advice } from './adviceShared';

const advice = (id: string, ruleId: string, relatedLogId?: string, priority = 1): Advice => ({
  id, trigger: 'plan_update', ruleId, title: id, effect: '', why: '', priority, ...(relatedLogId ? { relatedLogId } : {}),
});

describe('oneVoicePerLog', () => {
  it('the fixed order: a new test attempt, then rest after heavy, then twice light', () => {
    expect(VOICE_RANK).toEqual(['PAIN-SPOT', 'TEST-RETRY', 'HARD-THEN-SPACE', 'LIGHT-TWICE']);
  });

  it('two advices for the same log become one: the most important wins, regardless of the order of arrival', () => {
    const hard = advice('hard:log-a', 'HARD-THEN-SPACE', 'log-a', 4);
    const retry = advice('retest:2026-10-27', 'TEST-RETRY', 'log-a', 2);
    expect(oneVoicePerLog([hard, retry])).toEqual([retry]);
    expect(oneVoicePerLog([retry, hard])).toEqual([retry]);
  });

  it('every combination from the order: the first in VOICE_RANK wins, also with a lower priority', () => {
    for (let i = 0; i < VOICE_RANK.length; i++) {
      for (let j = i + 1; j < VOICE_RANK.length; j++) {
        const first = advice(`a-${i}`, VOICE_RANK[i], 'log-x', 1);
        const second = advice(`b-${j}`, VOICE_RANK[j], 'log-x', 9);
        expect(oneVoicePerLog([second, first])).toEqual([first]);
        expect(oneVoicePerLog([first, second])).toEqual([first]);
      }
    }
  });

  it('a rule outside the order gives way to a rule in it; two outside: highest priority, then id', () => {
    const known = advice('k', 'LIGHT-TWICE', 'log-y', 1);
    const other = advice('o', 'IETS-ANDERS', 'log-y', 9);
    expect(oneVoicePerLog([other, known])).toEqual([known]);
    const low = advice('b', 'X', 'log-z', 1);
    const high = advice('c', 'Y', 'log-z', 3);
    expect(oneVoicePerLog([low, high])).toEqual([high]);
    const tieA = advice('a', 'X', 'log-w', 2);
    const tieB = advice('b', 'Y', 'log-w', 2);
    expect(oneVoicePerLog([tieB, tieA])).toEqual([tieA]);
  });

  it('advices without a log and for other logs stay, in their order', () => {
    const list = [advice('x', 'REPEAT-WEEK'), advice('h1', 'HARD-THEN-SPACE', 'log-1'), advice('y', 'WEATHER'), advice('h2', 'HARD-THEN-SPACE', 'log-2')];
    expect(oneVoicePerLog(list)).toEqual(list);
  });

  it('the winner stays in its own place in the list', () => {
    const retry = advice('retest', 'TEST-RETRY', 'log-a');
    const list = [advice('hard', 'HARD-THEN-SPACE', 'log-a'), advice('x', 'REPEAT-WEEK'), retry];
    expect(oneVoicePerLog(list).map((a) => a.id)).toEqual(['x', 'retest']);
  });
});
