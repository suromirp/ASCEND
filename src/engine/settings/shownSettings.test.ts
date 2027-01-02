import { describe, expect, it } from 'vitest';
import { PAGE_ROWS, placementOf } from '../../data/settingsLayout';
import { settingsText } from '../../text/settings';
import type { AppSettings } from '../../storage/core/database';
import { ALL_DEFS, DEFS } from './settingsDefs/index';
import { isOutOfSight } from './fixedSettings';
import { rowSummary } from './settingsSummary';
import { differenceIdsOnPage, resetPatch } from './settingsDiff';
import { needsWeather } from './overviewSettings';
import { ALL_SHOWN, DECIDES_WEATHER, SHOWN_IDS, SHOWN_PAGE, SHOWN_PLACES } from './shownSettings';
import { groupSummary } from './summary/summaryGroups';
import { shownOff } from './summary/summaryShown';
import type { SettingsFacts } from './summary/summaryTypes';

// Every file that draws rows of the settings. The new page has no literal rows: it reads the list.
const SOURCES = import.meta.glob<string>(['../../components/settings/**/*.tsx', '../../pages/settings/*.tsx'], { query: '?raw', import: 'default', eager: true });

const facts = (settings: Partial<AppSettings> = {}): SettingsFacts => ({
  today: '2026-12-23', settings: { strengthTrackedExternally: false, introSoundEnabled: true, ...settings }, dailyTimeBudget: {}, pairing: 'automatic',
  position: null, goal: null, treks: 0, vacations: 0, activeInjuries: 0, ambition: { chosen: 'standaard', effective: 'standaard' }, weight: null, hasBodyFat: false,
  watch: null, strengthDurations: [], folderSupported: true, folderChosen: false, storage: 'protected', snapshots: 0, buildLabel: '', longSundayVisible: false,
});

describe('Laat zien en vraagt: one page for every switch', () => {
  it('has every switch once, in the order of the list, below the profile', () => {
    expect(new Set(ALL_SHOWN).size).toBe(ALL_SHOWN.length);
    expect(PAGE_ROWS[SHOWN_PAGE]).toEqual({ rows: ['kaarten', ...ALL_SHOWN], advanced: [] });
    for (const place of SHOWN_PLACES) expect(SHOWN_IDS[place].length, place).toBeGreaterThan(0);
    for (const id of ALL_SHOWN) expect(placementOf(id), id).toEqual({ page: SHOWN_PAGE, row: id });
  });

  it('a definition on this page is in the list, so it has a switch', () => {
    const here = ALL_DEFS.filter((d) => d.page === SHOWN_PAGE && 'row' in d.place).map((d) => d.id).sort();
    expect(here).toEqual(['kaarten', ...ALL_SHOWN].sort());
  });

  it('a moved switch is on no other page or sheet of the settings', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(20);
    for (const [file, text] of Object.entries(SOURCES)) for (const id of ALL_SHOWN) expect(text.includes(`id="${id}"`), `${id} staat ook in ${file}`).toBe(false);
  });

  it('the rows that came in from main show their value', () => {
    expect(rowSummary('oefening-terug', facts()).value).toBe('Vanzelf');
    expect(rowSummary('bundel-weekmelding', facts()).value).toBe('Eerst een voorstel');
  });

  it('is on or off, never a choice, and never a value the app picks itself', () => {
    const f = facts();
    for (const id of ALL_SHOWN) {
      expect(rowSummary(id, f).checked, id).toBeTypeOf('boolean');
      expect(DEFS[id].choice, id).toBeUndefined();
      expect(isOutOfSight(id, f.settings), id).toBe(false);
    }
  });

  it('the overview counts what is off, and only what is there', () => {
    // The plates are off in the advice, so a phone that never chose anything says all is on.
    expect(shownOff(facts())).toEqual([]);
    expect(groupSummary(SHOWN_PAGE, facts()).value).toBe('Alles aan');
    const allOn = facts({ strengthModel: { showPlates: true } });
    expect(groupSummary(SHOWN_PAGE, allOn)).toEqual({ value: 'Alles aan', sub: settingsText.shown.line });
    const some = facts({ overviews: { dayWeather: false }, strengthModel: { showPlates: true, ladderRow: false } });
    // Ging het netjes? and the band need the ladder row, so they are gone and do not count.
    expect(shownOff(some)).toEqual(['dagweer', 'forge-stappen']);
    expect(groupSummary(SHOWN_PAGE, some).value).toBe('2 uit');
  });

  it('a reset of the page leaves out what decides whether the weather is fetched', () => {
    const settings = facts({ overviews: { weatherLine: false, dayWeather: false, weatherSwap: false, clothingAdvice: false, moonLine: false } }).settings;
    expect(needsWeather(settings.overviews)).toBe(false);
    expect(differenceIdsOnPage(settings, SHOWN_PAGE)).toEqual(['maanstand']);
    const { now, plan } = resetPatch(settings, differenceIdsOnPage(settings, SHOWN_PAGE));
    expect(plan).toEqual({});
    expect(needsWeather(now.overviews)).toBe(false);
    for (const id of DECIDES_WEATHER) expect(ALL_SHOWN, id).toContain(id);
  });
});
