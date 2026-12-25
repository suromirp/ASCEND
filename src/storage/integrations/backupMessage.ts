/**
 * An error with a sentence written by ASCEND for the user. Other errors (from the browser or IndexedDB, often in
 * English) go to the console, and the user sees a fixed sentence.
 */
export class BackupMessageError extends Error {
  name = 'BackupMessageError';
}

export function backupErrorText(err: unknown, fallback: string): string {
  if (err instanceof BackupMessageError) return err.message;
  console.warn(fallback, err instanceof Error ? err.message : err);
  return fallback;
}
