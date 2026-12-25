import { beforeEach, describe, expect, it } from 'vitest';
import { wipeAllData, seedIfEmpty, PlannedSessionsRepo } from '../core/database';
import type { PlannedSession } from '../../models/training';
import { writeRows } from './planRows';

const row: PlannedSession = { id: 'een', templateId: 'tpl_upper_a', scheduledDate: '2026-09-23', weekStartDate: '2026-09-21', status: 'planned', order: 1 };
const day = async (id: string) => (await PlannedSessionsRepo.getAll()).find((s) => s.id === id)?.scheduledDate;

describe('the rows of one change of the plan', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
    await PlannedSessionsRepo.put(row);
  });

  it('writes them with the week of their day', async () => {
    await writeRows([{ ...row, scheduledDate: '2026-10-01' }]);
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === 'een')?.weekStartDate).toBe('2026-09-28');
  });

  it('writes none when one of them fails', async () => {
    const broken = { ...row, id: 'twee', notStorable: () => undefined } as unknown as PlannedSession;
    await expect(writeRows([{ ...row, scheduledDate: '2026-10-01' }, broken])).rejects.toThrow();
    expect(await day('een')).toBe('2026-09-23');
    expect(await day('twee')).toBeUndefined();
  });
});
