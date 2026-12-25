// Adds lines to `AppSettings.sportRestOffers`, and only adds. Reads and writes in one transaction from what is stored,
// so two tabs that write at the same time build on each other and a line never comes twice. Lines older than 30 days
// drop out when read, so they are not written back either.

import { MetaRepo } from '../core/databaseRepos';
import { DEFAULT_SETTINGS, type AppSettings } from '../settings/databaseSettings';
import { appendRows, parseSportRestOffers, type SportRestOffer } from '../../engine/history/sportRestOffer';

export async function appendSportRestOffers(rows: readonly SportRestOffer[], today: string): Promise<AppSettings> {
  return MetaRepo.update<AppSettings>('settings', (stored) => {
    const base = { ...DEFAULT_SETTINGS, ...stored };
    const current = parseSportRestOffers(base.sportRestOffers, today).list ?? [];
    return { ...base, sportRestOffers: appendRows(current, rows) };
  });
}
