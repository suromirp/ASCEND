// The wizard may not make the block twice, the first one at once 'completed'.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { draftPreview, draftStrategy, draftStrengthModel, draftTemplates, type StrengthBlockDraft } from '../../engine/forge/program/strengthBlockDraft';
import { activeStrengthStrategy, startedNow, strengthBlockWrite } from '../../engine/forge/program/strengthProgram';
import { placedNowNotice } from '../../engine/forge/program/strengthBlockUndo';
import type { PlanChangeProposal, RecentPlanChange } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import { undoPlanChangeNow } from '../history/undoPlanChange';
import { acceptStrengthBlock, deleteGeneratedTemplate } from './strengthBlockAccept';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { PlanChangeProposalsRepo, PlannedSessionsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, StrengthProgramStrategiesRepo, wipeAllData } from '../core/database';
import { ActivationReleased, ACTIVATION_QUEUE_LIMIT_MS, serialActivation, writePlacementRows, writeStrengthBlock } from './strengthBlockWrite';

const NOW = new Date('2026-12-09T18:19:00.000Z');
const LATER = new Date('2026-12-09T18:22:00.000Z');

function block(id: string, at = NOW): StrengthProgramStrategy {
  return {
    id, source: 'manual', startDate: '2026-12-09', sessionsPerWeek: 3, splitType: 'full_body', sessionTemplateIds: [`tpl_kb_${id}_a`],
    status: 'active', createdAt: at.toISOString(), updatedAt: at.toISOString(),
  };
}

describe('a second save within a short time does not make a second block', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('two simultaneous activations each with its own id give one block', async () => {
    await Promise.all([
      serialActivation(() => writeStrengthBlock(block('strength_a'), NOW)),
      serialActivation(() => writeStrengthBlock(block('strength_b', LATER), LATER)),
    ]);
    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].status).toBe('active');
    expect(all.some((s) => s.status === 'completed')).toBe(false);
  });

  it('a second save while the first block is already there updates that block', async () => {
    await writeStrengthBlock(block('strength_a'), NOW);
    await writeStrengthBlock({ ...block('strength_b', LATER), sessionsPerWeek: 4 }, LATER);
    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: 'strength_a', sessionsPerWeek: 4, status: 'active', createdAt: NOW.toISOString() });
  });

  it('the same call twice is idempotent', async () => {
    await Promise.all([serialActivation(() => writeStrengthBlock(block('strength_a'), NOW)), serialActivation(() => writeStrengthBlock(block('strength_a'), NOW))]);
    expect(await StrengthProgramStrategiesRepo.getAll()).toHaveLength(1);
  });

  it('an error of one activation does not stop the next', async () => {
    await expect(serialActivation(async () => { throw new Error('mis'); })).rejects.toThrow('mis');
    await serialActivation(() => writeStrengthBlock(block('strength_a'), NOW));
    expect(await StrengthProgramStrategiesRepo.getAll()).toHaveLength(1);
  });

  it('a really new block, well after the previous one, does close the previous one', () => {
    const old = block('strength_old', new Date('2026-10-01T09:00:00.000Z'));
    const out = strengthBlockWrite([old], block('strength_new', NOW), NOW.getTime(), NOW.toISOString());
    expect(out.retire).toMatchObject({ id: 'strength_old', status: 'completed' });
    expect(out.put.id).toBe('strength_new');
  });

  it('a successful Akkoord and at once a second as new block: one block, and the focus of the second choice applies', async () => {
    // The second Akkoord comes in as a new block with a new id, as with a state that is behind or after Nieuw blok.
    const accept = async (draft: StrengthBlockDraft, id: string, at: Date) => {
      const week = draftPreview(draft).week;
      const templates = draftTemplates({ draft, week, blockId: id, existingIds: (await SessionTemplatesRepo.getAll()).map((t) => t.id) });
      const strategy = draftStrategy({ draft, current: undefined, over: false, templateIds: templates.map((t) => t.id), today: '2026-12-09', id, now: at.toISOString() });
      const before = (await SettingsRepo.get()).strengthModel;
      return acceptStrengthBlock(
        { templates, strategy, strengthModel: draftStrengthModel(before, draft, id, '2026-12-09'), previousModel: before },
        {
          putTemplate: (t) => SessionTemplatesRepo.put(t),
          deleteTemplate: deleteGeneratedTemplate,
          readStrengthModel: async () => (await SettingsRepo.get()).strengthModel,
          writeStrengthModel: (m) => SettingsRepo.set({ strengthModel: m }),
          activate: (st) => serialActivation(async () => { await writeStrengthBlock(st, at); return true; }),
        },
      );
    };
    const base: StrengthBlockDraft = { aim: 'kracht', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: { borst: 'meer' } };
    expect((await accept(base, 'strength_a', NOW)).saved).toBe(true);
    expect((await accept({ ...base, levels: { rug: 'meer' } }, 'strength_b', LATER)).saved).toBe(true);

    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all).toHaveLength(1);
    const active = activeStrengthStrategy(all)!;
    const plan = (await SettingsRepo.get()).strengthModel?.forgePlan ?? {};
    expect(plan[active.id]?.focus?.levels).toEqual({ rug: 'meer' });
    expect(Object.keys(plan)).toEqual([active.id]);
  });

  it('a hanging activation does not stop the next one forever', async () => {
    vi.useFakeTimers();
    try {
      void serialActivation(() => new Promise<void>(() => undefined));
      let ran = false;
      const next = serialActivation(async () => { ran = true; });
      await vi.advanceTimersByTimeAsync(ACTIVATION_QUEUE_LIMIT_MS + 10);
      await next;
      expect(ran).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('an old block that was just updated does not count as new: deliberate Nieuw blok gives a new block and the old one becomes completed', async () => {
    const old = { ...block('strength_old', new Date('2026-10-01T09:00:00.000Z')), updatedAt: NOW.toISOString() };
    await StrengthProgramStrategiesRepo.put(old);
    await writeStrengthBlock(block('strength_new', LATER), LATER);
    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all.find((s) => s.id === 'strength_old')?.status).toBe('completed');
    expect(all.find((s) => s.id === 'strength_new')?.status).toBe('active');
  });

  it('a block with already a log on its trainings is not updated', async () => {
    await StrengthProgramStrategiesRepo.put(block('strength_a', NOW));
    await SessionLogsRepo.put({ id: 'log1', templateId: 'tpl_kb_strength_a_a', type: 'strength', completedDate: '2026-12-09', completedAt: '2026-12-09T18:20:00.000Z', variant: 'full', durationMinutes: 40 } as never);
    await writeStrengthBlock(block('strength_b', LATER), LATER);
    const all = await StrengthProgramStrategiesRepo.getAll();
    expect(all).toHaveLength(2);
    expect(all.find((s) => s.id === 'strength_a')?.status).toBe('completed');
  });

  it('a released activation writes nothing after the limit', async () => {
    vi.useFakeTimers();
    try {
      let proceed: () => void = () => undefined;
      const gate = new Promise<void>((r) => { proceed = r; });
      let wrote = false;
      const slow = serialActivation(async (ticket) => {
        await gate;
        ticket.check();
        wrote = true;
      });
      const caught = slow.catch((e: unknown) => e);
      let ran = false;
      const next = serialActivation(async () => { ran = true; });
      await vi.advanceTimersByTimeAsync(ACTIVATION_QUEUE_LIMIT_MS + 10);
      await next;
      expect(ran).toBe(true);
      proceed();
      expect(await caught).toBeInstanceOf(ActivationReleased);
      expect(wrote).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a released ticket writes nothing in the blocks or the settings, also not when merging', async () => {
    await StrengthProgramStrategiesRepo.put(block('strength_a', NOW));
    const model = { forgePlan: { strength_b: { focus: { muscles: [], from: '2026-12-09' } } } } as never;
    await SettingsRepo.set({ strengthModel: model });
    const before = JSON.stringify([await StrengthProgramStrategiesRepo.getAll(), (await SettingsRepo.get()).strengthModel]);
    const released = { released: () => true, check: () => { throw new ActivationReleased(); } };
    // Neither a merge within the window nor a really new block writes anything.
    await expect(writeStrengthBlock(block('strength_b', LATER), LATER, released)).rejects.toBeInstanceOf(ActivationReleased);
    await expect(writeStrengthBlock(block('strength_c', new Date('2027-01-20T09:00:00.000Z')), new Date('2027-01-20T09:00:00.000Z'), released)).rejects.toBeInstanceOf(ActivationReleased);
    expect(JSON.stringify([await StrengthProgramStrategiesRepo.getAll(), (await SettingsRepo.get()).strengthModel])).toBe(before);
  });

  it('scan: every write in the activation path is behind a ticket check', async () => {
    const src = import.meta.glob<string>('../../state/strengthAndReplan.ts', { query: '?raw', import: 'default', eager: true });
    const text = Object.values(src)[0];
    // The block is written right after a check; the rows go through one transaction that checks right before it opens.
    const lines = text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//'));
    const writes = lines.flatMap((l, i) => (/(PlannedSessionsRepo|PlanChangeProposalsRepo|StrengthProgramStrategiesRepo|SettingsRepo)\.(put|set)\(|await writeStrengthBlock\(/.test(l) ? [[l, lines[i - 1]]] : []));
    expect(writes).toHaveLength(1);
    expect(writes.filter(([, before]) => before !== 'ticket.check();')).toEqual([]);
    expect(text.match(/await writePlacement\([^)]*ticket(, now, move, \{[^)]*\})?\)/g)).toHaveLength(2);
    expect(text.match(/await writePlacement\([^)]*ticket, now, move, \{[^)]*\}\)/g)).toHaveLength(1);
    const own = import.meta.glob<string>('./strengthBlockWrite.ts', { query: '?raw', import: 'default', eager: true });
    expect(Object.values(own)[0].match(/ticket\?\.check\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(Object.values(own)[0]).toMatch(/ticket\.check\(\);\n {2}const tx = db\.transaction\(/);
  });
});

describe('Nu al laten ingaan writes the trainings and the start of the block together', () => {
  const ticket = { released: () => false, check: () => undefined };
  const waiting: StrengthProgramStrategy = { ...block('strength_a'), startDate: '2026-12-21', plannedBlockWeeks: 4, plannedEndDate: '2027-01-18' };
  const now = startedNow(waiting, '2026-12-09', LATER.toISOString())!;
  const row = (id: string): PlannedSession => ({ id, templateId: 'tpl_kb_strength_a_a', scheduledDate: '2026-12-10', weekStartDate: '2026-12-07', status: 'planned', order: 0 });
  const proposal: PlanChangeProposal = { id: 'planchange_now', trigger: 'strength_program_changed', issue: '', changes: [], alternatives: [], consequences: '', explanation: '', createdAt: LATER.toISOString() };
  const stored = async () => ({ rows: await PlannedSessionsRepo.getAll(), blocks: await StrengthProgramStrategiesRepo.getAll(), proposals: await PlanChangeProposalsRepo.getAll() });

  beforeEach(async () => {
    await wipeAllData();
    await StrengthProgramStrategiesRepo.put(waiting);
  });

  it('a write that fails halfway leaves nothing, and trying again does both', async () => {
    const before = await stored();
    // A function cannot be stored, so the second row fails after the first was written.
    const broken = { ...row('p2'), note: () => undefined } as unknown as PlannedSession;
    await expect(writePlacementRows({ rows: [row('p1'), broken], block: now, proposal, ticket })).rejects.toThrow();
    await expect(writePlacementRows({ rows: [row('p1')], block: now, proposal: { ...proposal, x: () => undefined } as never, ticket })).rejects.toThrow();
    expect(await stored()).toEqual(before);
    await writePlacementRows({ rows: [row('p1')], block: now, proposal, ticket });
    expect(await stored()).toMatchObject({ rows: [{ id: 'p1' }], blocks: [{ startDate: '2026-12-09', plannedEndDate: '2027-01-06' }], proposals: [{ id: 'planchange_now' }] });
  });

  it('a released ticket writes nothing', async () => {
    const before = await stored();
    await expect(writePlacementRows({ rows: [row('p1')], block: now, proposal, ticket: { released: () => true, check: () => { throw new ActivationReleased(); } } })).rejects.toBeInstanceOf(ActivationReleased);
    expect(await stored()).toEqual(before);
  });

  it('undo puts the block and the planning back', async () => {
    await writePlacementRows({ rows: [row('p1')], block: now, proposal, ticket });
    const written = await PlannedSessionsRepo.getAll();
    const notice = placedNowNotice(null, { strategyId: waiting.id, proposal, lines: ['x'], before: [], addedIds: ['p1'], touched: new Map([['p1', { before: null, after: written[0] }]]), now: LATER.toISOString(), moved: { before: waiting, after: now } });
    await undoPlanChangeNow(notice);
    expect(await PlannedSessionsRepo.getAll()).toEqual([]);
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([waiting]);
  });

  describe('the exercises that wait for the start of the block', () => {
    const swap = (since: string, to = 'assisted-pull-up') => ({ from: 'lat-pulldown', to, since });
    const id = waiting.sessionTemplateIds[0];
    const swaps = async () => (await SettingsRepo.get()).strengthModel?.exerciseSwaps;
    const touched = async () => new Map([['p1', { before: null, after: (await PlannedSessionsRepo.getAll())[0] }]]);
    const move = { templateIds: waiting.sessionTemplateIds, from: waiting.startDate, to: now.startDate, doneIds: [] };
    const place = async (args: { doneIds?: string[] } = {}) => writePlacementRows({ rows: [row('p1')], block: now, proposal, move: { ...move, ...args }, ticket });
    const before = { [id]: { s1: [swap(waiting.startDate)] }, other: { s1: [swap(waiting.startDate)] } };

    it('start with the block, and those of another training stay', async () => {
      await SettingsRepo.set({ strengthModel: { showPlates: true, exerciseSwaps: before } });
      await place();
      expect((await SettingsRepo.get()).strengthModel).toEqual({ showPlates: true, exerciseSwaps: { ...before, [id]: { s1: [swap('2026-12-09')] } } });
    });

    it('a training you did today changes a day later', async () => {
      await SettingsRepo.set({ strengthModel: { exerciseSwaps: before } });
      await place({ doneIds: [id] });
      expect((await swaps())?.[id]).toEqual({ s1: [swap('2026-12-10')] });
    });

    it('nothing moves when the trainings cannot be stored', async () => {
      await SettingsRepo.set({ strengthModel: { exerciseSwaps: before } });
      await expect(writePlacementRows({ rows: [row('p1')], block: now, proposal: { ...proposal, id: undefined } as never, move, ticket })).rejects.toBeDefined();
      expect(await swaps()).toEqual(before);
    });

    it('undo of only this step puts them back on the start of the block', async () => {
      await SettingsRepo.set({ strengthModel: { exerciseSwaps: before } });
      const moved = await place();
      await undoPlanChangeNow(placedNowNotice(null, { strategyId: waiting.id, proposal, lines: ['x'], before: [], addedIds: ['p1'], touched: await touched(), now: LATER.toISOString(), moved: { before: waiting, after: now, ...moved } }));
      expect(await swaps()).toEqual(before);
    });

    it('undo right after the Akkoord takes back the block and its exercises', async () => {
      await SettingsRepo.set({ strengthModel: { exerciseSwaps: before } });
      const akkoord: RecentPlanChange = {
        id: 'planchange_block', trigger: proposal.trigger, title: 't', lines: [], why: 'w', before: [], addedIds: [], written: [], createdAt: NOW.toISOString(),
        blockUndo: { strategiesBefore: [], strategiesAfter: [waiting], modelBefore: { exerciseSwaps: { other: before.other } }, modelAfter: { exerciseSwaps: before } },
      };
      const moved = await place();
      await undoPlanChangeNow(placedNowNotice(akkoord, { strategyId: waiting.id, proposal, lines: ['x'], before: [], addedIds: ['p1'], touched: await touched(), now: LATER.toISOString(), moved: { before: waiting, after: now, ...moved } }));
      expect(await swaps()).toEqual({ other: before.other });
      expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([]);
    });

    const ramp = { from: '2026-12-21', start: { chest: 4 }, full: { chest: 10 }, at: NOW.toISOString() };
    const light = (weekStart: string) => [{ weekStart, setsFactor: 0.5, from: 'blokeinde' as const, at: NOW.toISOString() }];
    const plan = (from = ramp.from) => ({ [waiting.id]: { ramp: { ...ramp, from }, lightWeeks: light(from) }, strength_other: { ramp, lightWeeks: light(ramp.from) } });
    const stored = async () => (await SettingsRepo.get()).strengthModel?.forgePlan;

    it('the build-up begins with the trainings, only that of this block, and undo puts it back', async () => {
      await SettingsRepo.set({ strengthModel: { forgePlan: plan() } });
      const { plan: moved } = await writePlacementRows({ rows: [row('p1')], block: now, proposal, plan: { blockId: waiting.id, from: waiting.startDate, today: '2026-12-09' }, ticket });
      expect(await stored()).toEqual(plan('2026-12-07'));
      await undoPlanChangeNow(placedNowNotice(null, { strategyId: waiting.id, proposal, lines: ['x'], before: [], addedIds: ['p1'], touched: await touched(), now: LATER.toISOString(), moved: { before: waiting, after: now }, ...(moved ? { plan: moved } : {}) }));
      expect(await stored()).toEqual(plan());
    });

    it('undo right after the Akkoord of an adjusted block puts back the build-up it had', async () => {
      const old = { ramp: { ...ramp, from: '2026-11-30' } };
      await SettingsRepo.set({ strengthModel: { forgePlan: plan() } });
      const { plan: moved } = await writePlacementRows({ rows: [row('p1')], proposal, plan: { blockId: waiting.id, today: '2026-12-09' }, ticket });
      const akkoord: RecentPlanChange = {
        id: 'planchange_block', trigger: proposal.trigger, title: 't', lines: [], why: 'w', before: [], addedIds: [], written: [], createdAt: NOW.toISOString(),
        blockUndo: { strategiesBefore: [waiting], strategiesAfter: [waiting], modelBefore: { forgePlan: { [waiting.id]: old } }, modelAfter: { forgePlan: { [waiting.id]: plan()[waiting.id] } } },
      };
      await undoPlanChangeNow(placedNowNotice(akkoord, { strategyId: waiting.id, proposal, lines: ['x'], before: [], addedIds: ['p1'], touched: await touched(), now: LATER.toISOString(), ...(moved ? { plan: moved } : {}) }));
      expect((await stored())?.[waiting.id]).toEqual(old);
    });

    it('a build-up that already runs stays as it is', async () => {
      await SettingsRepo.set({ strengthModel: { forgePlan: plan('2026-11-30') } });
      expect(await writePlacementRows({ rows: [row('p1')], proposal, plan: { blockId: waiting.id, from: waiting.startDate, today: '2026-12-09' }, ticket })).toEqual({});
      expect(await stored()).toEqual(plan('2026-11-30'));
    });

    it('undo keeps the way back you chose after it', async () => {
      await SettingsRepo.set({ strengthModel: { exerciseSwaps: before } });
      const moved = await place();
      const back = swap('2026-12-10', 'lat-pulldown');
      await SettingsRepo.set({ strengthModel: { exerciseSwaps: { ...before, [id]: { s1: [swap('2026-12-09'), back] } } } });
      await undoPlanChangeNow(placedNowNotice(null, { strategyId: waiting.id, proposal, lines: ['x'], before: [], addedIds: ['p1'], touched: await touched(), now: LATER.toISOString(), moved: { before: waiting, after: now, ...moved } }));
      expect((await swaps())?.[id]).toEqual({ s1: [back] });
    });
  });
});
