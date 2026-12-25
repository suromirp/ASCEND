// Which row waits for which source. While a source is not in yet the row says "Bezig…" instead of a value that is not
// right yet. A source has a limit of its own (utils/loadParts.ts), so that stays short.

export type SettingsSource = 'watch' | 'storage' | 'snapshots' | 'autoBackup' | 'streams' | 'storageUse' | 'device' | 'healthConnect';

const ROWS: Record<string, readonly SettingsSource[]> = {
  garmin: ['watch'],
  'health-connect': ['healthConnect'],
  opslag: ['storage'],
  momentopnamen: ['snapshots'],
  app: ['snapshots'],
  'auto-backup': ['autoBackup'],
  backupmap: ['autoBackup'],
  'ruimte-app': ['storageUse'],
  'reeksen-ruimte': ['streams'],
  toestemmingen: ['device', 'storage'],
  'bundel-meldingen': ['device'],
};

function leansOn(rowId: string, list: readonly SettingsSource[] | undefined): boolean {
  if (!list || list.length === 0) return false;
  return (ROWS[rowId] ?? []).some((s) => list.includes(s));
}

// The source is not in yet, for the first time.
export const isRowPending = leansOn;
// The source gave no answer in time or failed, and there was no value yet.
export const isRowUnknown = leansOn;
