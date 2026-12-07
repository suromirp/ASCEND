import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { lightAccepted, lightDeclined } from '../engine/blockEnd';
import { forgePlanOnly, writeBlockEndDecline, writeForgePlanChange, writeLightChange, type SettingsUpdate } from './blockEndWrite';
import { DEFAULT_SETTINGS, type AppSettings } from './database';
import { TimeoutError } from '../utils/withTimeout';

const AT = '2026-12-07T09:00:00.000Z';

function memory(initial: Partial<AppSettings>): { update: SettingsUpdate; get: () => AppSettings } {
  let stored = { ...DEFAULT_SETTINGS, ...initial } as AppSettings;
  return {
    update: async (change) => {
      stored = change(stored);
      return stored;
    },
    get: () => stored,
  };
}

const strategy = { id: 'strength_old', startDate: '2026-10-05', plannedEndDate: '2026-12-28', plannedBlockWeeks: 12 } as StrengthProgramStrategy;

describe('schrijven aan het blokeinde', () => {
  it('alleen forgePlan gaat terug; een ander veld dat net veranderde blijft', () => {
    expect(forgePlanOnly({ forgeMode: 'slim' }, { forgeMode: 'vast', forgePlan: { b: { lightAsked: '2026-12-07' } } })).toEqual({ forgeMode: 'slim', forgePlan: { b: { lightAsked: '2026-12-07' } } });
    const same = { forgeMode: 'slim' as const };
    expect(forgePlanOnly(same, { forgeMode: 'vast' })).toBe(same);
  });

  it('de lichte week komt bij wat er vers staat', async () => {
    const m = memory({ strengthModel: { forgeMode: 'slim', levelHistory: [{ level: 'gevorderd', from: '2026-10-01', source: 'zelf' }] } });
    await writeLightChange((model) => lightAccepted(model, 'b', '2026-12-07', AT), { updateSettings: m.update });
    expect(m.get().strengthModel?.forgePlan?.b?.lightWeeks).toHaveLength(1);
    expect(m.get().strengthModel?.levelHistory).toHaveLength(1);
    expect(m.get().strengthModel?.forgeMode).toBe('slim');
  });

  it('Liever niet: de dag en het blok', async () => {
    const m = memory({});
    const put: StrengthProgramStrategy[] = [];
    await writeBlockEndDecline(strategy, (model) => lightDeclined(model, 'strength_old', '2026-12-07'), { updateSettings: m.update, putStrategy: async (s) => { put.push(s); } });
    expect(put).toEqual([strategy]);
    expect(m.get().strengthModel?.forgePlan?.strength_old?.lightAsked).toBe('2026-12-07');
  });

  it('een opslag die hangt geeft na de grens een fout', async () => {
    const hang: SettingsUpdate = () => new Promise(() => undefined);
    await expect(writeLightChange((model) => lightDeclined(model, 'b', '2026-12-07'), { updateSettings: hang, timeoutMs: 10 })).rejects.toBeInstanceOf(TimeoutError);
  });

  it('een fout in het blok komt door', async () => {
    const m = memory({});
    await expect(writeBlockEndDecline(strategy, (model) => lightDeclined(model, 'strength_old', '2026-12-07'), { updateSettings: m.update, putStrategy: async () => { throw new Error('vol'); } })).rejects.toThrow('vol');
  });

  it('writeForgePlanChange zonder verschil schrijft dezelfde instellingen terug', async () => {
    const m = memory({ strengthModel: { forgeMode: 'slim' } });
    const before = m.get().strengthModel;
    await writeForgePlanChange((model) => ({ ...(model ?? {}) }), m.update);
    expect(m.get().strengthModel).toBe(before);
  });
});
