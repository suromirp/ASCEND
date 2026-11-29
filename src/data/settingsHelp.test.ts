import { describe, expect, it } from 'vitest';
import { SETTINGS_HELP } from './settingsHelp';
import { rowHelpKey } from '../engine/settingsDefs/derive';

const GROUPS = import.meta.glob<string>('../components/settings/groups/*.tsx', { query: '?raw', import: 'default', eager: true });
const sources = () => Object.entries(GROUPS).map(([file, text]) => ({ file, text }));

describe('uitleg bij de instellingen', () => {
  it('heeft een zin vooraf en minstens één punt, zonder gedachtestreepjes', () => {
    for (const [key, h] of Object.entries(SETTINGS_HELP)) {
      expect(h.title, key).not.toBe('');
      expect(h.lead, key).not.toBe('');
      expect(h.points.length, key).toBeGreaterThan(0);
      expect(JSON.stringify(h), key).not.toMatch(/[–—]/);
    }
  });

  it('elke rij met uitleg wijst naar uitleg die bestaat', () => {
    for (const { file, text } of sources()) {
      for (const m of text.matchAll(/<SummaryRow\b[^>]*?\bid="([^"]+)"/g)) {
        const key = rowHelpKey(m[1]);
        if (key) expect(SETTINGS_HELP[key], `${file}: ${m[1]}`).toBeDefined();
      }
    }
  });

  // De uitleg komt sinds de verklaringen uit engine/settingsDefs/<groep>.ts (rowHelpKey); de rij staat op de pagina.
  it('de uitleg die al bestond hangt aan zijn rij', () => {
    const all = sources().map((s) => s.text).join('\n');
    const rows: Record<string, string> = { meerdere: 'meerdere', lichaamsgewicht: 'gewicht', hartslag: 'drempel', 'kleding-voorkeur': 'kleding', trainingsduur: 'trainingsduur' };
    for (const [id, key] of Object.entries(rows)) {
      expect(rowHelpKey(id), id).toBe(key);
      expect(all, id).toMatch(new RegExp(`id="${id}"|rowHelpKey\\('${id}'\\)`));
    }
  });
});
