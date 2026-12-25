import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearMuscleDeclines, readMuscleDeclines, rememberMuscleDecline } from './muscleDeclines';

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe('Liever niet with Spieren voor de berg', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('remembers the last time per muscle, and Alles verwijderen clears it', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    rememberMuscleDecline({ muscle: 'calves', weekStart: '2026-10-26' });
    rememberMuscleDecline({ muscle: 'calves', weekStart: '2026-11-02' });
    rememberMuscleDecline({ muscle: 'tibialis', weekStart: '2026-11-02' });
    expect(readMuscleDeclines()).toEqual([{ muscle: 'calves', weekStart: '2026-11-02' }, { muscle: 'tibialis', weekStart: '2026-11-02' }]);
    clearMuscleDeclines();
    expect(readMuscleDeclines()).toEqual([]);
  });

  it('also remembers Liever niet with ankle and balance', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    rememberMuscleDecline({ muscle: 'balance', weekStart: '2026-11-09' });
    expect(readMuscleDeclines()).toEqual([{ muscle: 'balance', weekStart: '2026-11-09' }]);
  });

  it('ignores junk and does not break without storage', () => {
    const s = fakeStorage();
    s.setItem('ascend.bergspieren.nee', '[{"muscle":"neus","weekStart":"2026-11-02"},{"muscle":"glutes","weekStart":"gisteren"},5]');
    vi.stubGlobal('localStorage', s);
    expect(readMuscleDeclines()).toEqual([]);
    vi.stubGlobal('localStorage', undefined);
    expect(readMuscleDeclines()).toEqual([]);
    expect(() => rememberMuscleDecline({ muscle: 'glutes', weekStart: '2026-11-02' })).not.toThrow();
    expect(() => clearMuscleDeclines()).not.toThrow();
  });
});
