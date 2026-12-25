import { describe, expect, it } from 'vitest';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { lightAccepted, lightDeclined } from '../../engine/planning/blockEnd';
import type { LevelProposal } from '../../engine/forge/program/strengthLevel';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import {
  blockEndAcceptChange, blockEndDeclineChange, forgePlanOnly, HalfWrittenError, writeBlockEndDecline, writeForgePlanChange, writeLightChange, type SettingsUpdate,
} from './blockEndWrite';
import type { StrengthBlockDraft } from '../../engine/forge/program/strengthBlockDraft';
import { DEFAULT_SETTINGS, type AppSettings } from '../core/database';
import { acceptStrengthBlock, type StrengthBlockAcceptDeps } from '../forge/strengthBlockAccept';
import { TimeoutError } from '../../utils/withTimeout';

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

// A made-up level proposal, with only what `acceptLevelProposal` and `declineLevelProposal` read.
const proposal = {
  newest: { id: 'lift:squat:2|man' },
  steps: [{ to: 'ervaren', rows: [{ id: 'lift:squat:2|man' }] }],
} as unknown as LevelProposal;

describe('writing at the end of the block', () => {
  it('only forgePlan goes back; another field that just changed stays', () => {
    expect(forgePlanOnly({ forgeMode: 'slim' }, { forgeMode: 'vast', forgePlan: { b: { lightAsked: '2026-12-07' } } })).toEqual({ forgeMode: 'slim', forgePlan: { b: { lightAsked: '2026-12-07' } } });
    const same = { forgeMode: 'slim' as const };
    expect(forgePlanOnly(same, { forgeMode: 'vast' })).toBe(same);
  });

  it('the light week is added to what is there fresh', async () => {
    const m = memory({ strengthModel: { forgeMode: 'slim', levelHistory: [{ level: 'gevorderd', from: '2026-10-01', source: 'zelf' }] } });
    const out = await writeLightChange((model) => lightAccepted(model, 'b', '2026-12-07', AT), { updateSettings: m.update });
    expect(out.strengthModel?.forgePlan?.b?.lightWeeks).toHaveLength(1);
    expect(m.get().strengthModel?.levelHistory).toHaveLength(1);
    expect(m.get().strengthModel?.forgeMode).toBe('slim');
  });

  it('a storage that hangs gives an error after the limit', async () => {
    const hang: SettingsUpdate = () => new Promise(() => undefined);
    await expect(writeLightChange((model) => lightDeclined(model, 'b', '2026-12-07'), { updateSettings: hang, timeoutMs: 10 })).rejects.toBeInstanceOf(TimeoutError);
  });

  it('writeForgePlanChange without a difference writes the same settings back', async () => {
    const m = memory({ strengthModel: { forgeMode: 'slim' } });
    const before = m.get().strengthModel;
    await writeForgePlanChange((model) => ({ ...(model ?? {}) }), m.update);
    expect(m.get().strengthModel).toBe(before);
  });
});

// "Akkoord" works on what is in storage at that moment and not on what the screen still had in memory.
describe('Akkoord at the end of the block', () => {
  it('a build-up in sets that still runs goes on with the same emphasis, and until the start with new trainings', () => {
    const ramp = { from: '2026-11-30', start: { chest: 4 }, full: { chest: 12 }, at: '2026-11-30T09:00:00.000Z', perTraining: { start: 8 } };
    const fresh: StrengthSettings = { forgePlan: { strength_old: { focus: { muscles: ['lats'], from: '2026-10-05' }, ramp } } };
    const args = { logs: [], oldId: 'strength_old', newId: 'strength_new', light: false, today: '2026-12-07', now: AT };
    expect(blockEndAcceptChange({ ...args, start: '2026-12-07' })(fresh)?.forgePlan?.strength_new.ramp).toEqual(ramp);
    const draft = { frequency: 2, minutes: 60, weeks: 8, split: 'upper_lower' } as unknown as StrengthBlockDraft;
    const mark = blockEndAcceptChange({ ...args, start: '2026-12-07', chosen: { draft, made: false } })(fresh);
    expect(mark?.forgePlan?.strength_new).toMatchObject({ ramp, acceptedAt: AT });
    const made = blockEndAcceptChange({ ...args, start: '2026-12-21', chosen: { draft, made: true } })(fresh)?.forgePlan?.strength_new;
    expect(made?.ramp).toBeUndefined();
    expect(made?.rampKept).toEqual({ until: '2026-12-21', ramp });
  });

  it('a light week and a level line that came into storage in the meantime stay', async () => {
    const otherLight = { weekStart: '2026-11-09', setsFactor: 0.5, from: 'blokeinde' as const, at: '2026-11-09T08:00:00.000Z' };
    const ownLevel = { level: 'gevorderd' as const, from: '2026-12-06', source: 'zelf' as const };
    // This was not in memory yet, but it is in storage.
    let stored: StrengthSettings | undefined = {
      forgeMode: 'slim',
      forgePlan: { strength_old: { focus: { muscles: ['lats'], from: '2026-10-05' }, lightWeeks: [otherLight] }, strength_new: { lightAsked: '2026-12-01' } },
      levelHistory: [ownLevel],
    };
    const deps: StrengthBlockAcceptDeps = {
      putTemplate: async () => undefined,
      deleteTemplate: async () => undefined,
      readStrengthModel: async () => stored,
      writeStrengthModel: async (m) => { stored = m; },
      activate: async () => true,
    };
    const change = blockEndAcceptChange({ logs: [], oldId: 'strength_old', newId: 'strength_new', light: true, start: '2026-12-07', today: '2026-12-07', now: AT, level: proposal });
    const result = await acceptStrengthBlock({ templates: [], strategy: { ...strategy, id: 'strength_new' }, change }, deps);
    expect(result.saved).toBe(true);
    expect(stored?.forgePlan?.strength_old?.lightWeeks).toEqual([otherLight]);
    expect(stored?.forgePlan?.strength_new?.lightAsked).toBe('2026-12-01');
    expect(stored?.forgePlan?.strength_new?.lightWeeks).toHaveLength(1);
    expect(stored?.forgePlan?.strength_new?.focus?.from).toBe('2026-12-07');
    // The line of your own stays first, and the new one comes after it with its time.
    expect(stored?.levelHistory?.[0]).toEqual(ownLevel);
    expect(stored?.levelHistory?.[1]).toMatchObject({ level: 'ervaren', source: 'voorstel', at: AT });
  });
});

describe('Liever niet at the end of the block', () => {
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

  it('Akkoord stores the other exercises you left on, beside those of before', () => {
    const swap = { from: 'lat-pulldown', to: 'assisted-pull-up', since: '2026-10-05' };
    const change = blockEndAcceptChange({
      logs: [],
      oldId: 'strength_old', newId: 'strength_new', light: false, start: '2026-12-07', today: '2026-12-07', now: AT,
      swaps: [{ templateId: 'ub', slot: 's2', from: 'rear-delt-fly', to: 'face-pull', since: '2026-12-07' }],
    });
    expect(change({ exerciseSwaps: { ub: { s1: [swap] } } }).exerciseSwaps).toEqual({ ub: { s1: [swap], s2: [{ from: 'rear-delt-fly', to: 'face-pull', since: '2026-12-07' }] } });
    expect(change(undefined).exerciseSwaps?.ub).toHaveProperty('s2');
  });

  it('the block read fresh, only end, length and timestamp; then the day and the level proposal rejected', async () => {
    const { m, put, deps } = setup();
    const out = await writeBlockEndDecline({ blockId: 'strength_old', today: '2026-12-01', shownEnd: '2026-11-30', change: blockEndDeclineChange({ blockId: 'strength_old', today: '2026-12-01', level: proposal }) }, deps);
    expect(put).toEqual([{ ...strategy, notes: 'intussen veranderd', plannedEndDate: '2026-12-28', plannedBlockWeeks: 12, updatedAt: AT }]);
    expect(out.strengthModel?.forgePlan?.strength_old?.lightAsked).toBe('2026-12-01');
    expect(m.get().strengthModel?.levelAsked?.['lift:squat:2|man']).toBe('2026-12-01');
    expect(m.get().strengthModel?.levelHistory).toBeUndefined();
  });

  // After "Nog niet bevestigd" the first tap may still arrive, so a second tap may not extend the block again.
  it('twice in a row: the block extends by 4 weeks once', async () => {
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

  it('if the block fails, nothing has been written', async () => {
    const { m, deps } = setup('blok');
    await expect(writeBlockEndDecline({ blockId: 'strength_old', today: '2026-12-01', shownEnd: '2026-11-30', change: blockEndDeclineChange({ blockId: 'strength_old', today: '2026-12-01' }) }, deps)).rejects.toThrow('vol');
    expect(m.get().strengthModel).toBeUndefined();
  });

  it('if the day fails after the block, the error says it is half done', async () => {
    const { put, deps } = setup('instellingen');
    await expect(writeBlockEndDecline({ blockId: 'strength_old', today: '2026-12-01', shownEnd: '2026-11-30', change: blockEndDeclineChange({ blockId: 'strength_old', today: '2026-12-01' }) }, deps)).rejects.toBeInstanceOf(HalfWrittenError);
    expect(put).toHaveLength(1);
  });
});

describe('Rustig terug at the end of the block', () => {
  const restart = { blockId: 'strength_old', lastDate: '2026-10-26', weekStart: '2026-12-07', weeks: [0.5, 0.75] };

  it('Akkoord with the switch on: the weeks from the break in the new block, on what is there fresh', () => {
    const fresh: StrengthSettings = { forgeMode: 'slim', forgePlan: { other: { lightAsked: '2026-11-01' } } };
    const after = blockEndAcceptChange({ logs: [], oldId: 'strength_old', newId: 'strength_new', light: true, start: '2026-12-07', today: '2026-12-07', now: AT, restart })(fresh);
    expect(after.forgeMode).toBe('slim');
    expect(after.forgePlan?.other).toEqual({ lightAsked: '2026-11-01' });
    expect(after.forgePlan?.strength_new?.lightWeeks?.map((r) => [r.weekStart, r.setsFactor, r.from])).toEqual([['2026-12-07', 0.5, 'pauze'], ['2026-12-14', 0.75, 'pauze']]);
  });

  it('Liever niet: the day of the block end and the break answered', () => {
    const after = blockEndDeclineChange({ blockId: 'strength_old', today: '2026-12-07', restart })(undefined);
    expect(after.forgePlan?.strength_old).toEqual({ lightAsked: '2026-12-07', restartAsked: '2026-10-26' });
  });
});
