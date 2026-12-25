import { describe, expect, it } from 'vitest';
import { SETTINGS_INDEX } from './settingsIndex';
import { PAGE_ROWS, SETTINGS_PAGES, SHOW_WHEN, allRowIds, isSettingsPageId, pageOfRow, placementOf, settingsPageRoute, settingsAdvancedRoute, isAdvancedRow, SETTINGS_ROOT, ADJUSTED_ROW, OLD_PAGE_IDS } from './settingsLayout';
import { ALL_SHOWN, SHOWN_PAGE } from '../engine/settings/shownSettings';
import { searchSettings } from '../engine/settings/settingsSearch';

// Rows that are no setting to search for.
const NOT_SEARCHABLE: string[] = [];

// The ceiling: who adds a row takes one away, or puts it in a sheet or under "Geavanceerd". The row "Geavanceerd"
// itself does not count: it is the door to a page of its own.
const MAX_ROWS = 12;
// The calibration set is on the page itself, so the card in the training can jump to it. "Afvinken telt als het doel"
// and "Hoeveel over na een set" are there because the sheet "Zo lees je dit" in Forge shows them.
// "Laat zien en vraagt" is the one page for every switch of a card, question or proposal, so it has all of them and the
// profile above.
const ROWS_FOR: Partial<Record<string, number>> = { forge: 15, [SHOWN_PAGE]: ALL_SHOWN.length + 1 };
const MAX_ADVANCED = 6;
const MIN_ADVANCED = 2;

describe('the layout in groups', () => {
  it('has five groups, the page with every switch and the guides, each with its own route', () => {
    expect(SETTINGS_PAGES.map((p) => p.id)).toEqual(['planning', 'doel', 'forge', 'lichaam', 'app', 'laat-zien', 'gidsen']);
    expect(SETTINGS_PAGES.filter((p) => p.part === 'groups').map((p) => p.title)).toEqual(['Mijn week', 'Mijn doel', 'Kracht', 'Lijf en horloge', 'De app']);
    expect(settingsPageRoute('forge')).toBe(`${SETTINGS_ROOT}/forge`);
    expect(isSettingsPageId('forge')).toBe(true);
    expect(isSettingsPageId('rommel')).toBe(false);
    expect(isSettingsPageId(undefined)).toBe(false);
  });

  it('every row is on exactly one page', () => {
    const all = SETTINGS_PAGES.flatMap((p) => allRowIds(p.id));
    expect(new Set(all).size).toBe(all.length);
    for (const page of SETTINGS_PAGES) for (const row of allRowIds(page.id)) expect(pageOfRow(row)).toBe(page.id);
  });

  it('every setting from the index has a place on a row of a page, or is a reference', () => {
    for (const item of SETTINGS_INDEX) {
      const placement = placementOf(item.id);
      expect(placement, `${item.id} heeft geen plek`).toBeDefined();
      if (placement!.link) expect(item.route ?? item.id, item.id).toBeTruthy();
      else expect(allRowIds(placement!.page), `${item.id} staat op ${placement!.row}`).toContain(placement!.row);
    }
  });

  it('every row that you can search for is in the index', () => {
    const ids = new Set(SETTINGS_INDEX.map((i) => i.id));
    const targets = new Set(Object.values(placementsByRow()));
    const missing = SETTINGS_PAGES.flatMap((p) => allRowIds(p.id)).filter((row) => !ids.has(row) && !NOT_SEARCHABLE.includes(row) && !targets.has(row));
    expect(missing).toEqual([]);
  });

  it('a setting that is in the sheet of a row opens that sheet', () => {
    expect(placementOf('herinnering-gewicht')).toEqual({ page: 'lichaam', row: 'lichaamsgewicht', sheet: true });
    expect(placementOf('weervolgt')).toEqual({ page: 'app', row: 'weerplaats', sheet: true });
    expect(placementOf('sportschool')).toEqual({ page: 'forge', row: 'bundel-sportschool', sheet: true });
    expect(placementOf('stangen')).toEqual({ page: 'forge', row: 'bundel-sportschool', sheet: true });
    expect(placementOf('forge-signaal')).toEqual({ page: 'forge', row: 'bundel-rusttimer', sheet: true });
    expect(placementOf('forge-bereik')).toEqual({ page: 'forge', row: 'bundel-rekenmodel', sheet: true });
    expect(placementOf('rustdag')).toEqual({ page: 'planning', row: 'bundel-dagen', sheet: true });
    expect(placementOf('zware-dingen')).toEqual({ page: 'planning', row: 'meerdere', sheet: true });
    expect(placementOf('lucht-vanaf')).toEqual({ page: 'app', row: 'lucht', sheet: true });
    expect(placementOf('lichterbenen')).toEqual({ page: 'planning', row: 'lichterbenen' });
    expect(placementOf('lichterbenen-hoe')).toEqual({ page: 'planning', row: 'lichterbenen', sheet: true });
    expect(placementOf('horloge-status-week')).toEqual({ page: 'laat-zien', row: 'horloge-status' });
    expect(placementOf('bestaat-niet')).toBeUndefined();
  });

  it('a normal row opens no sheet, an old anchor stays findable', () => {
    expect(placementOf('forge')).toEqual({ page: 'forge', row: 'forge' });
    expect(placementOf('ochtendcheck')).toEqual({ page: 'laat-zien', row: 'ochtendcheck' });
    expect(placementOf('beweging')).toEqual({ page: 'app', row: 'bundel-gevoel', sheet: true });
  });

  it('what is no setting is no longer a row, and stays findable as reference', () => {
    const rows = SETTINGS_PAGES.flatMap((p) => allRowIds(p.id));
    for (const gone of ['forge-open', 'reisplanner', 'paklijst', 'horloge-status-week']) expect(rows, gone).not.toContain(gone);
    expect(placementOf('reisplanner')).toEqual({ page: 'doel', row: 'reisplanner', link: true });
    expect(placementOf('paklijst')).toEqual({ page: 'doel', row: 'paklijst', link: true });
    expect(placementOf('health-connect')).toEqual({ page: 'lichaam', row: 'health-connect' });
    expect(PAGE_ROWS.app.footer).toEqual(['versie']);
    expect(placementOf('versie')).toEqual({ page: 'app', row: 'versie' });
  });

  it('what is behind Geavanceerd is a row of the same page', () => {
    expect(PAGE_ROWS.forge.advanced).toEqual(['trainingsduur', 'forge-tijdsgrens', 'forge-niet-past', 'bundel-rekenmodel', 'bundel-invullen']);
    expect(pageOfRow('bundel-rekenmodel')).toBe('forge');
    expect(pageOfRow('forge-bergspieren-aan')).toBe('laat-zien');
  });

  it('Geavanceerd is a page of its own under the group, and search still finds the rows there', () => {
    expect(settingsAdvancedRoute('forge')).toBe(`${SETTINGS_ROOT}/forge/geavanceerd`);
    expect(isAdvancedRow('forge', 'bundel-rekenmodel')).toBe(true);
    expect(isAdvancedRow('forge', 'forge')).toBe(false);
    // A setting in the sheet of an advanced row points at that row.
    const place = placementOf('forge-vermoeidheid');
    expect(place?.row).toBe('bundel-rekenmodel');
    expect(isAdvancedRow(place!.page, place!.row)).toBe(true);
    expect(placementOf('ochtend-vanaf')).toEqual({ page: 'app', row: 'bundel-momenten', sheet: true });
    expect(placementOf('korte-nacht')).toEqual({ page: 'laat-zien', row: 'korte-nacht' });
  });

  it('every group that is gone forwards to one that exists', () => {
    expect(OLD_PAGE_IDS).toEqual({ vandaag: 'app', koppelingen: 'lichaam', gegevens: 'app' });
  });

  it('what you changed yourself has no row in a group, and search still finds it', () => {
    expect(placementOf(ADJUSTED_ROW)).toEqual({ page: 'app', row: ADJUSTED_ROW, link: true });
    expect(SETTINGS_PAGES.flatMap((p) => allRowIds(p.id))).not.toContain(ADJUSTED_ROW);
    for (const old of ['aangepaste instellingen', 'wat je zelf veranderde']) expect(searchSettings(old, SETTINGS_INDEX).map((r) => r.item.id)).toContain(ADJUSTED_ROW);
  });

  it('search finds every setting by its own title', () => {
    for (const item of SETTINGS_INDEX) {
      const found = searchSettings(item.title, SETTINGS_INDEX).map((r) => r.item.id);
      expect(found, `"${item.title}" vindt ${item.id} niet`).toContain(item.id);
    }
  });

  it('search finds a setting by the name of the sheet it is now in too', () => {
    const find = (q: string) => searchSettings(q, SETTINGS_INDEX).map((r) => r.item.id);
    expect(find('rekenmodel')).toContain('forge-vermoeidheid');
    expect(find('rusttimer')).toContain('forge-geluid');
    expect(find('dagen en tijd')).toContain('rustdag');
    expect(find('mijn sportschool')).toContain('kabels');
    expect(find('weer en kleding')).toContain('weerruil');
  });
});

describe('the ceiling per group', () => {
  for (const page of SETTINGS_PAGES) {
    it(`${page.title}: at most ${MAX_ROWS} rows and at most ${MAX_ADVANCED} under Geavanceerd, which is only there with at least ${MIN_ADVANCED}`, () => {
      const { rows, advanced } = PAGE_ROWS[page.id];
      expect(rows.length, `${page.id} heeft ${rows.length} rijen`).toBeLessThanOrEqual(ROWS_FOR[page.id] ?? MAX_ROWS);
      expect(advanced.length, `${page.id} heeft ${advanced.length} rijen onder Geavanceerd`).toBeLessThanOrEqual(MAX_ADVANCED);
      if (advanced.length > 0) expect(advanced.length, `${page.id}: Geavanceerd met een rij`).toBeGreaterThanOrEqual(MIN_ADVANCED);
    });
  }

  it('every condition belongs to a row or to a choice that is in the index or in a sheet', () => {
    const ids = new Set(SETTINGS_INDEX.map((i) => i.id));
    const rows = new Set(SETTINGS_PAGES.flatMap((p) => allRowIds(p.id)));
    for (const row of Object.keys(SHOW_WHEN)) expect(ids.has(row) || rows.has(row), row).toBe(true);
  });
});

function placementsByRow(): Record<string, string> {
  return Object.fromEntries(SETTINGS_INDEX.flatMap((i) => {
    const p = placementOf(i.id);
    return p ? [[i.id, p.row]] : [];
  }));
}

describe('viewing data fields', () => {
  // This row belongs to "Gidsen", beside "Trainingsplekken" and "Bronnen".
  it('searching for "datavelden" finds the row that goes to the page, at Gidsen', () => {
    const found = searchSettings('datavelden', SETTINGS_INDEX).map((r) => r.item.id);
    expect(found).toContain('datavelden-bekijken');
    expect(pageOfRow('datavelden-bekijken')).toBe('gidsen');
    expect(isAdvancedRow('gidsen', 'datavelden-bekijken')).toBe(false);
    expect(allRowIds('lichaam')).not.toContain('datavelden-bekijken');
    expect(SETTINGS_INDEX.find((i) => i.id === 'datavelden-bekijken')?.route).toBe('/horloge/datavelden');
  });
});
