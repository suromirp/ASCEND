// An optional field: an old backup without it imports without a skipped value and gets the
// advice; an odd value drops, a valid one stays.
import { describe, expect, it } from 'vitest';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { resolveAscentLength } from '../../engine/route/routeClimbPlan';

describe('Langer voor hoogtemeters in a backup', () => {
  it('without the field: nothing skipped, the advice 1,3', () => {
    const count = { n: 0 };
    const out = cleanSettings({ routeDriveMinutes: 30 }, count);
    expect(out && 'routeAscentLength' in out).toBe(false);
    expect(count.n).toBe(0);
    expect(resolveAscentLength(out?.routeAscentLength)).toBe(1.3);
  });

  it('a valid value stays, a foreign one drops out', () => {
    const ok = { n: 0 };
    expect(cleanSettings({ routeAscentLength: 2 }, ok)?.routeAscentLength).toBe(2);
    expect(ok.n).toBe(0);
    const bad = { n: 0 };
    const out = cleanSettings({ routeAscentLength: 1.7 }, bad);
    expect(out && 'routeAscentLength' in out).toBe(false);
    expect(bad.n).toBe(1);
  });
});
