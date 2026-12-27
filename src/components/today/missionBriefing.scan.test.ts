import { describe, expect, it } from 'vitest';
import missionCard from './TodayMissionCard.tsx?raw';
import briefingScreenMain from './briefing/TrainingBriefing.tsx?raw';
// Every file of the screen, so a new part is judged as well.
const PARTS = import.meta.glob<string>('./briefing/*.tsx', { query: '?raw', import: 'default', eager: true });

const briefingScreen = [briefingScreenMain, ...Object.values(PARTS)].join('\n');

// One function in the engine decides whether the button is the Briefing or "Gedaan"; here only that the screens use
// it.
describe('the button Briefing on Vandaag', () => {
  it('Briefing or Gedaan comes from missionButton, with the link from useWatchLink', () => {
    expect(missionCard).toContain("missionButton({ template, session, logs: sessionLogs, watchLink, watchSource }) === 'briefing'");
    expect(missionCard).toContain('useWatchLink()');
  });
  it('the route row is only there without the button Briefing: the Briefing is the entry', () => {
    expect(missionCard).toContain('{!briefingButton && <RouteProposalLine');
  });
  it('Zelf invullen is in the menu and opens the existing form', () => {
    expect(missionCard).toMatch(/briefingButton && \([\s\S]*?pick\(\(\) => onLog\('full'\)\)[\s\S]*?BRIEFING_TEXT\.manual/);
  });
  it('the Briefing goes through useSheetClose, and Zelf invullen only works on the day itself', () => {
    expect(briefingScreen).toContain('useSheetClose(onClose)');
    expect(briefingScreen).toContain('const manual = due ? onManual : undefined;');
  });
  it('no hex or rgba colours and no text under 12 px in the Briefing', () => {
    expect(briefingScreen).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(briefingScreen).not.toMatch(/text-\[(?:[0-9]|1[01])px\]/);
    expect(briefingScreen).not.toMatch(/\buppercase\b/);
  });
});
