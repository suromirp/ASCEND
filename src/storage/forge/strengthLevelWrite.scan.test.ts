// Whoever writes your level goes through strengthLevelWrite.ts. A screen never puts the whole strength model back
// from memory.
import { describe, expect, it } from 'vitest';
import wizardRaw from '../../components/planning/start/StartWizard.tsx?raw';
import levelSheetRaw from '../../components/forge/program/LevelSheet.tsx?raw';
import proposalRaw from '../../components/forge/program/LevelProposalEntry.tsx?raw';
import partSheetRaw from '../../components/forge/program/PartLevelSheet.tsx?raw';
import modeSheetRaw from '../../components/forge/program/LevelModeSheet.tsx?raw';

const code = (raw: string) => raw.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

describe('writing your level', () => {
  it('the start passes figureSource from resolveFigure to buildFirstPlan', () => {
    expect(code(wizardRaw)).toMatch(/buildFirstPlan\([^)]*figureSource: resolveFigure\(stored\)\.source/);
  });

  it('the start does not put the strength model in the patch and writes the level after Akkoord with writeStartLevel', () => {
    const src = code(wizardRaw);
    expect(src).toContain('settings: startSettingsPatch(setup),');
    expect(src).not.toMatch(/strengthModel/);
    expect(src).toMatch(/onStored: \(\) => \{ if \(level\) saveStartLevel\(level\); onStored\?\.\(\); close\(\); \}/);
    expect(src).toContain('writeStartLevel(entry)');
  });

  it('the sheet Je niveau and the proposal write via useLevelWrite, never updateSettings with a strength model', () => {
    for (const raw of [levelSheetRaw, proposalRaw, partSheetRaw, modeSheetRaw]) {
      const src = code(raw);
      expect(src).toContain('useLevelWrite()');
      expect(src).not.toMatch(/updateSettings\(\{\s*strengthModel/);
      expect(src).not.toMatch(/(chooseLevel|acceptLevelProposal|declineLevelProposal)\(settings\.strengthModel/);
    }
  });
});
