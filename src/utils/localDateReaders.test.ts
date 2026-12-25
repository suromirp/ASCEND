// Places that read a stored moment as a day. Just after midnight in the Netherlands the UTC date is still the day
// before, and they must give the local day.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { describe, expect, it } from 'vitest';
import { formatDateNL } from './dates';
import { backupFileName } from '../storage/integrations/backupExport';
import { declinedRules, type StoredResponse } from '../engine/planning/learning';
import { shouldOfferRestore } from '../engine/planning/freshStart';
import { sourceUpdateLine } from '../engine/integrations/sourceCorrection';
import { rowSummary } from '../engine/settings/settingsSummary';
import { type SettingsFacts } from '../engine/settings/summary/summaryTypes';
import type { SessionLog } from '../models/training';

const AFTER_MIDNIGHT = '2026-10-27T23:30:00.000Z';

describe('local day of a timestamp', () => {
  it('the test environment runs in Dutch time', () => {
    expect(new Date(AFTER_MIDNIGHT).getDate()).toBe(28);
  });

  it('the file name of a backup uses the local day', () => {
    expect(backupFileName(AFTER_MIDNIGHT)).toBe('ascend-2026-10-28.ascend-backup.json');
  });

  it('an answer just after midnight counts in the review of six weeks', () => {
    // 00:30 on the next day, local time.
    const at = '2026-10-14T22:30:00.000Z';
    const r = (response: StoredResponse['response']): StoredResponse => ({ ruleId: 'REST-PULL', response, at });
    // Exactly 42 days back, which still belongs to the six weeks.
    expect([...declinedRules({ a: r('declined'), b: r('declined') }, '2026-11-26')]).toEqual(['REST-PULL']);
  });

  it('a fresh start counts from the local day of seeding', () => {
    const input = { seededAt: '2026-10-14T22:30:00.000Z', today: '2026-10-28', logCount: 0 };
    // 13 days ago, not 14.
    expect(shouldOfferRestore(input)).toBe(true);
  });

  it('"Bijgewerkt uit intervals.icu op" names the local day', () => {
    const log = { sourceSync: { seen: {}, externalId: 'x', updated: { at: AFTER_MIDNIGHT, block: 'cardioData', previous: {} } } } as unknown as SessionLog;
    expect(sourceUpdateLine(log)).toBe(`Bijgewerkt uit intervals.icu op ${formatDateNL('2026-10-28')}`);
  });

  it('the row of MacroFactor names the day of the last weight from MacroFactor, not a timestamp of the export', () => {
    const f = { today: '2026-10-28', settings: { weightEntries: [{ date: '2026-10-28', kg: 80, source: 'macrofactor' }] }, macroFactor: { readAt: AFTER_MIDNIGHT, leads: true } } as unknown as SettingsFacts;
    const row = rowSummary('macrofactor', f);
    expect(row.value).not.toMatch(/27/);
    expect(row.value).toMatch(/28/);
  });
});
