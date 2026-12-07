// ASCEND: wie je niveau schrijft, gaat door storage/strengthLevelWrite.ts (Warden fase 4, punten B en C). Een scherm
// zet nooit het hele krachtmodel uit geheugen terug, en de start geeft de bron van je figuur mee.
import { describe, expect, it } from 'vitest';
import wizardRaw from '../components/start/StartWizard.tsx?raw';
import levelSheetRaw from '../components/forge/LevelSheet.tsx?raw';
import proposalRaw from '../components/forge/LevelProposalEntry.tsx?raw';
import partSheetRaw from '../components/forge/PartLevelSheet.tsx?raw';
import modeSheetRaw from '../components/forge/LevelModeSheet.tsx?raw';

const code = (raw: string) => raw.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

describe('je niveau schrijven', () => {
  it('de start geeft figureSource uit resolveFigure mee aan buildFirstPlan', () => {
    expect(code(wizardRaw)).toMatch(/buildFirstPlan\([^)]*figureSource: resolveFigure\(stored\)\.source/);
  });

  it('de start zet het krachtmodel niet in de patch en schrijft het niveau na Akkoord met writeStartLevel', () => {
    const src = code(wizardRaw);
    expect(src).toContain('settings: startSettingsPatch(setup),');
    expect(src).not.toMatch(/strengthModel/);
    expect(src).toMatch(/onStored: \(\) => \{ if \(level\) saveStartLevel\(level\); close\(\); \}/);
    expect(src).toContain('writeStartLevel(entry)');
  });

  it('het blad Je niveau en het voorstel schrijven via useLevelWrite, nooit updateSettings met een krachtmodel', () => {
    for (const raw of [levelSheetRaw, proposalRaw, partSheetRaw, modeSheetRaw]) {
      const src = code(raw);
      expect(src).toContain('useLevelWrite()');
      expect(src).not.toMatch(/updateSettings\(\{\s*strengthModel/);
      expect(src).not.toMatch(/(chooseLevel|acceptLevelProposal|declineLevelProposal)\(settings\.strengthModel/);
    }
  });
});
