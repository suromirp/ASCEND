import { expect, it } from 'vitest';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';

it('comes back from a back-up, without what is unknown', () => {
  const cleaned = cleanSettings({ routeCues: { kind: 'word', tone: 'toeter', vibrate: false, moment: 'early' } }, { n: 0 }) as Record<string, unknown>;
  expect(cleaned.routeCues).toEqual({ kind: 'word', vibrate: false, moment: 'early' });
});
