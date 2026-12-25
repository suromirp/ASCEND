import { describe, it, expect } from 'vitest';
import { resolveVariantDuration, withDurationScope } from '../planning/substitutions';
import { durationScopeFor } from './durationScope';
import type { SessionTemplate } from '../../models/training';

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

  it('durationScopeFor gives the ambition, the build after illness and learned durations', () => {
    const scope = durationScopeFor({ ambition: 'rustig', sessionDurationEstimates: { tpl_kracht: 45 } }, [], [tpl], null, '2026-10-21');
    expect(scope.ambition).toBe('rustig');
    expect(scope.durationAdjustments).toEqual([]);
    expect(scope.learnedDurations.tpl_kracht).toBe(45);
  });
});
