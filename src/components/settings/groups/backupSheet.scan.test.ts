import { expect, it } from 'vitest';
import source from './DataSheets.tsx?raw';

// The sheet stands on the bottom of the screen, so a line below the buttons lifts them: seen on a large phone,
// where a second tap on "Back-up maken" then opened the restore.
it('the outcome of a backup stands above the buttons', () => {
  const sheet = source.slice(source.indexOf('export function BackupSheet'), source.indexOf('export function FolderSheet'));
  const buttons = sheet.indexOf('Back-up terugzetten</button>');
  expect(buttons).toBeGreaterThan(sheet.lastIndexOf('role="status"'));
  expect(sheet.slice(buttons)).not.toContain('st-hint');
});
