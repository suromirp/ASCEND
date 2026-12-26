import { describe, it, expect } from 'vitest';
import { resolveVariantDuration, withDurationScope } from '../planning/substitutions';
import { durationScopeFor } from './durationScope';
import type { SessionLog, SessionTemplate } from '../../models/training';

const tpl: SessionTemplate = { id: 'tpl_kracht', name: 'Kracht', type: 'strength', durationVariants: { full: 60 } };

describe('withDurationScope', () => {
  it('applies only within the call, even if it fails', () => {
    expect(withDurationScope({ learnedDurations: { tpl_kracht: 40 } }, () => resolveVariantDuration(tpl, 'full', '2026-10-21', null))).toBe(40);
    expect(resolveVariantDuration(tpl, 'full', '2026-10-21', null)).toBe(60);
    expect(() => withDurationScope({ learnedDurations: { tpl_kracht: 40 } }, () => { throw new Error('kapot'); })).toThrow('kapot');
    expect(resolveVariantDuration(tpl, 'full', '2026-10-21', null)).toBe(60);
  });

  it('refuses an asynchronous function, because it would read the durations after they are back', () => {
    expect(() => withDurationScope({ ambition: 'rustig' }, async () => 1)).toThrow();
  });

  it('strength of the short weeks after a break teaches no new length', () => {
    const log = (completedDate: string, durationMinutes: number) => ({ id: completedDate, templateId: 'tpl_kracht', type: 'strength', completedDate, completedAt: `${completedDate}T10:00:00Z`, variant: 'full', durationMinutes, source: 'manual' } as SessionLog);
    const logs = [log('2026-08-01', 60), log('2026-08-04', 60), log('2026-08-08', 60), log('2026-10-02', 30), log('2026-10-06', 30), log('2026-10-09', 30), log('2026-10-13', 30)];
    const learned = (settings: Parameters<typeof durationScopeFor>[0]) => durationScopeFor(settings, logs, [tpl], null, '2026-10-21').learnedDurations.tpl_kracht;
    expect(learned({})).toBe(30);
    expect(learned({ reentryWeeks: [{ from: '2026-10-01', until: '2026-10-07', factor: 0.5 }, { from: '2026-10-08', until: '2026-10-14', factor: 0.75 }] })).toBe(60);
  });

  it('the one week after a short break counts as it always did', () => {
    const log = (completedDate: string, durationMinutes: number) => ({ id: completedDate, templateId: 'tpl_kracht', type: 'strength', completedDate, completedAt: `${completedDate}T10:00:00Z`, variant: 'full', durationMinutes, source: 'manual' } as SessionLog);
    const logs = [log('2026-10-02', 30), log('2026-10-05', 30), log('2026-10-07', 30)];
    expect(durationScopeFor({ reentryWeeks: [{ from: '2026-10-01', until: '2026-10-07', factor: 0.75 }] }, logs, [tpl], null, '2026-10-21').learnedDurations.tpl_kracht).toBe(30);
  });

  it('durationScopeFor gives the ambition, the build after illness and learned durations', () => {
    const scope = durationScopeFor({ ambition: 'rustig', sessionDurationEstimates: { tpl_kracht: 45 } }, [], [tpl], null, '2026-10-21');
    expect(scope.ambition).toBe('rustig');
    expect(scope.durationAdjustments).toEqual([]);
    expect(scope.learnedDurations.tpl_kracht).toBe(45);
  });
});
