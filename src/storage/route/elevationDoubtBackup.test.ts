// An optional field: an old backup without it imports without a skipped value and gets the
// advice; an odd value drops, a valid one stays.
import { describe, expect, it } from 'vitest';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { resolveAscentLean } from '../../engine/route/routeClimbPlan';
import { ADVISED_ASCENT_LEAN } from '../../engine/route/planner/planInput';
import { TODAY_CHOICES } from '../../engine/settings/settingsDefs/today';

describe('Hoogtemeters bij twijfel in a backup', () => {
  it('without the field: nothing skipped, the advice', () => {
    const count = { n: 0 };
    const out = cleanSettings({ routeDriveMinutes: 30 }, count);
    expect(out && 'routeAscentLean' in out).toBe(false);
    expect(count.n).toBe(0);
    expect(resolveAscentLean(out?.routeAscentLean)).toBe('more');
  });

  it('a valid value stays, a foreign one drops out', () => {
    const ok = { n: 0 };
    expect(cleanSettings({ routeAscentLean: 'less' }, ok)?.routeAscentLean).toBe('less');
    expect(ok.n).toBe(0);
    const bad = { n: 0 };
    const out = cleanSettings({ routeAscentLean: 'veel' }, bad);
    expect(out && 'routeAscentLean' in out).toBe(false);
    expect(bad.n).toBe(1);
  });

  it('the advice in the choice is that of the planner', () => {
    expect(TODAY_CHOICES.hoogteTwijfel.advice).toBe(ADVISED_ASCENT_LEAN);
    expect(TODAY_CHOICES.hoogteTwijfel.options.map((o) => o.value)).toEqual(['more', 'exact', 'less']);
  });
});
