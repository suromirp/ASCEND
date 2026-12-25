import { describe, expect, it } from 'vitest';

// Keyed by file name: the sources sit in the folders of forge/.
const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>(['../{session,program,muscles,exercises}/**/*.ts', '../{session,program,muscles,exercises}/**/*.tsx', '../../settings/groups/MachineSheets.tsx'], { query: '?raw', import: 'default', eager: true })).map(([p, s]) => [`./${p.split('/').pop()}`, s]),
);
const read = (f: string): string => SOURCES[f] ?? '';
const files = ['./MachineWeights.tsx', './useLearnedWeights.ts', './InputDock.tsx', './MachineSheets.tsx'];

describe('the screen of the machine weights', () => {
  it('reads the files', () => {
    for (const f of files) expect(read(f).length, f).toBeGreaterThan(100);
  });

  for (const f of files) {
    const src = read(f);
    it(`${f}: no hex colour, no rgba, no uppercase, no text under 12 px`, () => {
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src).not.toMatch(/rgba?\(/);
      expect(src).not.toMatch(/\buppercase\b/);
      expect(src).not.toMatch(/text-\[(\d|1[01])px\]/);
    });
  }

  it('the chips of a weight list are at least 44 by 44 px and get struck through', () => {
    const src = read('./MachineWeights.tsx');
    expect(src).toMatch(/min-h-\[44px\] min-w-\[44px\]/);
    expect(src).toContain('line-through');
  });

  it('the sheet has Stand toevoegen, Veel tegelijk, Standen wissen, Annuleren and an error on a failed save', () => {
    const src = read('./MachineWeights.tsx');
    for (const text of ['Stand toevoegen', 'Veel tegelijk', 'Standen wissen', 'Annuleren', 'Opslaan lukte niet. Probeer het nog eens.', 'Alleen deze standen']) expect(src).toContain(text);
  });

  it('Minder and Meer show the target weight, also for screen readers', () => {
    const src = read('./InputDock.tsx');
    expect(src).toContain('Minder, naar');
    expect(src).toContain('Meer, naar');
    expect(src).toContain('text-xs');
  });

  it('the line in the block has only Terugdraaien', () => {
    const src = read('./ExerciseHints.tsx');
    expect(src).toContain('Terugdraaien');
    expect(src).toContain('act.learnedUndo()');
  });

  it('Standen wissen has Terugdraaien, the form has no key, and the choice strip has short words', () => {
    const src = read('./MachineWeights.tsx');
    expect(src).toContain('Terugdraaien');
    expect(src).toContain('restoreLearnedWeightsNow');
    expect(src).not.toMatch(/<MachineWeightsForm key=/);
    expect(src).toContain("label: 'Ook schatten'");
    expect(src).not.toContain('Ook tussenin en erboven schatten');
  });

  it('Rustig and Uit for Beweging: the new lines in the sheet and under the dots have no movement of their own', () => {
    // Motion comes only from the classes in index.css, which stand at the end state in "Rustig" and "Uit".
    const sheet = read('./MachineWeights.tsx');
    expect(sheet).not.toMatch(/animate-|transition/);
    const block = read('./QuickQuestions.tsx');
    const [from, to] = ['function QuickRir', 'function CleanAsk'].map((name) => block.indexOf(name));
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    const quick = block.slice(from, to);
    expect(quick).toContain('QUICK_RIR_HINT');
    expect(quick.match(/animate-/g) ?? []).toHaveLength(1);
    expect(quick).not.toMatch(/text-\[(\d|1[01])px\]/);
  });

  it('the line with Terugdraaien stays at a next tap; only an error line or Terugdraaien itself removes it', () => {
    const src = read('./useLearnedWeights.ts');
    const [from, to] = ['const onTick', 'const onOpen'].map((name) => src.indexOf(name));
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    const tick = src.slice(from, to);
    expect(tick).not.toContain('setNote(null)');
  });
});
