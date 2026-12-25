// Whether a setting is on the page now. What belongs to another setting does not exist while that one is off. The
// conditions are in `SHOW_WHEN` (data/settingsLayout.ts); this file gives the search field the reason and the setting
// that solves it.

import { SHOW_WHEN, blockerOf, placementOf, type SettingsPageId } from '../../data/settingsLayout';
import { rowContext } from './settingsSummary';
import { type SettingsFacts } from './summary/summaryTypes';
import { adviceDifferences } from './settingsDiff';
import type { AppSettings } from '../../storage/core/database';

export type Availability = { available: true } | { available: false; reason: string; parent: string };

export function rowAvailability(rowId: string, facts: SettingsFacts): Availability {
  const blocker = blockerOf(rowId, facts.settings, rowContext(facts));
  return blocker ? { available: false, reason: blocker.reason, parent: blocker.parent } : { available: true };
}

// First the setting's own conditions, then those of the row or sheet it is in.
export function settingAvailabilityOnPage(settingId: string, facts: SettingsFacts): Availability {
  const own = rowAvailability(settingId, facts);
  if (!own.available) return own;
  const placement = placementOf(settingId);
  return placement && placement.row !== settingId ? rowAvailability(placement.row, facts) : own;
}

// Where a difference from the advice jumps to: the row itself or, when that is hidden now, the row that solves it,
// with the reason.
export interface AdviceTarget { page: SettingsPageId; row: string; sheet?: boolean; reason?: string }
export function adviceTarget(settingId: string, facts: SettingsFacts): AdviceTarget | undefined {
  const own = placementOf(settingId);
  if (!own) return undefined;
  const availability = settingAvailabilityOnPage(settingId, facts);
  if (availability.available) return { page: own.page, row: own.row, ...(own.sheet ? { sheet: true } : {}) };
  const parent = placementOf(availability.parent) ?? own;
  return { page: parent.page, row: parent.row, ...(parent.sheet ? { sheet: true } : {}), reason: availability.reason };
}

export const CONDITIONAL_ROWS = Object.keys(SHOW_WHEN);

// The rows on which something differs from the advice. A setting in the sheet of a row counts for that row, so the row
// gets the label "aangepast".
export function adjustedRows(settings: AppSettings, page?: SettingsPageId): Set<string> {
  const rows = new Set<string>();
  for (const d of adviceDifferences(settings)) {
    const placement = placementOf(d.id);
    if (placement && (page === undefined || placement.page === page)) rows.add(placement.row);
  }
  return rows;
}
