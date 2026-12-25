import { describe, expect, it } from 'vitest';
import { SETTINGS_HELP } from './settingsHelp';
import { rowHelpKey } from '../engine/settings/settingsDefs/derive';

const GROUPS = import.meta.glob<string>('../components/settings/groups/*.tsx', { query: '?raw', import: 'default', eager: true });
const sources = () => Object.entries(GROUPS).map(([file, text]) => ({ file, text }));

describe('help with the settings', () => {
  it('has a sentence up front and at least one point, without dashes', () => {
    for (const [key, h] of Object.entries(SETTINGS_HELP)) {
      expect(h.title, key).not.toBe('');
      expect(h.lead, key).not.toBe('');
      expect(h.points.length, key).toBeGreaterThan(0);
      expect(JSON.stringify(h), key).not.toMatch(/[–—]/);
    }
  });

  it('every row with help points to help that exists', () => {
    for (const { file, text } of sources()) {
      for (const m of text.matchAll(/<SummaryRow\b[^>]*?\bid="([^"]+)"/g)) {
        const key = rowHelpKey(m[1]);
        if (key) expect(SETTINGS_HELP[key], `${file}: ${m[1]}`).toBeDefined();
      }
    }
  });

  it('the help that already existed is attached to its row', () => {
    const all = sources().map((s) => s.text).join('\n');
    const rows: Record<string, string> = { meerdere: 'meerdere', lichaamsgewicht: 'gewicht', hartslag: 'drempel', 'kleding-voorkeur': 'kleding', trainingsduur: 'trainingsduur' };
    for (const [id, key] of Object.entries(rows)) {
      expect(rowHelpKey(id), id).toBe(key);
      expect(all, id).toMatch(new RegExp(`id="${id}"|rowHelpKey\\('${id}'\\)`));
    }
  });
});
