// I-232: Lus mag langer zijn is een optioneel veld. Een oude back-up zonder het veld importeert zonder overgeslagen
// waarde en krijgt het advies; een vreemde waarde valt weg, een geldige blijft.
import { describe, expect, it } from 'vitest';
import { cleanSettings } from './backupClean';
import { resolveRunOver } from '../engine/routeClimbPlan';

describe('Lus mag langer zijn in een back-up', () => {
  it('zonder het veld: niets overgeslagen, het advies 3 procent', () => {
    const count = { n: 0 };
    const out = cleanSettings({ routeDriveMinutes: 30 }, count);
    expect(out && 'routeRunOver' in out).toBe(false);
    expect(count.n).toBe(0);
    expect(resolveRunOver(out?.routeRunOver)).toBe(0.03);
  });

  it('een geldige waarde blijft, een vreemde valt weg', () => {
    const ok = { n: 0 };
    expect(cleanSettings({ routeRunOver: 0.08 }, ok)?.routeRunOver).toBe(0.08);
    expect(ok.n).toBe(0);
    const bad = { n: 0 };
    const out = cleanSettings({ routeRunOver: 0.5 }, bad);
    expect(out && 'routeRunOver' in out).toBe(false);
    expect(bad.n).toBe(1);
  });
});
