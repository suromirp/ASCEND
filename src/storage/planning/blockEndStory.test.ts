import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { SessionTemplate } from '../../models/training';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { nextBlock, nextDraft, type NextBlock } from '../../engine/planning/blockNext';
import { strengthModelUndone } from '../../engine/forge/program/strengthBlockUndo';
import type { RampEntry } from '../../engine/forge/program/strengthSettings/forgePlan';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { ACCEPT_FAILED_PENDING, acceptStrengthBlock, type StrengthBlockAcceptDeps } from '../forge/strengthBlockAccept';
import { blockEndAcceptChange } from './blockEndWrite';

const TODAY = '2026-12-07';
const AT = `${TODAY}T09:00:00.000Z`;
const ctx = { blockLevel: { boven: 'gevorderd' as const, benen: 'gevorderd' as const } };
const { templates: own } = buildDefaultProgramData();
const old: StrengthProgramStrategy = {
  id: 'oud', source: 'manual', startDate: '2026-10-05', plannedBlockWeeks: 8, plannedEndDate: '2026-11-30', sessionsPerWeek: 3, splitType: 'full_body',
  sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'], minutesPerSession: 60, generated: true, status: 'active', createdAt: AT, updatedAt: AT,
};
const before: StrengthSettings = {
  strengthAim: 'hypertrofie', levelHistory: [{ level: 'beginner', from: '2026-10-01', source: 'zelf' }],
  forgePlan: { oud: { focus: { muscles: ['lats', 'upper_back', 'rear_delts'], from: '2026-10-05', levels: { rug: 'meer' } }, level: { boven: 'beginner', benen: 'beginner' } } },
};
const ramp = { from: TODAY, start: { lats: 4 }, full: { lats: 8 }, at: AT } as unknown as RampEntry;
const block = (id: string): NextBlock => nextBlock({ choice: 'none', now: 'rug', old, draft: nextDraft({ old, templates: own, model: before, ctx }), ctx, templates: own, id, today: TODAY, at: AT, planned: [] });
const input = (b: NextBlock) => ({
  templates: b.templates, strategy: b.strategy,
  change: blockEndAcceptChange({
    oldId: 'oud', newId: b.strategy.id, light: true, start: TODAY, today: TODAY, now: AT, logs: [], chosen: { draft: b.draft, made: true, ramp },
    swaps: [{ templateId: b.templates[1].id, slot: b.templates[1].exercises?.[0].id ?? '', from: 'lat-pulldown', to: 'assisted-pull-up', since: TODAY }],
  }),
});

function storage() {
  const templates = new Map<string, SessionTemplate>();
  const state = { model: before as StrengthSettings | undefined, strategies: [old] };
  const deps: StrengthBlockAcceptDeps = {
    putTemplate: async (t) => { templates.set(t.id, t); },
    deleteTemplate: async (id) => { templates.delete(id); },
    readStrengthModel: async () => state.model,
    writeStrengthModel: async (m) => { state.model = m; },
    activate: async (s) => { state.strategies.push(s); return true; },
  };
  return { templates, state, deps };
}

describe('Akkoord on another emphasis', () => {
  it('writes the trainings, the block and its settings together, and undo gives the settings back as they were', async () => {
    const s = storage();
    const b = block('nieuw');
    expect(b.kind).toBe('made');
    expect(await acceptStrengthBlock(input(b), s.deps)).toEqual({ saved: true });
    expect([...s.templates.keys()]).toEqual(b.strategy.sessionTemplateIds);
    const entry = s.state.model?.forgePlan?.nieuw;
    expect(entry).toMatchObject({ level: { boven: 'beginner', benen: 'beginner' }, ramp: { from: TODAY } });
    expect(entry?.lightWeeks).toHaveLength(1);
    expect(entry?.focus).toBeUndefined();
    expect(Object.keys(s.state.model?.exerciseSwaps ?? {})).toEqual([b.templates[1].id]);
    expect(s.state.model?.forgePlan?.oud.focus).toEqual(before.forgePlan?.oud.focus);
    expect(strengthModelUndone(s.state.model, { modelBefore: before, modelAfter: s.state.model }, ['nieuw'])).toEqual(before);
  });

  it('a training that is stored too late is cleaned up without touching the next attempt', async () => {
    const s = storage();
    let release = () => undefined as void;
    let slow = true;
    const put = s.deps.putTemplate;
    s.deps.putTemplate = async (t) => {
      if (slow) { slow = false; await new Promise<void>((go) => { release = go; }); }
      return put(t);
    };
    expect(await acceptStrengthBlock(input(block('eerst')), s.deps, { timeoutMs: 20 })).toMatchObject({ saved: false, note: ACCEPT_FAILED_PENDING });
    const again = block('daarna');
    expect(await acceptStrengthBlock(input(again), s.deps)).toEqual({ saved: true });
    release();
    await new Promise((go) => setTimeout(go, 10));
    expect([...s.templates.keys()]).toEqual(again.strategy.sessionTemplateIds);
  });
});
