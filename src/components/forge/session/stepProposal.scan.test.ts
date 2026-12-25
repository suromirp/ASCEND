import { describe, expect, it } from 'vitest';

// The card enters with the shared class, has the usual buttons in the usual order, and uses no colour outside the
// tokens.
const SOURCES = import.meta.glob<string>('../{session,program,muscles,exercises}/**/*.tsx', { query: '?raw', import: 'default', eager: true });
const read = (name: string): string => Object.entries(SOURCES).find(([p]) => p.endsWith(`/${name}`))?.[1] ?? '';

describe('the step proposal in Forge', () => {
  const src = read('StepProposalNotice.tsx');

  // Vitest reads CSS as empty text, so this only checks that the card uses the class.
  it('appears with mx-row-in, no own animation', () => {
    expect(src).toContain('mx-row-in');
    expect(src).not.toMatch(/animate-|transition|style=\{\{[^}]*animation/);
  });

  it('Liever niet is left of Akkoord, with the usual buttons', () => {
    const no = src.indexOf('>Liever niet</SecondaryButton>');
    const yes = src.indexOf('>Akkoord</SecondaryButton>');
    expect(no).toBeGreaterThan(0);
    expect(yes).toBeGreaterThan(no);
    expect(src).toContain('>Ongedaan maken</TextButton>');
  });

  it('Akkoord at the maximum: no save and an honest line, never succeeded (withStepAcceptedIfRoom)', () => {
    expect(src).toContain('withStepAcceptedIfRoom(settings.strengthModel, shown)');
    expect(src).not.toContain('withStepAccepted(');
    expect(src).toMatch(/if \(!next\) \{\s*setFullAt\(stepsKey\);\s*setState\('full'\);\s*return;/);
    expect(src).toContain("state === 'full' && <p role=\"status\"");
  });

  it('no loose colour, no dash and nothing smaller than 12 px', () => {
    for (const name of ['StepProposalNotice.tsx', 'StepUndoRow.tsx']) {
      const s = read(name);
      expect(s, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
      expect(s, name).not.toMatch(/[\u2013\u2014]/);
      expect(s, name).not.toMatch(/text-\[(\d|1[01])px\]/);
    }
  });

  it('is at the top of Forge, only before the first tick and not when only looking', () => {
    const forge = read('ForgeWorkout.tsx');
    expect(forge).toMatch(/const stepNotice = !readOnly && !startedAt && strength\.stepProposal;/);
    expect(read('ForgeIntro.tsx')).toContain('<StepProposalNotice templateId={templateId} date={date} />');
  });

  // Without this "Akkoord" would stay grey after the proposal or the steps change.
  it('the state full goes back to open when the proposal or the steps change', () => {
    expect(src).toContain("rawState === 'full' && fullAt !== stepsKey ? 'open' : rawState");
    expect(src).toContain('settings.strengthModel?.stepSwaps');
  });
});
