import { describe, expect, it } from 'vitest';
import reset from './useAdviceReset.tsx?raw';
import overview from '../../pages/settings/SettingsOverview.tsx?raw';
import sports from '../../pages/settings/SportsPage.tsx?raw';

// The screens use the route with Akkoord and your own value. The logic itself is tested in
// engine/settings/settingsDiff.test.ts, engine/settings/settingsSummary.test.ts and
// storage/planning/adviceResetPlan.test.ts.
describe('settings: reset, search and strength', () => {
  it('reset always asks first (alwaysAsk), also with Kleine wijzigingen automatisch', () => {
    expect(reset).toMatch(/changeSetting\([\s\S]*alwaysAsk: true/);
    expect(reset).not.toMatch(/updateSettings\(planPatch/);
  });

  it('the search field reads the value of the setting itself, not that of the row around it', () => {
    expect(overview).toContain('searchResultValue(item.id, facts)');
    expect(overview).not.toMatch(/searchValue\(placement\.row/);
  });

  it('strength on or off goes through the proposal, never directly in the settings', () => {
    expect(sports).toContain('plan.toggleStrength(');
    expect(sports).not.toMatch(/updateSettings\(\{ strengthTraining/);
  });
});
