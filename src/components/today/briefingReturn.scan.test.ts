import { describe, expect, it } from 'vitest';
import briefingScreen from './briefing/TrainingBriefing.tsx?raw';
import missionCard from './TodayMissionCard.tsx?raw';
import eveningCard from './EveningBeforeCard.tsx?raw';
import actionSheet from './SessionActionSheet.tsx?raw';
import todayPageMain from '../../pages/Today.tsx?raw';
import todayPageSheets from '../../pages/TodaySheets.tsx?raw';
import weekPage from '../../pages/Week.tsx?raw';

const todayPage = todayPageMain + todayPageSheets;

// When coming back applies is tested in engine/today/briefingReturn.test.ts; here only that the screens pass it on.
describe('Terug naar de Briefing', () => {
  it('the Briefing leaves the marker behind before it goes to a page', () => {
    const toPage = briefingScreen.slice(briefingScreen.indexOf('function toPage('));
    expect(toPage.indexOf('markBriefingReturn(')).toBeGreaterThan(-1);
    expect(toPage.indexOf('markBriefingReturn(')).toBeLessThan(toPage.indexOf('navigate(to'));
  });
  it('the mission card and the sheet say which layer opened the Briefing', () => {
    expect(missionCard).toContain('origin="mission"');
    expect(missionCard).toContain("useBriefingReturn('mission'");
    expect(eveningCard).toContain('origin="evening"');
    expect(eveningCard).toContain("useBriefingReturn('evening'");
    expect(actionSheet).toContain('origin="sheet"');
    expect(actionSheet).toContain('useState(openBriefing)');
  });
  it('Vandaag and Week open the sheet again with the Briefing over it', () => {
    for (const page of [todayPage, weekPage]) {
      expect(page).toContain("useBriefingReturn('sheet'");
      expect(page).toMatch(/openBriefing=\{briefingFor === \w+\.id\}/);
    }
  });
});
