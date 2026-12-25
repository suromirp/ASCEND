// Guards the shape of the definitions in settingsDefs/: everything has one owner and the references are right. That
// the output stays the same is the job of settingsSnapshot.test.ts.

import { describe, expect, it } from 'vitest';
import { SETTINGS_INDEX } from '../../data/settingsIndex';
import { placementOf } from '../../data/settingsLayout';
import { SETTINGS_HELP, HELP } from '../../data/settingsHelp';
import { hasSettingsHelp } from '../../data/settingsHelpKeys';
import { CHOICES } from '../../data/settingsChoices';
import { ADVICE_SPECS } from './settingsDiff';
import { ALL_DEFS, DEFS, PAGE_ORDER } from './settingsDefs/index';
import { deriveChoices, deriveHelpKeys } from './settingsDefs/derive';
import type { SHOWN_PAGE } from './shownSettings';
import { ADVICE_ORDER } from './settingsDefs/order';

// The file of a group: its page id is stored and stays Dutch.
// 'laat-zien' has no file: its settings are defined in the file of the group they are about.
const FILES: Record<Exclude<(typeof PAGE_ORDER)[number], typeof SHOWN_PAGE>, string[]> = { planning: ['planning'], doel: ['goal'], forge: ['forge'], lichaam: ['body', 'connections'], app: ['today', 'data'], gidsen: ['guides'] };
const GROUP_FILES = import.meta.glob<string>('./settingsDefs/*.ts', { query: '?raw', import: 'default', eager: true });
// The parts of a large group, one folder per group. The help is not one: it reads other help files.
const GROUP_PARTS = import.meta.glob<string>(['./settingsDefs/*/*.ts', '!./settingsDefs/help/**'], { query: '?raw', import: 'default', eager: true });
const APP_SOURCES = import.meta.glob<string>(['../../**/*.ts', '../../**/*.tsx', '!../../**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
const PAGES_TSX = import.meta.glob<string>(['../../components/settings/**/*.tsx', '../../pages/settings/*.tsx'], { query: '?raw', import: 'default', eager: true });

// Rows whose title or sheet heading is an expression in the page, so the test cannot read it, with the reason.
const NOT_READ: Record<string, string> = {
  'bundel-horloge-gebruik': 'titel en bladkop zijn usageTitle in ConnectionsGroup.tsx (met Health Connect: Gebruik van je gegevens)',
};

describe('the shape of the declarations', () => {
  it('every id is there once, in the file of a group', () => {
    expect(ALL_DEFS.length, 'dubbele id').toBe(Object.keys(DEFS).length);
    for (const d of ALL_DEFS) expect(PAGE_ORDER, d.id).toContain(d.page);
  });

  it('a place in or at a row points to a row that exists, and every setting has a place', () => {
    for (const d of ALL_DEFS) {
      if ('in' in d.place || 'on' in d.place) {
        const row = 'in' in d.place ? d.place.in : d.place.on;
        expect(DEFS[row] && 'row' in DEFS[row].place, `${d.id}: ${row} is geen rij`).toBe(true);
        expect(DEFS[row].page, `${d.id} staat in een rij van een andere groep`).toBe(d.page);
      }
      expect(placementOf(d.id), `${d.id} heeft geen plek`).toBeDefined();
    }
  });

  it('a setting in the index has a sentence and keywords; a row outside it does not', () => {
    for (const d of ALL_DEFS) {
      if (d.search === false) expect(d.note === undefined && d.keywords === undefined, d.id).toBe(true);
      else {
        expect(d.note, `${d.id} zonder zin`).toBeTruthy();
        expect(d.keywords?.length, `${d.id} zonder trefwoorden`).toBeGreaterThan(0);
      }
    }
    expect(SETTINGS_INDEX.length).toBe(ALL_DEFS.filter((d) => d.search !== false).length);
  });

  it('a condition points to a setting that exists', () => {
    for (const d of ALL_DEFS) for (const b of d.showWhen ?? []) expect(DEFS[b.parent], `${d.id}: ouder ${b.parent} bestaat niet`).toBeDefined();
  });

  it('the advice keeps its order (order.ts)', () => {
    const knownAdvice = new Set(ADVICE_ORDER);
    expect(ADVICE_SPECS.map((s) => s.id).filter((id) => knownAdvice.has(id))).toEqual([...ADVICE_ORDER].filter((id) => ADVICE_SPECS.some((s) => s.id === id)));
  });
});

describe('the declarations against the help, the choices, the advice and the pages', () => {
  it('the help: every text belongs to one declaration with help: true, under one key', () => {
    const { keys, doubles } = deriveHelpKeys();
    expect(doubles, 'twee verklaringen maken dezelfde sleutel').toEqual([]);
    for (const d of ALL_DEFS) if (d.help === true) expect(HELP[d.id], `${d.id} heeft help: true maar geen tekst in help/`).toBeDefined();
    for (const id of Object.keys(HELP)) expect(DEFS[id]?.help, `uitleg ${id} hoort bij geen verklaring met help: true`).toBe(true);
    expect(Object.keys(SETTINGS_HELP).sort()).toEqual([...keys].sort());
    for (const key of keys) expect(hasSettingsHelp(key), key).toBe(true);
    for (const d of ALL_DEFS) if (d.help && d.help !== true) expect(DEFS[d.help.from]?.help, `${d.id} leent uitleg van ${d.help.from}, die zelf geen uitleg heeft`).toBe(true);
    for (const [key, c] of Object.entries(CHOICES)) if (c.help) expect(hasSettingsHelp(c.help), `keuze ${key} wijst naar uitleg ${c.help} die niet bestaat`).toBe(true);
  });

  it('the choices: every choice belongs to one declaration, under its key in CHOICES', () => {
    const { choices, doubles } = deriveChoices();
    expect(doubles, 'twee verklaringen maken dezelfde keuze').toEqual([]);
    for (const [key, def] of Object.entries(CHOICES)) expect(choices[key], `keuze ${key} hoort bij geen verklaring`).toBe(def);
    expect(Object.keys(choices).filter((k) => !(k in CHOICES)), 'keuze die niet in CHOICES staat').toEqual([]);
  });

  it('the title in Aangepaste instellingen and the group of the advice', () => {
    for (const spec of ADVICE_SPECS) {
      const d = DEFS[spec.id];
      expect(d, `advies ${spec.id} heeft geen verklaring`).toBeDefined();
      expect(d.adviceTitle ?? d.title, `adviceTitle van ${spec.id}`).toBe(spec.title);
      expect(d.page, `groep van ${spec.id}`).toBe(spec.page);
    }
    for (const d of ALL_DEFS) if (d.adviceTitle) expect(ADVICE_SPECS.some((s) => s.id === d.id), `${d.id} heeft adviceTitle zonder advies`).toBe(true);
  });

  it('the title on the page and the heading of the sheet, as the group pages write them', () => {
    // Only a row with a literal id and title, and a sheet with a literal heading. What the test cannot read this way
    // is in NOT_READ; every other rowTitle, sheet heading or title of a row outside the index must be read.
    const readTitle = new Set<string>();
    const readSheet = new Set<string>();
    for (const [file, text] of Object.entries(PAGES_TSX)) {
      for (const m of text.matchAll(/<(?:SummaryRow|SettingsRow|SettingsFieldRow)\b([^<]{0,800})/g)) {
        const id = /\bid="([^"]+)"/.exec(m[1])?.[1];
        const title = /\btitle="([^"]+)"/.exec(m[1])?.[1];
        if (!id || !title || !DEFS[id]) continue;
        expect(DEFS[id].rowTitle ?? DEFS[id].title, `${file}: rij ${id}`).toBe(title);
        readTitle.add(id);
      }
      for (const m of text.matchAll(/===\s*'([^']+)'\s*&&\s*\(?\s*<BundleSheet\b([^<]{0,600})/g)) {
        const eyebrow = /\beyebrow="([^"]+)"/.exec(m[2])?.[1];
        const title = /\btitle="([^"]+)"/.exec(m[2])?.[1];
        const line = /\bline="([^"]+)"/.exec(m[2])?.[1];
        if (!eyebrow || !title || !DEFS[m[1]]) continue;
        expect(DEFS[m[1]].sheet, `${file}: blad ${m[1]}`).toEqual({ eyebrow, title, ...(line ? { line } : {}) });
        readSheet.add(m[1]);
      }
    }
    for (const d of ALL_DEFS) {
      if (d.id in NOT_READ) continue;
      if (d.rowTitle) expect(readTitle.has(d.id), `rowTitle van ${d.id} staat op geen pagina als letterlijke titel`).toBe(true);
      if (d.search === false) expect(readTitle.has(d.id), `titel van ${d.id} (niet in de index) staat op geen pagina als letterlijke titel`).toBe(true);
      if (d.sheet) expect(readSheet.has(d.id), `bladkop van ${d.id} staat op geen pagina als letterlijke kop`).toBe(true);
    }
    for (const id of Object.keys(NOT_READ)) {
      expect(DEFS[id], `${id} in NOT_READ bestaat niet`).toBeDefined();
      expect(readTitle.has(id) && (!DEFS[id].sheet || readSheet.has(id)), `${id} wordt nu wel gelezen: haal hem uit NOT_READ`).toBe(false);
    }
  });

  it('a group file never reads the old files or the summary', () => {
    const groups = Object.entries(GROUP_FILES).filter(([file]) => Object.values(FILES).flat().some((name) => file.endsWith(`/${name}.ts`)));
    expect(groups).toHaveLength(8);
    const parts = Object.entries(GROUP_PARTS);
    expect(parts.length).toBeGreaterThanOrEqual(25);
    for (const [file, text] of [...groups, ...parts]) {
      expect(text, file).not.toMatch(/from '[^']*(settingsSummary|settingsDiff|settingsLayout|settingsIndex|settingsChoices|help\/\w+)'/);
      expect(text, `${file} haalt de uitleg binnen, die niet bij de start mag laden`).not.toMatch(/^import (?!type)[^\n]*settingsHelp'/m);
    }
  });

  it('the help does not load at start: only settingsHelpKeys.ts fetches settingsHelp.ts, with import()', () => {
    const static_ = Object.entries(APP_SOURCES)
      .filter(([file, text]) => !file.endsWith('/data/settingsHelp.ts') && /^import (?!type)[^\n]*from '[^']*\/settingsHelp'/m.test(text))
      .map(([file]) => file);
    expect(static_, 'importeer de uitleg via data/settingsHelpKeys.ts').toEqual([]);
  });
});
