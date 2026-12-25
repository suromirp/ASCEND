import { describe, expect, it } from 'vitest';
import { NO_RUN_YET, medianStepSec, testReadiness, testReadyLine } from './testReadiness';
import { migrateStrapWorn } from '../../storage/core/migrationsLogs';

const facts = (o: Partial<Parameters<typeof testReadiness>[0] & object> = {}) => ({ logId: 'r', date: '2026-11-16', strapSeen: true, stepSec: 1, rr: true, ...o });

describe('Klaar voor je test', () => {
  it('without a run with a series one line, and nothing in the Briefing', () => {
    const r = testReadiness(undefined);
    expect(r).toEqual({ empty: NO_RUN_YET, facts: [] });
    expect(testReadyLine(r)).toBeUndefined();
  });

  it('all in order: three calm facts and no line in the Briefing', () => {
    const r = testReadiness(facts());
    expect(r.facts.map((f) => f.ok)).toEqual([true, true, true]);
    expect(testReadyLine(r)).toBeUndefined();
  });

  it('the Briefing names only the first thing that affects your test: first the strap, then the recording; the RR series stays silent', () => {
    expect(testReadyLine(testReadiness(facts({ strapSeen: false, stepSec: 4, rr: false })))).toContain('Borstband om');
    const smart = testReadiness(facts({ stepSec: 4 }));
    expect(smart.facts[1].line).toBe('Je horloge sloeg ongeveer elke 4 seconden een punt op. Zet de opslag op Elke seconde.');
    expect(testReadyLine(smart)).toContain('Elke seconde');
    expect(testReadyLine(testReadiness(facts({ rr: false })))).toBeUndefined();
  });

  it('the time between points: the median, a pause does not weigh', () => {
    expect(medianStepSec([0, 1, 2, 3, 300, 301, 302])).toBe(1);
    expect(medianStepSec([0, 4, 8, 13, 17])).toBe(4);
    expect(medianStepSec([5])).toBeUndefined();
  });
});

describe('"Ik had hem wel om" in a backup', () => {
  it('reads a list of log ids, leaves out junk and counts it', () => {
    expect(migrateStrapWorn(undefined)).toEqual({ list: undefined, skipped: 0 });
    expect(migrateStrapWorn('x')).toEqual({ list: undefined, skipped: 1 });
    expect(migrateStrapWorn(['a', '', 3, 'b', 'a'])).toEqual({ list: ['b', 'a'], skipped: 2 });
  });
});
