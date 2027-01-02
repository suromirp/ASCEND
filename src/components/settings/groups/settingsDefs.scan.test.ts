import { describe, expect, it } from 'vitest';
import { DEFS } from '../../../engine/settings/settingsDefs/index';
import { ALL_SHOWN } from '../../../engine/settings/shownSettings';
import { rowHelpKey } from '../../../engine/settings/settingsDefs/derive';
import { SETTINGS_HELP } from '../../../data/settingsHelp';

// Every setting on a group page has a definition in engine/settings/settingsDefs/<group>.ts. The explanation comes
// from there (SummaryRow and rowHelpKey), never from an info= in the page.
const PAGES = {
  ...import.meta.glob<string>('./*.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../../../pages/settings/SportsPage.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../../forge/session/ForgeSettingsSheet.tsx', { query: '?raw', import: 'default', eager: true }),
};
const sources = () => Object.entries(PAGES).map(([file, text]) => ({ file, text }));

// A row in a sheet that is part of a setting and has no definition of its own: the field belongs to that setting.
const PART_OF: Record<string, string> = {
  'gewicht-zelf': 'lichaamsgewicht',
  'hartslag-drempel': 'hartslag',
  'hartslag-labtest': 'hartslag',
  'hartslag-verloop': 'hartslag',
  'labtest-dag': 'hartslag',
  'labtest-tweede': 'hartslag',
  'labtest-eerste': 'hartslag',
  'hartslag-max': 'hartslag',
  'hartslag-rust': 'hartslag',
  'hartslag-geboortejaar': 'hartslag',
  'jouw-band': 'live-hartslag',
  'toestemming-laden': 'toestemmingen',
  'golven-licht': 'golven',
  'weekbudget-dubbel': 'weekbudget',
  // A second switch for macrofactor-gewicht (Koppelingen), in the Lichaamsgewicht sheet with a title of its own, so it
  // has its own anchor. The search field jumps to the row on Koppelingen.
  'gewicht-macrofactor': 'lichaamsgewicht',
  // The Krachtblok row on Forge is a way in to the sheet and no choice of its own: Doel and Slim of vast have their
  // definitions.
  'forge-krachtblok': 'forge',
};

// The tag may hold `=>` (onClick={() => ...} before id=), so that no row falls outside the scan.
const ROW = /<(SummaryRow|SettingsRow|SettingsFieldRow|SettingsSection)\b(?:[^>]|=>)*?\bid="([^"]+)"/g;

describe('group pages and the declarations', () => {
  it('every row on a group page has a declaration in settingsDefs', () => {
    let rows = 0;
    for (const { file, text } of sources()) {
      for (const m of text.matchAll(ROW)) {
        rows++;
        const id = m[2];
        if (m[1] === 'SummaryRow') expect(DEFS[id], `${file}: <SummaryRow id="${id}"> zonder verklaring`).toBeDefined();
        else expect(DEFS[id] ?? DEFS[PART_OF[id]], `${file}: <${m[1]} id="${id}"> zonder verklaring`).toBeDefined();
      }
    }
    // The rows of "Laat zien en vraagt" come from its list and not from a tag each.
    for (const id of ALL_SHOWN) expect(DEFS[id], id).toBeDefined();
    expect(rows + ALL_SHOWN.length).toBeGreaterThan(300);
  });

  it('the parts in PART_OF are still needed and their setting exists', () => {
    const all = sources().map((s) => s.text).join('\n');
    for (const [part, owner] of Object.entries(PART_OF)) {
      expect(DEFS[part], `${part} heeft nu een eigen verklaring: haal hem uit PART_OF`).toBeUndefined();
      expect(DEFS[owner], owner).toBeDefined();
      expect(all, part).toContain(`id="${part}"`);
    }
  });

  // Not a key as text between braces either (info={'...'}); info={rowHelpKey('...')} and info={c} of a card are
  // allowed.
  it('no own info= in the pages: the help comes from the declaration', () => {
    for (const { file, text } of sources()) expect(text, file).not.toMatch(/\binfo=(?:"|\{\s*['"`])/);
  });

  it('rowHelpKey points to a declaration and to help that exists', () => {
    for (const { file, text } of sources()) {
      for (const m of text.matchAll(/rowHelpKey\('([^']+)'\)/g)) {
        expect(DEFS[m[1]], `${file}: ${m[1]}`).toBeDefined();
        expect(SETTINGS_HELP[rowHelpKey(m[1]) ?? ''], `${file}: ${m[1]}`).toBeDefined();
      }
    }
  });

  // ForgeSettingsSheet still passes an info= of its own, which SummaryRow ignores; it must equal the definition.
  it('an info= that SummaryRow still gets is equal to the declaration', () => {
    const extra = import.meta.glob<string>('../../forge/session/ForgeSettingsSheet.tsx', { query: '?raw', import: 'default', eager: true });
    for (const [file, text] of Object.entries(extra)) {
      for (const m of text.matchAll(/<SummaryRow\b(?:[^>]|=>)*?\bid="([^"]+)"(?:[^>]|=>)*?\binfo="([^"]+)"/g)) {
        expect(m[2], `${file}: ${m[1]}`).toBe(rowHelpKey(m[1]));
      }
    }
  });

  it('every help behind the i of a row exists', () => {
    for (const { file, text } of sources()) {
      for (const m of text.matchAll(/<SummaryRow\b(?:[^>]|=>)*?\bid="([^"]+)"/g)) {
        const key = rowHelpKey(m[1]);
        if (key) expect(SETTINGS_HELP[key], `${file}: ${m[1]} → ${key}`).toBeDefined();
      }
    }
  });
});
