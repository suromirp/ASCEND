import { describe, expect, it } from 'vitest';
import { DEFS } from '../../../engine/settingsDefs/index';
import { rowHelpKey } from '../../../engine/settingsDefs/derive';
import { SETTINGS_HELP } from '../../../data/settingsHelp';

// Elke instelling op een groepspagina heeft een verklaring in engine/settingsDefs/<groep>.ts; de uitleg achter de i
// komt daaruit (SummaryRow en rowHelpKey), nooit uit een eigen info= in de pagina (besluit 2026-11-15).
const PAGES = {
  ...import.meta.glob<string>('./*.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../../../pages/settings/SportsPage.tsx', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../../forge/ForgeSettingsSheet.tsx', { query: '?raw', import: 'default', eager: true }),
};
const sources = () => Object.entries(PAGES).map(([file, text]) => ({ file, text }));

// Een rij in een blad die deel is van een instelling en geen eigen verklaring heeft: het veld hoort bij die instelling.
const PART_OF: Record<string, string> = {
  'gewicht-zelf': 'lichaamsgewicht',
  'hartslag-drempel': 'hartslag',
  'hartslag-max': 'hartslag',
  'hartslag-rust': 'hartslag',
  'toestemming-laden': 'toestemmingen',
  'golven-licht': 'golven',
  'golven-terugblik': 'golven',
  'weekbudget-dubbel': 'weekbudget',
  // Een tweede schakelaar voor macrofactor-gewicht (Koppelingen), in het blad Lichaamsgewicht met een eigen titel
  // ("Uit MacroFactor"); daarom een eigen anker. Het zoekveld springt naar de rij op Koppelingen.
  'gewicht-macrofactor': 'lichaamsgewicht',
  // De rij Krachtblok op Forge (I-309) is een ingang naar het blad, geen eigen keuze: Doel en Slim of vast hebben hun verklaring.
  'forge-krachtblok': 'forge',
};

// `=>` mag in de tag staan (onClick={() => ...} vóór id=), zodat geen rij buiten de scan valt.
const ROW = /<(SummaryRow|SettingsRow|SettingsFieldRow|SettingsSection)\b(?:[^>]|=>)*?\bid="([^"]+)"/g;

describe('groepspagina’s en de verklaringen', () => {
  it('elke rij op een groepspagina heeft een verklaring in settingsDefs', () => {
    let rows = 0;
    for (const { file, text } of sources()) {
      for (const m of text.matchAll(ROW)) {
        rows++;
        const id = m[2];
        if (m[1] === 'SummaryRow') expect(DEFS[id], `${file}: <SummaryRow id="${id}"> zonder verklaring`).toBeDefined();
        else expect(DEFS[id] ?? DEFS[PART_OF[id]], `${file}: <${m[1]} id="${id}"> zonder verklaring`).toBeDefined();
      }
    }
    expect(rows).toBeGreaterThan(300);
  });

  it('de onderdelen in PART_OF zijn nog nodig en hun instelling bestaat', () => {
    const all = sources().map((s) => s.text).join('\n');
    for (const [part, owner] of Object.entries(PART_OF)) {
      expect(DEFS[part], `${part} heeft nu een eigen verklaring: haal hem uit PART_OF`).toBeUndefined();
      expect(DEFS[owner], owner).toBeDefined();
      expect(all, part).toContain(`id="${part}"`);
    }
  });

  // Ook geen sleutel als tekst tussen haakjes (info={'...'}); info={rowHelpKey('...')} en info={c} van een kaart mogen.
  it('geen eigen info= in de pagina’s: de uitleg komt uit de verklaring', () => {
    for (const { file, text } of sources()) expect(text, file).not.toMatch(/\binfo=(?:"|\{\s*['"`])/);
  });

  it('rowHelpKey wijst naar een verklaring en naar uitleg die bestaat', () => {
    for (const { file, text } of sources()) {
      for (const m of text.matchAll(/rowHelpKey\('([^']+)'\)/g)) {
        expect(DEFS[m[1]], `${file}: ${m[1]}`).toBeDefined();
        expect(SETTINGS_HELP[rowHelpKey(m[1]) ?? ''], `${file}: ${m[1]}`).toBeDefined();
      }
    }
  });

  // ForgeSettingsSheet geeft nog een eigen info= mee (SummaryRow negeert die); hij moet gelijk zijn aan de verklaring.
  it('een info= die SummaryRow nog krijgt, is gelijk aan de verklaring', () => {
    const extra = import.meta.glob<string>('../../forge/ForgeSettingsSheet.tsx', { query: '?raw', import: 'default', eager: true });
    for (const [file, text] of Object.entries(extra)) {
      for (const m of text.matchAll(/<SummaryRow\b(?:[^>]|=>)*?\bid="([^"]+)"(?:[^>]|=>)*?\binfo="([^"]+)"/g)) {
        expect(m[2], `${file}: ${m[1]}`).toBe(rowHelpKey(m[1]));
      }
    }
  });

  it('elke uitleg achter de i van een rij bestaat', () => {
    for (const { file, text } of sources()) {
      for (const m of text.matchAll(/<SummaryRow\b(?:[^>]|=>)*?\bid="([^"]+)"/g)) {
        const key = rowHelpKey(m[1]);
        if (key) expect(SETTINGS_HELP[key], `${file}: ${m[1]} → ${key}`).toBeDefined();
      }
    }
  });
});
