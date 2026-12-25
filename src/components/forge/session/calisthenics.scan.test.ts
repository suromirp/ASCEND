import { describe, expect, it } from 'vitest';
import { SHOWN_IDS } from '../../../engine/settings/shownSettings';
import { rowHelpKey } from '../../../engine/settings/settingsDefs/derive';

// Guards the row for a step, the hold, the question and the band in Forge: the texts, tap targets of 44 px, only
// tokens, and an entrance without motion of its own. Vitest reads CSS as empty text, so the rule for `.mx-row-in` is
// not tested here.
// Keyed by file name: the sources sit in the folders of forge/.
const SOURCES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>(['../{session,program,muscles,exercises}/**/*.tsx'], { query: '?raw', import: 'default', eager: true })).map(([p, s]) => [`./${p.split('/').pop()}`, s]),
);
const read = (f: string): string => SOURCES[f] ?? '';

describe('calisthenics in the workout screen', () => {
  const block = ['./ExerciseBlock.tsx', './ExerciseHints.tsx', './QuickQuestions.tsx', './SetRow.tsx'].map(read).join('\n');
  const menus = read('./ForgeMenus.tsx');

  it('reads the files', () => {
    for (const src of [block, menus]) expect(src.length).toBeGreaterThan(100);
  });

  it('the row before a step: Stap lichter and Stap zwaarder as TextButton, in sentence case', () => {
    expect(block).toMatch(/<TextButton className="shrink-0 whitespace-nowrap"[^\n]*>Stap lichter<\/TextButton>/);
    expect(block).toMatch(/<TextButton className="shrink-0 whitespace-nowrap"[^\n]*>Stap zwaarder<\/TextButton>/);
    expect(block).toContain('ladderLines.step');
    expect(block).toContain('ladderLines.test');
    expect(block).toContain('ladderLines.explain');
    expect(block).not.toMatch(/\buppercase\b/);
  });

  it('a hold has the column sec and the seconds in the number pad; extra weight is called + kg (Extra is the role of an exercise)', () => {
    expect(block).toContain("ex.timed || ex.hold ? 'sec' : <>");
    expect(block).toContain('labels.reps');
    expect(block).toContain("act.open(ex.slot, row.id, 'seconds')");
    expect(block).toContain("'+ kg'");
  });

  it('Ging het netjes?: Ja and Nee 44 px high, with its own appearance that stands still in Rustig', () => {
    const [from, to] = ['function CleanAsk', 'function addOnLine'].map((name) => block.indexOf(name));
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    const ask = block.slice(from, to);
    expect(ask).toContain('Ging het netjes?');
    expect(ask).toMatch(/h-11 min-w-\[44px\][^"]*rounded-full border/);
    expect(ask).toContain('mx-row-in');
    expect(ask).not.toMatch(/animate-/);
  });

  it('after the review: empty headings kg and RIR for a hold, Netjes rows aligned, Gewicht erbij in the number pad, help in the settings', () => {
    expect(block).toContain("added ? '+ kg' : ex.hold ? '' : 'kg'");
    expect(block).toContain("{ex.hold ? '' : labels.over}");
    const clean = menus.slice(menus.indexOf("'Netjes: ja'"), menus.indexOf('Set verwijderen'));
    expect(clean).toContain('lead={<span className="h-5 w-5 shrink-0" aria-hidden="true" />}');
    expect(read('./ForgeDock.tsx')).toContain("'Gewicht erbij'");
    // The switches stand on "Laat zien en vraagt". The explanation behind the info button comes from the declaration (`rowHelpKey`).
    for (const [id, key] of [['forge-stappen', 'forgeStappen'], ['forge-netjes', 'forgeNetjes'], ['forge-band', 'forgeBand']]) {
      expect(SHOWN_IDS.forge).toContain(id);
      expect(rowHelpKey(id)).toBe(key);
    }
  });

  it('afterwards in the set menu: three choices', () => {
    for (const t of ['Netjes: ja', 'Netjes: nee', 'Netjes: weet ik niet']) expect(menus).toContain(t);
  });

  it('the band is a Segmented with Geen, and the texts come from the engine', () => {
    expect(block).toContain('<Segmented');
    expect(block).toContain('label="Band"');
    expect(block).toContain("label: 'Geen'");
    expect(block).toContain('BAND_LABEL');
  });

  it('no hex colour, no rgba and nothing smaller than 12 px in the block', () => {
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(block).not.toMatch(/rgba?\(/);
    expect(block).not.toMatch(/text-\[(\d|1[01])px\]/);
  });
});
