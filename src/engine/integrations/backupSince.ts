// Counts by id, not by time: a log can have a `completedAt` from before the backup (a session closed on an earlier day,
// the watch, MacroFactor) and still be saved after it. When the list of ids does not belong to the last backup, for
// example after settings from an older app, it counts by time.

export interface LastBackupLogs {
  // The same time as lastExportedAt of that backup.
  at: string;
  ids: string[];
}

export function readLastBackupLogs(raw: unknown): LastBackupLogs | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as { at?: unknown; ids?: unknown };
  if (typeof r.at !== 'string' || !Array.isArray(r.ids)) return undefined;
  return { at: r.at, ids: r.ids.filter((id): id is string => typeof id === 'string') };
}

export function backupMadeSettings(at: string, logIds: readonly string[] | undefined): { lastExportedAt: string; lastBackupLogs?: LastBackupLogs } {
  return { lastExportedAt: at, ...(logIds ? { lastBackupLogs: { at, ids: [...logIds] } } : {}) };
}

export interface BackupPair {
  lastExportedAt?: string;
  lastBackupLogs?: unknown;
}

const momentMs = (at: unknown): number => (typeof at === 'string' ? Date.parse(at) : NaN);

/**
 * Moves a last backup that lies in the future to now, and its list along with it, so that the count stays by id. A
 * device whose clock ran ahead would otherwise stop the automatic backup and the reminder until that date. Returns the
 * same object when there is nothing to straighten.
 */
export function straightBackupPair<T extends BackupPair>(pair: T, nowMs: number): T {
  const ms = momentMs(pair.lastExportedAt);
  if (!Number.isFinite(ms) || ms <= nowMs) return pair;
  const at = new Date(nowMs).toISOString();
  const known = readLastBackupLogs(pair.lastBackupLogs);
  const next: T = { ...pair, lastExportedAt: at };
  if (known && known.at === pair.lastExportedAt) next.lastBackupLogs = { at, ids: known.ids };
  return next;
}

// Like `straightBackupPair`, but a time in the future without its own list is left out. Straightened it would count as
// now with an empty list, and the reminder would stay silent while nothing is saved. Left out, too much counts as not
// saved, never too little.
function straightImportedPair(pair: BackupPair, nowMs: number): BackupPair {
  const ms = momentMs(pair.lastExportedAt);
  if (Number.isFinite(ms) && ms > nowMs) {
    const known = readLastBackupLogs(pair.lastBackupLogs);
    if (!known || known.at !== pair.lastExportedAt) return {};
  }
  return straightBackupPair(pair, nowMs);
}

/**
 * The last backup and its list belong to the device and always go as a pair. The time inside the file is that of the
 * backup before it, so that is never taken over. A pair of the device that is as new as the file or newer stays; else
 * the file itself is the last backup. A file without a usable time changes nothing, and a time in the future counts as
 * now.
 */
export function backupPairAfterRestore(
  device: BackupPair,
  fileAt: string | undefined,
  fileLogIds: readonly string[],
  nowMs: number,
): BackupPair {
  const own = straightImportedPair({ lastExportedAt: device.lastExportedAt, lastBackupLogs: device.lastBackupLogs }, nowMs);
  const readMs = momentMs(fileAt);
  if (!Number.isFinite(readMs)) return own;
  const fileMs = Math.min(readMs, nowMs);
  const deviceMs = momentMs(own.lastExportedAt);
  if (Number.isFinite(deviceMs) && deviceMs >= fileMs) return own;
  return backupMadeSettings(new Date(fileMs).toISOString(), fileLogIds);
}

/**
 * For a copy of this device that was made before an import, which carries its own pair. The newest of the two stays,
 * and the device at an equal time, so the last backup never jumps back. A copy without a readable time changes nothing.
 */
export function newestBackupPair(device: BackupPair, copy: BackupPair, nowMs: number): BackupPair {
  const own = straightImportedPair({ lastExportedAt: device.lastExportedAt, lastBackupLogs: device.lastBackupLogs }, nowMs);
  const theirs = straightImportedPair({ lastExportedAt: copy.lastExportedAt, lastBackupLogs: copy.lastBackupLogs }, nowMs);
  const copyMs = momentMs(theirs.lastExportedAt);
  if (!Number.isFinite(copyMs)) return own;
  const deviceMs = momentMs(own.lastExportedAt);
  return Number.isFinite(deviceMs) && deviceMs >= copyMs ? own : theirs;
}

/** Without any backup every log counts. */
export function logsNotInLastBackup(
  logs: readonly { id: string; completedAt: string }[],
  settings: { lastExportedAt?: string; lastBackupLogs?: unknown },
): number {
  const last = settings.lastExportedAt;
  if (!last) return logs.length;
  const known = readLastBackupLogs(settings.lastBackupLogs);
  if (!known || known.at !== last) return logs.filter((l) => l.completedAt > last).length;
  const ids = new Set(known.ids);
  return logs.filter((l) => !ids.has(l.id)).length;
}
