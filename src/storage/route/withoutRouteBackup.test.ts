// "Zonder route" per kind of training is an optional field: an old backup imports without it, junk drops and is counted.
import { describe, expect, it } from 'vitest';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { migrateWithoutRoute } from '../core/migrations';

describe('Zonder route in a backup', () => {
  it('without the field: nothing skipped and nothing added', () => {
    const count = { n: 0 };
    const out = cleanSettings({ routeDriveFactor: 3 }, count);
    expect(out && 'withoutRoute' in out).toBe(false);
    expect(count.n).toBe(0);
    expect(migrateWithoutRoute(undefined)).toEqual({ value: undefined, skipped: 0 });
  });
  it('valid kinds stay, junk drops out and is counted', () => {
    const count = { n: 0 };
    expect(cleanSettings({ withoutRoute: ['tpl_a', 'tpl_b'] }, count)?.withoutRoute).toEqual(['tpl_a', 'tpl_b']);
    expect(count.n).toBe(0);
    expect(cleanSettings({ withoutRoute: ['tpl_a', 7, null] }, count)?.withoutRoute).toEqual(['tpl_a']);
    expect(count.n).toBe(2);
    const out = cleanSettings({ withoutRoute: 'tpl_a' }, count);
    expect(out && 'withoutRoute' in out).toBe(false);
    expect(count.n).toBe(3);
  });
});
