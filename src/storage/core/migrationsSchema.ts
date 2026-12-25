// The version chain of the old flat export file. The envelope that backups use now has a version of its own,
// `CURRENT_BACKUP_SCHEMA_VERSION`.

import { BackupMessageError } from '../integrations/backupMessage';

// Version 2 added the optional `SessionLog.externalId`, the id of an imported watch activity.
export const CURRENT_SCHEMA_VERSION = 2;

export interface AscendExport {
  schemaVersion: number;
  exportDate: string;
  program: unknown;
  templates: unknown;
  plannedSessions: unknown;
  sessionLogs: unknown;
  objectives: unknown;
  milestoneProgress: unknown;
  // Absent on an export from before the field. A missing value is never "no injuries": the backup said nothing about
  // them.
  injuryNotes?: unknown;
  settings: unknown;
  // Absent on an export from before the fields. A missing value is never "no places".
  places?: unknown;
  savedRoutes?: unknown;
}

// Reads version 1 and writes version 2. `externalId` is optional, so only the number moves; the step exists to keep
// the chain complete.
export function migrateV1toV2(data: AscendExport): AscendExport {
  return { ...data, schemaVersion: 2 };
}

export function migrateExport(data: AscendExport): AscendExport {
  if (data.schemaVersion > CURRENT_SCHEMA_VERSION) {
    throw new BackupMessageError(
      `Dit bestand komt van een nieuwere versie van ASCEND (schema v${data.schemaVersion}). Werk de app bij voor je het importeert.`,
    );
  }
  let migrated = data;
  if (migrated.schemaVersion === 1) migrated = migrateV1toV2(migrated);
  // A next version adds its step here, so that every older file passes all of them.
  if (migrated.schemaVersion === CURRENT_SCHEMA_VERSION) return migrated;
  throw new Error(`Onbekende schemaversie: ${data.schemaVersion}`);
}
