import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { lightAccepted, lightDeclined } from '../engine/blockEnd';
import type { LevelProposal } from '../engine/strengthLevel';
import type { StrengthSettings } from '../engine/strengthSettings';
import {
  blockEndAcceptChange, blockEndDeclineChange, forgePlanOnly, HalfWrittenError, writeBlockEndDecline, writeForgePlanChange, writeLightChange, type SettingsUpdate,
} from './blockEndWrite';
import { DEFAULT_SETTINGS, type AppSettings } from './database';
import { acceptKrachtblok, type KrachtblokAcceptDeps } from './krachtblokAccept';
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

const strategy = {
  id: 'strength_old', source: 'manual', startDate: '2026-10-05', plannedEndDate: '2026-11-30', plannedBlockWeeks: 8, sessionsPerWeek: 2, splitType: 'upper_lower',
  sessionTemplateIds: ['tpl_upper_a'], status: 'active', createdAt: AT, updatedAt: AT, notes: 'eigen notitie',
} as StrengthProgramStrategy;

// Een nagemaakt niveauvoorstel: alleen wat acceptLevelProposal en declineLevelProposal lezen.
const proposal = {
  newest: { id: 'lift:squat:2|man' },
  steps: [{ to: 'ervaren', rows: [{ id: 'lift:squat:2|man' }] }],
} as unknown as LevelProposal;

describe('schrijven aan het blokeinde', () => {
  it('alleen forgePlan gaat terug; een ander veld dat net veranderde blijft', () => {
    expect(forgePlanOnly({ forgeMode: 'slim' }, { forgeMode: 'vast', forgePlan: { b: { lightAsked: '2026-12-07' } } })).toEqual({ forgeMode: 'slim', forgePlan: { b: { lightAsked: '2026-12-07' } } });
    const same = { forgeMode: 'slim' as const };
    expect(forgePlanOnly(same, { forgeMode: 'vast' })).toBe(same);
  });

  it('de lichte week komt bij wat er vers staat', async () => {
    const m = memory({ strengthModel: { forgeMode: 'slim', levelHistory: [{ level: 'gevorderd', from: '2026-10-01', source: 'zelf' }] } });
    const out = await writeLightChange((model) => lightAccepted(model, 'b', '2026-12-07', AT), { updateSettings: m.update });
    expect(out.strengthModel?.forgePlan?.b?.lightWeeks).toHaveLength(1);
    expect(m.get().strengthModel?.levelHistory).toHaveLength(1);
    expect(m.get().strengthModel?.forgeMode).toBe('slim');
  });

  it('een opslag die hangt geeft na de grens een fout', async () => {
    const hang: SettingsUpdate = () => new Promise(() => undefined);
    await expect(writeLightChange((model) => lightDeclined(model, 'b', '2026-12-07'), { updateSettings: hang, timeoutMs: 10 })).rejects.toBeInstanceOf(TimeoutError);
  });

  it('writeForgePlanChange zonder verschil schrijft dezelfde instellingen terug', async () => {
    const m = memory({ strengthModel: { forgeMode: 'slim' } });
    const before = m.get().strengthModel;
    await writeForgePlanChange((model) => ({ ...(model ?? {}) }), m.update);
    expect(m.get().strengthModel).toBe(before);
  });
});

// Warden fase 5, punt 1: Akkoord draait op wat vers in de opslag staat.
describe('Akkoord aan het blokeinde', () => {
  it('een lichte week en een niveauregel die intussen in de opslag kwamen blijven staan', async () => {
    const otherLight = { weekStart: '2026-11-09', setsFactor: 0.5, from: 'blokeinde' as const, at: '2026-11-09T08:00:00.000Z' };
    const ownLevel = { level: 'gevorderd' as const, from: '2026-12-06', source: 'zelf' as const };
    // In het geheugen stond dit nog niet; in de opslag wel.
    let stored: StrengthSettings | undefined = {
      forgeMode: 'slim',
      forgePlan: { strength_old: { focus: { muscles: ['lats'], from: '2026-10-05' }, lightWeeks: [otherLight] }, strength_new: { lightAsked: '2026-12-01' } },
      levelHistory: [ownLevel],
    };
    const deps: KrachtblokAcceptDeps = {
      putTemplate: async () => undefined,
      deleteTemplate: async () => undefined,
      readStrengthModel: async () => stored,
      writeStrengthModel: async (m) => { stored = m; },
      activate: async () => true,
    };
    const change = blockEndAcceptChange({ oldId: 'strength_old', newId: 'strength_new', light: true, today: '2026-12-07', now: AT, level: proposal });
    const result = await acceptKrachtblok({ templates: [], strategy: { ...strategy, id: 'strength_new' }, change }, deps);
    expect(result.saved).toBe(true);
    expect(stored?.forgePlan?.strength_old?.lightWeeks).toEqual([otherLight]);
    expect(stored?.forgePlan?.strength_new?.lightAsked).toBe('2026-12-01');
    expect(stored?.forgePlan?.strength_new?.lightWeeks).toHaveLength(1);
    expect(stored?.forgePlan?.strength_new?.focus?.from).toBe('2026-12-07');
    // De eigen regel blijft voorop; de nieuwe regel komt erachter met het tijdstip (R31).
    expect(stored?.levelHistory?.[0]).toEqual(ownLevel);
    expect(stored?.levelHistory?.[1]).toMatchObject({ level: 'ervaren', source: 'voorstel', at: AT });
  });
});

describe('Liever niet aan het blokeinde', () => {
  const setup = (fail?: 'blok' | 'instellingen') => {
    const m = memory({});
    const put: StrengthProgramStrategy[] = [];
    const later = { ...strategy, notes: 'intussen veranderd' };
    return {
      m,
      put,
      deps: {
        updateSettings: fail === 'instellingen' ? (async () => { throw new Error('vol'); }) as SettingsUpdate : m.update,
        readStrategies: async () => [later],
        putStrategy: async (s: StrengthProgramStrategy) => { if (fail === 'blok') throw new Error('vol'); put.push(s); },
        now: () => AT,
      },
    };
  };

  it('het blok vers gelezen, alleen einde, lengte en tijdstip; daarna de dag en het niveauvoorstel afgewezen', async () => {
    const { m, put, deps } = setup();
    const out = await writeBlockEndDecline({ blockId: 'strength_old', today: '2026-12-01', shownEnd: '2026-11-30', change: blockEndDeclineChange({ blockId: 'strength_old', today: '2026-12-01', level: proposal }) }, deps);
    expect(put).toEqual([{ ...strategy, notes: 'intussen veranderd', plannedEndDate: '2026-12-28', plannedBlockWeeks: 12, updatedAt: AT }]);
    expect(out.strengthModel?.forgePlan?.strength_old?.lightAsked).toBe('2026-12-01');
    expect(m.get().strengthModel?.levelAsked?.['lift:squat:2|man']).toBe('2026-12-01');
    expect(m.get().strengthModel?.levelHistory).toBeUndefined();
  });

  // Warden fase 5 (tweede ronde): na 'Nog niet bevestigd' kwam de eerste tik toch aan; een tweede tik verlengt niet nog eens.
  it('twee keer achter elkaar: het blok loopt één keer 4 weken door', async () => {
    const m = memory({});
    let stored: StrengthProgramStrategy = { ...strategy };
    const deps = {
      updateSettings: m.update,
      readStrategies: async () => [stored],
      putStrategy: async (s: StrengthProgramStrategy) => { stored = s; },
      now: () => AT,
    };
    const tap = () => writeBlockEndDecline({ blockId: 'strength_old', today: '2026-12-01', shownEnd: '2026-11-30', change: blockEndDeclineChange({ blockId: 'strength_old', today: '2026-12-01' }) }, deps);
    await tap();
    await tap();
    expect(stored.plannedEndDate).toBe('2026-12-28');
    expect(stored.plannedBlockWeeks).toBe(12);
    expect(m.get().strengthModel?.forgePlan?.strength_old?.lightAsked).toBe('2026-12-01');
  });

  it('faalt het blok, dan is er niets geschreven', async () => {
    const { m, deps } = setup('blok');
    await expect(writeBlockEndDecline({ blockId: 'strength_old', today: '2026-12-01', shownEnd: '2026-11-30', change: blockEndDeclineChange({ blockId: 'strength_old', today: '2026-12-01' }) }, deps)).rejects.toThrow('vol');
    expect(m.get().strengthModel).toBeUndefined();
  });

  it('faalt de dag na het blok, dan zegt de fout dat het half is', async () => {
    const { put, deps } = setup('instellingen');
    await expect(writeBlockEndDecline({ blockId: 'strength_old', today: '2026-12-01', shownEnd: '2026-11-30', change: blockEndDeclineChange({ blockId: 'strength_old', today: '2026-12-01' }) }, deps)).rejects.toBeInstanceOf(HalfWrittenError);
    expect(put).toHaveLength(1);
  });
});

// Fase 6: Rustig terug in het blad aan het blokeinde (R45).
describe('Rustig terug aan het blokeinde', () => {
  const restart = { blockId: 'strength_old', lastDate: '2026-10-26', weekStart: '2026-12-07', weeks: [0.5, 0.75] };

  it('Akkoord met de schakelaar aan: de weken uit de pauze in het nieuwe blok, bij wat er vers staat', () => {
    const fresh: StrengthSettings = { forgeMode: 'slim', forgePlan: { other: { lightAsked: '2026-11-01' } } };
    const after = blockEndAcceptChange({ oldId: 'strength_old', newId: 'strength_new', light: true, today: '2026-12-07', now: AT, restart })(fresh);
    expect(after.forgeMode).toBe('slim');
    expect(after.forgePlan?.other).toEqual({ lightAsked: '2026-11-01' });
    expect(after.forgePlan?.strength_new?.lightWeeks?.map((r) => [r.weekStart, r.setsFactor, r.from])).toEqual([['2026-12-07', 0.5, 'pauze'], ['2026-12-14', 0.75, 'pauze']]);
  });

  it('Liever niet: de dag van het blokeinde en de pauze beantwoord', () => {
    const after = blockEndDeclineChange({ blockId: 'strength_old', today: '2026-12-07', restart })(undefined);
    expect(after.forgePlan?.strength_old).toEqual({ lightAsked: '2026-12-07', restartAsked: '2026-10-26' });
  });
});
