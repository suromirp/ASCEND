// I-350: de Krachtblok-wizard maakte het blok twee keer, het eerste meteen 'completed'. Nagemaakte gegevens.
import { beforeEach, describe, expect, it } from 'vitest';
import { strengthBlockWrite } from '../engine/strengthProgram';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { StrengthProgramStrategiesRepo, wipeAllData } from './database';
import { serialActivation, writeStrengthBlock } from './strengthBlockWrite';

const NOW = new Date('2026-12-09T18:19:00.000Z');
const LATER = new Date('2026-12-09T18:22:00.000Z');

function block(id: string, at = NOW): StrengthProgramStrategy {
  return {
    id, source: 'manual', startDate: '2026-12-09', sessionsPerWeek: 3, splitType: 'full_body', sessionTemplateIds: [`tpl_kb_${id}_a`],
    status: 'active', createdAt: at.toISOString(), updatedAt: at.toISOString(),
  };
}

describe('I-350: een tweede opslag binnen korte tijd maakt geen tweede blok', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('twee gelijktijdige activaties met elk een eigen id geven een blok', async () => {
    await Promise.all([
      serialActivation(() => writeStrengthBlock(block('strength_a'), NOW)),
      serialActivation(() => writeStrengthBlock(block('strength_b', LATER), LATER)),
    ]);
    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].status).toBe('active');
    expect(all.some((s) => s.status === 'completed')).toBe(false);
  });

  it('een tweede opslag terwijl het eerste blok al staat werkt dat blok bij', async () => {
    await writeStrengthBlock(block('strength_a'), NOW);
    await writeStrengthBlock({ ...block('strength_b', LATER), sessionsPerWeek: 4 }, LATER);
    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: 'strength_a', sessionsPerWeek: 4, status: 'active', createdAt: NOW.toISOString() });
  });

  it('dezelfde aanroep twee keer is idempotent', async () => {
    await Promise.all([serialActivation(() => writeStrengthBlock(block('strength_a'), NOW)), serialActivation(() => writeStrengthBlock(block('strength_a'), NOW))]);
    expect(await StrengthProgramStrategiesRepo.getAll()).toHaveLength(1);
  });

  it('een fout van de ene activatie houdt de volgende niet tegen', async () => {
    await expect(serialActivation(async () => { throw new Error('mis'); })).rejects.toThrow('mis');
    await serialActivation(() => writeStrengthBlock(block('strength_a'), NOW));
    expect(await StrengthProgramStrategiesRepo.getAll()).toHaveLength(1);
  });

  it('een echt nieuw blok, ruim na het vorige, sluit het vorige wel af', () => {
    const old = block('strength_old', new Date('2026-10-01T09:00:00.000Z'));
    const out = strengthBlockWrite([old], block('strength_new', NOW), NOW.getTime(), NOW.toISOString());
    expect(out.retire).toMatchObject({ id: 'strength_old', status: 'completed' });
    expect(out.put.id).toBe('strength_new');
  });
});
