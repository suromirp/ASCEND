import { describe, expect, it } from 'vitest';
import type { WeightEntry } from '../../models/metrics';
import type { SweatEntry, SweatPre } from '../../models/sweat';
import { asksSweat, buildSweatEntry, clearSweatPre, preWeightForLog, preWeightOn, setSweatPre, sweatActivityOfTemplate, weightSuggestion } from './sweatMoments';
import { entryResultLine, isSweatLog } from './sweat';

const pre = (date: string, weightKg = 80): SweatPre => ({ date, weightKg, updatedAt: `${date}T06:00:00.000Z` });
const log = (id: string, completedDate: string) => ({ id, completedDate });

describe('sweatActivityOfTemplate for a single sport', () => {
  it('does not ask to weigh for swimming, padel, football or an own sport', () => {
    expect(sweatActivityOfTemplate({ type: 'cardio', countedSport: 'padel' })).toBeUndefined();
    expect(sweatActivityOfTemplate({ type: 'cardio', countedSport: 'swimming' })).toBeUndefined();
    expect(sweatActivityOfTemplate({ type: 'cardio', countedSport: 'football' })).toBeUndefined();
    expect(sweatActivityOfTemplate({ type: 'cardio', customSport: 'custom_yoga' })).toBeUndefined();
    expect(sweatActivityOfTemplate({ type: 'cardio' })).toBe('run');
  });
});

describe('sweatActivityOfTemplate', () => {
  it('follows the rule of isSweatLog: running, walking and a trek', () => {
    expect(sweatActivityOfTemplate({ type: 'cardio' })).toBe('run');
    expect(sweatActivityOfTemplate({ type: 'hiking' })).toBe('walk');
    expect(sweatActivityOfTemplate({ type: 'adventure' })).toBe('walk');
  });
  it('gives nothing for strength, recovery and cycling', () => {
    expect(sweatActivityOfTemplate({ type: 'strength' })).toBeUndefined();
    expect(sweatActivityOfTemplate({ type: 'recovery' })).toBeUndefined();
    expect(sweatActivityOfTemplate({ type: 'cardio', sport: 'cycling' })).toBeUndefined();
    expect(sweatActivityOfTemplate({ type: 'adventure', sport: 'cycling' })).toBeUndefined();
  });
  it('chooses the same for a template as for the log of it', () => {
    for (const type of ['cardio', 'hiking', 'adventure', 'strength', 'recovery'] as const) {
      expect(sweatActivityOfTemplate({ type }) !== undefined).toBe(isSweatLog({ type, sport: undefined, cardioData: undefined, outdoorData: undefined }));
    }
  });
});

describe('asksSweat', () => {
  it('is on by default', () => {
    expect(asksSweat(undefined)).toBe(true);
    expect(asksSweat(true)).toBe(true);
    expect(asksSweat(false)).toBe(false);
  });
});

describe('preWeightForLog', () => {
  it('gives the pre-weight of the day of the log', () => {
    expect(preWeightForLog([pre('2026-10-26', 79), pre('2026-10-27', 80)], [], log('l1', '2026-10-27'))).toBe(80);
  });
  it('gives nothing for another day or without a pre-weight', () => {
    expect(preWeightForLog([pre('2026-10-26')], [], log('l1', '2026-10-27'))).toBeUndefined();
    expect(preWeightForLog(undefined, undefined, log('l1', '2026-10-27'))).toBeUndefined();
  });
  it('gives nothing any more when the log already has a measurement', () => {
    const e: SweatEntry = { id: 's1', logId: 'l1', date: '2026-10-27', activity: 'run', durationMinutes: 50, weightBeforeKg: 80, updatedAt: 'x' };
    expect(preWeightForLog([pre('2026-10-27')], [e], log('l1', '2026-10-27'))).toBeUndefined();
  });
  it('does not give it again to a second training of the same day', () => {
    const e: SweatEntry = { id: 's1', logId: 'l1', date: '2026-10-27', activity: 'run', durationMinutes: 50, weightBeforeKg: 80, weightAfterKg: 79, updatedAt: 'x' };
    expect(preWeightForLog([pre('2026-10-27', 80)], [e], log('l2', '2026-10-27'))).toBeUndefined();
  });
});

describe('setSweatPre', () => {
  it('keeps one per day and the newest replaces the old one', () => {
    const a = setSweatPre([], pre('2026-10-27', 80), '2026-10-27');
    const b = setSweatPre(a, pre('2026-10-27', 79.6), '2026-10-27');
    expect(b).toHaveLength(1);
    expect(preWeightOn(b, '2026-10-27')?.weightKg).toBe(79.6);
  });
  it('drops a pre-weight more than two weeks old', () => {
    const list = setSweatPre([pre('2026-10-01'), pre('2026-10-20')], pre('2026-10-27'), '2026-10-27');
    expect(list.map((p) => p.date)).toEqual(['2026-10-20', '2026-10-27']);
  });
  it('does not keep an impossible weight', () => {
    expect(setSweatPre([], pre('2026-10-27', 5), '2026-10-27')).toEqual([]);
    expect(setSweatPre([], pre('2026-10-27', Number.NaN), '2026-10-27')).toEqual([]);
  });
  it('removes a pre-weight', () => {
    expect(clearSweatPre([pre('2026-10-26'), pre('2026-10-27')], '2026-10-27').map((p) => p.date)).toEqual(['2026-10-26']);
  });
});

describe('weightSuggestion', () => {
  const w = (date: string, kg: number, extra: Partial<WeightEntry> = {}): WeightEntry => ({ date, kg, source: 'macrofactor', ...extra });
  it('suggests a weighing of today or yesterday, the newest first', () => {
    expect(weightSuggestion([w('2026-10-26', 80), w('2026-10-27', 79.8)], true, undefined, '2026-10-27')).toEqual({ kg: 79.8, date: '2026-10-27', source: 'macrofactor' });
    expect(weightSuggestion([w('2026-10-26', 80)], true, undefined, '2026-10-27')?.kg).toBe(80);
  });
  it('takes the scale weight over the trend weight', () => {
    expect(weightSuggestion([w('2026-10-27', 79.8, { basis: 'scale', scaleKg: 80.4 })], true, undefined, '2026-10-27')?.kg).toBe(80.4);
  });
  it('keeps quiet with an older weighing and when MacroFactor is switched off', () => {
    expect(weightSuggestion([w('2026-10-20', 80)], true, undefined, '2026-10-27')).toBeUndefined();
    expect(weightSuggestion([w('2026-10-27', 80)], false, undefined, '2026-10-27')).toBeUndefined();
    expect(weightSuggestion(undefined, undefined, undefined, '2026-10-27')).toBeUndefined();
  });
  it('also suggests a weighing from Health Connect, unless that is switched off', () => {
    const scale = w('2026-10-27', 80.2, { source: 'health-connect', basis: 'scale' });
    expect(weightSuggestion([scale], undefined, undefined, '2026-10-27')).toEqual({ kg: 80.2, date: '2026-10-27', source: 'health-connect' });
    expect(weightSuggestion([scale], undefined, false, '2026-10-27')).toBeUndefined();
  });
});

describe('buildSweatEntry', () => {
  const run = { id: 'l1', completedDate: '2026-10-27', durationMinutes: 60, type: 'cardio' as const, sport: undefined, cardioData: undefined, outdoorData: undefined };
  it('makes an ordinary measurement on the log and leaves empty fields out', () => {
    const e = buildSweatEntry(run, { weightBeforeKg: 80, weightAfterKg: 79.2, drankMl: undefined }, undefined, 'sweat_1', '2026-10-27T08:00:00.000Z');
    expect(e).toEqual({ id: 'sweat_1', logId: 'l1', date: '2026-10-27', activity: 'run', durationMinutes: 60, weightBeforeKg: 80, weightAfterKg: 79.2, updatedAt: '2026-10-27T08:00:00.000Z' });
    expect('drankMl' in e).toBe(false);
    expect(entryResultLine(e)).toContain('800 ml');
  });
  it('keeps the id of an existing measurement', () => {
    expect(buildSweatEntry(run, { watchMl: 900 }, { id: 'oud' }, 'nieuw', 'nu').id).toBe('oud');
  });
  it('makes a log without its own kind a walk', () => {
    expect(buildSweatEntry({ ...run, type: 'recovery' }, { watchMl: 900 }, undefined, 'x', 'nu').activity).toBe('walk');
  });
});
