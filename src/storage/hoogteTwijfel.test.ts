// Hoogtemeters bij twijfel is een optioneel veld. Een oude back-up zonder het veld importeert zonder overgeslagen
// waarde en krijgt het advies (Liever iets meer); een vreemde waarde valt weg, een geldige blijft.
import { describe, expect, it } from 'vitest';
import { cleanSettings } from './backupClean';
import { resolveAscentLean } from '../engine/routeClimbPlan';
import { ADVISED_ASCENT_LEAN } from '../engine/routePlanner';
import { VANDAAG_CHOICES } from '../engine/settingsDefs/vandaag';

describe('Hoogtemeters bij twijfel in een back-up', () => {
  it('zonder het veld: niets overgeslagen, het advies', () => {
    const count = { n: 0 };
    const out = cleanSettings({ routeDriveMinutes: 30 }, count);
    expect(out && 'routeAscentLean' in out).toBe(false);
    expect(count.n).toBe(0);
    expect(resolveAscentLean(out?.routeAscentLean)).toBe('more');
  });

  it('een geldige waarde blijft, een vreemde valt weg', () => {
    const ok = { n: 0 };
    expect(cleanSettings({ routeAscentLean: 'less' }, ok)?.routeAscentLean).toBe('less');
    expect(ok.n).toBe(0);
    const bad = { n: 0 };
    const out = cleanSettings({ routeAscentLean: 'veel' }, bad);
    expect(out && 'routeAscentLean' in out).toBe(false);
    expect(bad.n).toBe(1);
  });

  it('het advies in de keuze is dat van de planner', () => {
    expect(VANDAAG_CHOICES.hoogteTwijfel.advice).toBe(ADVISED_ASCENT_LEAN);
    expect(VANDAAG_CHOICES.hoogteTwijfel.options.map((o) => o.value)).toEqual(['more', 'exact', 'less']);
  });
});
