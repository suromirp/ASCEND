// An optional field: an old backup without it imports without a skipped value and gets the
// advice; an odd value drops, a valid one stays.
import { describe, expect, it } from 'vitest';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { resolveRunOver } from '../../engine/route/routeClimbPlan';

describe('Route mag langer zijn in a backup', () => {
  it('without the field: nothing skipped, the advice 3 percent', () => {
    const count = { n: 0 };
    const out = cleanSettings({ routeDriveMinutes: 30 }, count);
    expect(out && 'routeRunOver' in out).toBe(false);
    expect(count.n).toBe(0);
    expect(resolveRunOver(out?.routeRunOver)).toBe(0.03);
  });

  it('a valid value stays, a foreign one drops out', () => {
    const ok = { n: 0 };
    expect(cleanSettings({ routeRunOver: 0.08 }, ok)?.routeRunOver).toBe(0.08);
    expect(ok.n).toBe(0);
    const bad = { n: 0 };
    const out = cleanSettings({ routeRunOver: 0.5 }, bad);
    expect(out && 'routeRunOver' in out).toBe(false);
    expect(bad.n).toBe(1);
  });
});
