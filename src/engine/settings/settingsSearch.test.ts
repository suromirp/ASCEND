import { describe, expect, it } from 'vitest';
import { normalizeSearch, searchSettings, type SearchableSetting } from './settingsSearch';
import { SETTINGS_INDEX } from '../../data/settingsIndex';
import { SETTINGS_PAGES, placementOf } from '../../data/settingsLayout';

const ids = (q: string) => searchSettings(q, SETTINGS_INDEX).map((r) => r.item.id);

describe('normalizeSearch', () => {
  it('makes lowercase and removes accents', () => {
    expect(normalizeSearch('  Stoïcijns  ')).toBe('stoicijns');
    expect(normalizeSearch('CAFÉ')).toBe('cafe');
  });
});

describe('searchSettings', () => {
  it('alcohol, weed and resting heart rate find the rows of Wat speelde er', () => {
    for (const q of ['alcohol', 'wiet', 'rusthartslag']) {
      const found = ids(q);
      expect(found, q).toContain('wat-vastgelegd');
      expect(placementOf('wat-vastgelegd')).toEqual({ page: 'lichaam', row: 'bundel-wat', sheet: true });
    }
    expect(ids('alcohol')).toEqual(expect.arrayContaining(['wat-teken', 'wat-oorzaak', 'wat-test']));
  });

  it('macrofactor now finds only the weight (MacroFactor Workouts is gone)', () => {
    const found = SETTINGS_INDEX.filter((i) => ids('macrofactor').includes(i.id));
    expect(found.length).toBeGreaterThan(0);
    for (const i of found) expect(['lichaam', 'laat-zien'], i.id).toContain(placementOf(i.id)?.page);
  });

  it('gives nothing for an empty search', () => {
    expect(ids('')).toEqual([]);
    expect(ids('   ')).toEqual([]);
  });

  it('horloge finds Garmin, at the top', () => {
    const found = ids('horloge');
    expect(found).toContain('garmin');
    expect(found).toContain('horloge-gebruik');
    expect(found.slice(0, 5)).toContain('garmin');
  });

  it('gewicht finds MacroFactor weight, body weight and backpack', () => {
    const found = ids('gewicht');
    expect(found).toContain('macrofactor-gewicht');
    expect(found).toContain('lichaamsgewicht');
    expect(found).toContain('rugzak');
  });

  it('capitals and accents do not matter', () => {
    expect(ids('GEWICHT')).toEqual(ids('gewicht'));
    expect(ids('stoicijnen')).toEqual(ids('stoïcijnen'));
    expect(ids('stoicijnen')).toContain('dagcitaat');
  });

  it('a title weighs heavier than a keyword', () => {
    const found = ids('ochtendcheck');
    expect(found[0]).toBe('ochtendcheck');
  });

  it('all words must match', () => {
    const found = ids('weer ruilen');
    expect(found).toContain('weerruil');
    expect(found).not.toContain('citaten');
    expect(ids('weer bananen')).toEqual([]);
  });

  it('a full stop or other punctuation at the end of a word does not matter', () => {
    expect(ids('horloge.')).toEqual(ids('horloge'));
    expect(ids('horloge.')).toContain('garmin');
    expect(ids('weer, ruilen!')).toContain('weerruil');
    // A dot in the middle of a word stays.
    expect(ids('intervals.icu')).toContain('garmin');
  });

  it('a start of a word is enough', () => {
    expect(ids('terugbl')).toContain('weekterugblik');
  });

  it('Hoe voelt je lijf? can be found by the words you use for it', () => {
    for (const q of ['lijf', 'spierpijn', 'stijf', 'klachten']) expect(ids(q), q).toContain('lijfvraag');
  });

  it('Lichter bij vermoeide benen can be found by muscle soreness, legs and leg day', () => {
    for (const q of ['spierpijn', 'beendag', 'lichter', 'beenindex']) expect(ids(q), q).toContain('lichterbenen');
  });

  it('puts equal scores in the order of the index', () => {
    const items: SearchableSetting[] = [
      { id: 'b', title: 'Beta', note: 'x', group: 'planning', keywords: ['zoek'] },
      { id: 'a', title: 'Alfa', note: 'x', group: 'planning', keywords: ['zoek'] },
    ];
    expect(searchSettings('zoek', items).map((r) => r.item.id)).toEqual(['b', 'a']);
  });
});

describe('the index itself', () => {
  it('has unique ids, existing groups and a help per setting', () => {
    const groupIds = new Set(SETTINGS_PAGES.map((g) => g.id));
    expect(new Set(SETTINGS_INDEX.map((i) => i.id)).size).toBe(SETTINGS_INDEX.length);
    for (const item of SETTINGS_INDEX) {
      expect(groupIds.has(item.group)).toBe(true);
      expect(item.note.length).toBeGreaterThan(10);
      expect(item.route === undefined || item.route.startsWith('/')).toBe(true);
    }
  });

  it('has the groups in the agreed order', () => {
    expect(SETTINGS_PAGES.map((g) => g.title)).toEqual([
      'Mijn week', 'Mijn doel', 'Kracht', 'Lijf en horloge', 'De app', 'Laat zien en vraagt', 'Gidsen en kennis',
    ]);
  });

  it('the group of every setting is the page where its row is', () => {
    for (const item of SETTINGS_INDEX) expect(placementOf(item.id)?.page, item.id).toBe(item.group);
  });

  it('contains no dashes', () => {
    const all = JSON.stringify([SETTINGS_INDEX, SETTINGS_PAGES]);
    expect(all).not.toMatch(/[–—]/);
  });
});
