import { beforeEach, describe, expect, it } from 'vitest';
import { wipeAllData } from '../core/database';
import { ASCENT_ASK_KEY, readAscentAsks, saveAscentAsk } from './ascentAsk';
import { buildBackupEnvelope } from '../integrations/backupExport';

describe('storage/ascentAsk', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  it('keeps and reads back, and is not in the export', async () => {
    expect(await saveAscentAsk('s1', { date: '2026-12-20', lowered: { from: 300, to: 120 } }, '2026-12-13')).toBe(true);
    expect((await readAscentAsks()).s1?.lowered).toEqual({ from: 300, to: 120 });
    const text = JSON.stringify(await buildBackupEnvelope());
    expect(text).not.toContain(ASCENT_ASK_KEY);
  });
});
