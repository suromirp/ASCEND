// Reads the text of a backup file into the current model, in small steps.

import { isRecord } from '../../utils/guards';
import { LEAN_BACKUP_SCHEMA, openDeflatedStreams } from '../core/migrations';
import { BackupMessageError } from './backupMessage';
import { normalizeBackupToCurrentModel, parseBackupText } from './backupNormalize';
import { CURRENT_BACKUP_SCHEMA_VERSION, type NormalizedBackupData } from './backupTypes';

export async function openBackupText(text: string): Promise<NormalizedBackupData> {
  const file = parseBackupText(text);
  // The schema of a newer file is unknown here; normalizeBackupToCurrentModel refuses it with its own message.
  const lean = isRecord(file) && isRecord(file.payload) && typeof file.backupSchemaVersion === 'number'
    && file.backupSchemaVersion >= LEAN_BACKUP_SCHEMA && file.backupSchemaVersion <= CURRENT_BACKUP_SCHEMA_VERSION;
  if (!lean) return normalizeBackupToCurrentModel(file);
  let payload: Record<string, unknown>;
  try {
    payload = await openDeflatedStreams(file.payload as Record<string, unknown>);
  } catch {
    // Without this the runs would be missing from the restore, so nothing is imported at all.
    throw new BackupMessageError('De reeksen in deze back-up konden niet worden geopend. Er is niets gewijzigd. Open ASCEND opnieuw en probeer het nog eens.');
  }
  return normalizeBackupToCurrentModel({ ...file, payload });
}
