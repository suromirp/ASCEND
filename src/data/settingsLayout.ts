// Where every setting stands: page, row, and whether a sheet opens. Search jumps to it, and a test guards that no
// setting misses a place. The id of a row is also its anchor (`instelling-<id>`). Everything comes from the
// declarations in engine/settings/settingsDefs/.

import type { AppSettings } from '../storage/core/database';
import type { Blocker, RowContext } from '../engine/settings/settingsDefs/types';
import { deriveLinks, deriveMoved, derivePageRows, deriveShowWhen } from '../engine/settings/settingsDefs/derive';

import { settingsText } from '../text/settings';

export type { Blocker, RowContext };

/** /more is the overview and /more/:groep a group. An unknown group goes back to the overview. */
export const SETTINGS_ROOT = '/more';

export type SettingsPageId = 'planning' | 'doel' | 'forge' | 'lichaam' | 'app' | 'laat-zien' | 'gidsen';

export interface SettingsPage {
  id: SettingsPageId;
  title: string;
  /** One of the five groups, or the block of its own below them. */
  part: 'groups' | 'shown' | 'guides';
  /** Former names, so the search field still finds what stood under them. */
  also?: string;
}

/** The fixed order on the overview. The ids stay, the titles say what you want to arrange. */
export const SETTINGS_PAGES: SettingsPage[] = [
  { id: 'planning', title: settingsText.groups.week, part: 'groups', also: 'Planning' },
  { id: 'doel', title: settingsText.groups.goal, part: 'groups', also: 'Doel en tochten' },
  { id: 'forge', title: 'Kracht', part: 'groups', also: 'Forge' },
  { id: 'lichaam', title: settingsText.groups.body, part: 'groups', also: 'Lichaam Koppelingen' },
  { id: 'app', title: settingsText.groups.app, part: 'groups', also: 'Vandaag en meldingen, Gegevens en back-up' },
  { id: 'laat-zien', title: settingsText.shown.title, part: 'shown' },
  { id: 'gidsen', title: settingsText.groups.guides, part: 'guides' },
];

/** The row of the adjusted choices: on the overview, not in a group. */
export const ADJUSTED_ROW = 'aangepast';

/** Groups that are gone; their routes forward to the group that took over. */
export const OLD_PAGE_IDS: Partial<Record<string, SettingsPageId>> = { vandaag: 'app', koppelingen: 'lichaam', gegevens: 'app' };

export const settingsPageRoute = (id: SettingsPageId): string => `${SETTINGS_ROOT}/${id}`;
/** "Fijn afstellen" is a page of its own: /more/<groep>/geavanceerd. */
export const settingsAdvancedRoute = (id: SettingsPageId): string => `${SETTINGS_ROOT}/${id}/geavanceerd`;
export const isSettingsPageId = (value: string | undefined): value is SettingsPageId => SETTINGS_PAGES.some((p) => p.id === value);
export const settingsPageTitle = (id: SettingsPageId): string => SETTINGS_PAGES.find((p) => p.id === id)?.title ?? '';
export const settingsPageAlso = (id: SettingsPageId): string => SETTINGS_PAGES.find((p) => p.id === id)?.also ?? '';

/**
 * All rows per page, in order. `advanced` rows are on the page "Fijn afstellen", which only exists with at least two of
 * them. `footer` is text at the bottom and no row. A row `bundel-...` opens a sheet with separate choices; those are
 * in MOVED with `sheet: true`, so search and old anchors still find them.
 */
export interface PageRows {
  rows: string[];
  advanced: string[];
  footer?: string[];
}

export const PAGE_ROWS: Record<SettingsPageId, PageRows> = derivePageRows();

export const allRowIds = (page: SettingsPageId): string[] => [...PAGE_ROWS[page].rows, ...PAGE_ROWS[page].advanced, ...(PAGE_ROWS[page].footer ?? [])];

export const isAdvancedRow = (page: SettingsPageId, rowId: string): boolean => PAGE_ROWS[page].advanced.includes(rowId);

export function pageOfRow(rowId: string): SettingsPageId | undefined {
  return SETTINGS_PAGES.find((p) => allRowIds(p.id).includes(rowId))?.id;
}

export interface SettingPlacement {
  page: SettingsPageId;
  row: string;
  /** The setting is in the sheet of the row, so the jump opens the sheet. */
  sheet?: boolean;
  /** No row but a link to another page (Reisplanner, Paklijst): the search result opens that page. */
  link?: boolean;
}

// These have no row; the search field still finds them.
const LINKS: Record<string, SettingsPageId> = deriveLinks();

// Settings that do not stand on a row with their own id.
const MOVED: Record<string, { row: string; sheet?: boolean }> = deriveMoved();

// Per row that only opens a sheet the settings in that sheet.
export const SHEET_ROWS: Record<string, string[]> = {};
for (const [id, { row, sheet }] of Object.entries(MOVED)) if (sheet && row.startsWith('bundel-')) (SHEET_ROWS[row] ??= []).push(id);

/** Undefined when the id does not exist. */
export function placementOf(settingId: string): SettingPlacement | undefined {
  const link = LINKS[settingId];
  if (link) return { page: link, row: settingId, link: true };
  const moved = MOVED[settingId];
  const row = moved?.row ?? settingId;
  const page = pageOfRow(row);
  if (!page) return undefined;
  return { page, row, ...(moved?.sheet ? { sheet: true } : {}) };
}

// What belongs to another setting does not exist while that one is off: hidden, not greyed out. The first condition
// that fails says why the row is missing and which setting solves it. The summary, the search field and the pages all
// read this.

export const SHOW_WHEN: Record<string, Blocker[]> = deriveShowWhen();

/** Undefined when the row is there. */
export function blockerOf(rowId: string, settings: AppSettings, ctx: RowContext): Blocker | undefined {
  return SHOW_WHEN[rowId]?.find((b) => !b.ok(settings, ctx));
}

export const isRowShown = (rowId: string, settings: AppSettings, ctx: RowContext): boolean => blockerOf(rowId, settings, ctx) === undefined;
