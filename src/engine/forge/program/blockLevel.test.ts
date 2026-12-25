// Adjusting a running block never brings other trainings because of what was logged since.
import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../../models/training';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { blockLevelFor } from './blockLevel';
import { chooseLevel } from './strengthLevel';
import { lightDefaultOn, lightLevels } from './lightWeek';
import { draftPreview, draftStrengthModel, draftTemplates, presentBlock, resolveLayout, type DraftContext, type StrengthBlockDraft } from './strengthBlockDraft';
import { strengthStartNow } from './strengthStartNow';
import { buildTemplates } from '../../../data/defaultProgram';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

const TODAY = '2026-12-21';
const DRAFT: StrengthBlockDraft = { aim: 'kracht', days: 3, minutes: 60, layout: 'auto', weeks: 8, levels: {} };
const logs = (n: number) => Array.from({ length: n }, (_, i): SessionLog => ({
  id: `l${i}`, templateId: 'tpl_upper_a', type: 'strength', completedDate: `2026-12-${String(i + 1).padStart(2, '0')}`, completedAt: `2026-12-${String(i + 1).padStart(2, '0')}T09:00:00`, variant: 'full', durationMinutes: 60, rpe: 7, source: 'manual',
  strengthData: [{ exerciseName: 'Leg Press', sets: [{ reps: 10, weightKg: 50 }] }],
} as SessionLog));

function made(start: Pick<DraftContext, 'blockLevel' | 'starter'>, storesLevel = true) {
  const { week } = draftPreview(DRAFT, start);
  const templates = draftTemplates({ draft: DRAFT, week, blockId: 'b', existingIds: [] });
  const strategy = {
    id: 'b', source: 'manual', generated: true, startDate: '2026-12-01', plannedBlockWeeks: 8, sessionsPerWeek: 3, minutesPerSession: 60, splitType: resolveLayout(DRAFT, start), sessionTemplateIds: templates.map((t) => t.id),
    status: 'active', createdAt: `${TODAY}T08:00:00Z`, updatedAt: `${TODAY}T08:00:00Z`,
  } as unknown as StrengthProgramStrategy;
  return { templates, strategy, model: draftStrengthModel(undefined, DRAFT, 'b', TODAY, null, storesLevel ? start.blockLevel : undefined) };
}
const names = (list: readonly { exercises?: readonly { exerciseName: string; sets: number; reps: string }[] }[]) => list.map((t) => (t.exercises ?? []).map((e) => `${e.exerciseName} ${e.sets}x${e.reps}`));
const longer = (b: ReturnType<typeof made>, count: number, model: StrengthSettings = b.model) => {
  const ctx = { ...blockLevelFor({ model, logs: logs(count), today: TODAY, adjusts: b.strategy, templates: b.templates }), ...presentBlock({ strategy: b.strategy, over: false, templates: b.templates, model }) };
  const draft = { ...DRAFT, weeks: 6 };
  return names(draftTemplates({ draft, week: draftPreview(draft, ctx).week, blockId: 'b', existingIds: [] }));
};

describe('another length of a running block', () => {
  const heavy = made({ blockLevel: { boven: 'gevorderd', benen: 'gevorderd' } });
  const careful = made(blockLevelFor({ model: undefined, logs: [], today: TODAY, templates: [] }));

  it('keeps the trainings of a block made with Gevorderd, with few trainings logged', () => {
    for (const n of [0, 5, 20]) expect(longer(heavy, n), `${n}`).toEqual(names(heavy.templates));
  });

  it('keeps those of a block from before the level was stored', () => {
    const old = made({ blockLevel: { boven: 'gevorderd', benen: 'gevorderd' } }, false);
    expect(longer(old, 3)).toEqual(names(old.templates));
  });

  it('keeps a careful block careful after the eighth training', () => {
    for (const n of [0, 7, 8, 20]) expect(longer(careful, n), `${n}`).toEqual(names(careful.templates));
  });

  it('leaves a level from a milestone for the next block, as the proposal says', () => {
    const model = { ...careful.model, levelHistory: [{ level: 'gevorderd' as const, from: TODAY, source: 'voorstel' as const }] };
    expect(longer(careful, 20, model)).toEqual(names(careful.templates));
    expect(blockLevelFor({ model, logs: [], today: TODAY, templates: [] }).blockLevel?.benen).toBe('gevorderd');
  });

  it('keeps your own answer when a milestone comes after it, and takes the milestone level once you confirm it', () => {
    const at = (d: string) => `${d}T10:00:00.000Z`;
    const entry = (level: 'beginner' | 'gevorderd' | 'ervaren', source: 'zelf' | 'voorstel', day: string, part?: 'benen') => ({ level, source, from: day, at: at(day), ...(part ? { part } : {}) });
    const plan = { b: { ...careful.model.forgePlan!.b, acceptedAt: at('2026-12-05') } };
    const levelOf = (levelHistory: StrengthSettings['levelHistory'], levelMode?: 'onderdeel') =>
      blockLevelFor({ model: { ...careful.model, forgePlan: plan, levelHistory, ...(levelMode ? { levelMode } : {}) }, logs: [], today: TODAY, adjusts: careful.strategy, templates: careful.templates }).blockLevel;
    const own = entry('gevorderd', 'zelf', '2026-12-10');
    expect(levelOf([own, entry('ervaren', 'voorstel', '2026-12-15')])).toEqual({ boven: 'gevorderd', benen: 'gevorderd' });
    expect(levelOf([own, entry('ervaren', 'voorstel', '2026-12-15', 'benen')], 'onderdeel')).toEqual({ boven: 'gevorderd', benen: 'gevorderd' });
    // Without a known moment of the Akkoord the block keeps its level.
    expect(blockLevelFor({ model: { ...careful.model, levelHistory: [own, entry('ervaren', 'voorstel', '2026-12-15')] }, logs: [], today: TODAY, adjusts: careful.strategy, templates: careful.templates }).blockLevel?.benen).toBe('beginner');
    // An answer from before the Akkoord is already in the level of the block.
    const before = [entry('gevorderd', 'zelf', '2026-12-01'), entry('ervaren', 'voorstel', '2026-12-15')];
    expect(levelOf(before)).toEqual({ boven: 'beginner', benen: 'beginner' });
    const confirmed = chooseLevel({ levelHistory: before }, 'ervaren', TODAY, 'zelf').levelHistory;
    expect(confirmed).toHaveLength(3);
    expect(levelOf(confirmed)).toEqual({ boven: 'ervaren', benen: 'ervaren' });
  });

  it('follows your own answer', () => {
    const model = { ...careful.model, levelHistory: [{ level: 'gevorderd' as const, from: TODAY, source: 'zelf' as const }] };
    expect(blockLevelFor({ model, logs: [], today: TODAY, adjusts: careful.strategy, templates: careful.templates })).toEqual({ blockLevel: { boven: 'gevorderd', benen: 'gevorderd' }, starter: false });
  });
});

describe('an unknown level elsewhere', () => {
  it('leaves the light week on; only your own Beginner turns it off', () => {
    expect(lightDefaultOn(lightLevels(undefined, logs(20), TODAY))).toBe(true);
    expect(lightDefaultOn(lightLevels({ levelHistory: [{ level: 'beginner', from: TODAY, source: 'zelf' }] }, logs(20), TODAY))).toBe(false);
  });

  it('offers the light start, but not to somebody who answered per part', () => {
    const plannedSessions = [{ id: 'p', templateId: 'tpl_lower_a', scheduledDate: '2026-12-22', weekStartDate: TODAY, status: 'planned' as const, order: 0 }];
    const offer = (strengthModel: StrengthSettings) => strengthStartNow({ settings: { strengthModel }, templates: buildTemplates(), plannedSessions, logs: [], today: TODAY });
    expect(offer({})?.lines[0]).toContain('nog weinig krachttrainingen');
    expect(offer({ levelHistory: [{ level: 'beginner', from: TODAY, source: 'zelf' }] })?.lines[0]).toContain('weinig ervaring');
    const per = (['boven', 'benen'] as const).map((part) => ({ level: 'ervaren' as const, from: TODAY, source: 'zelf' as const, part }));
    expect(offer({ levelMode: 'onderdeel', levelHistory: per })).toBeUndefined();
  });
});
