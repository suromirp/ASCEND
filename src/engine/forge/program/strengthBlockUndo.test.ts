import { describe, expect, it } from 'vitest';
import type { RecentPlanChange } from '../../../models/planChange';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { PlannedSession } from '../../../models/training';
import type { SyncTouch } from '../../history/undoGuard';
import { blockNoticeText, blocksGone, placedNowNotice, strengthModelUndone, touchedBlocks } from './strengthBlockUndo';
import type { StrengthSettings } from './strengthSettings/strengthSettingsShape';

const block = (id: string, over: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy => ({
  id, source: 'manual', startDate: '2026-11-02', sessionsPerWeek: 3, splitType: 'full_body', sessionTemplateIds: ['a', 'b', 'c'], status: 'active', createdAt: '2026-11-02T08:00:00.000Z', updatedAt: '2026-11-02T08:00:00.000Z', ...over,
});
const row = (id: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId: 'a', scheduledDate: '2026-12-07', weekStartDate: '2026-12-07', status: 'planned', order: 0, ...over });

const BEFORE: StrengthSettings = { strengthAim: 'hypertrofie', forgePlan: { oud: { focus: { muscles: ['lats'], from: '2026-11-02' } } } };
const AFTER: StrengthSettings = { strengthAim: 'kracht', forgePlan: { ...BEFORE.forgePlan, nieuw: { focus: { muscles: ['chest'], from: '2026-12-05' } } } };
const undo = { modelBefore: BEFORE, modelAfter: AFTER };

describe('the settings after undoing a block', () => {
  it('untouched since: exactly as before Akkoord', () => {
    expect(strengthModelUndone(AFTER, undo, ['nieuw'])).toEqual(BEFORE);
  });

  it('a choice made since then stays, and only that one', () => {
    const now: StrengthSettings = { ...AFTER, strengthAim: 'fitheid', forgeMode: 'vast' };
    expect(strengthModelUndone(now, undo, ['nieuw'])).toEqual({ ...BEFORE, strengthAim: 'fitheid', forgeMode: 'vast' });
  });

  it('inside a block that stays, only the field of Akkoord goes back; a light week written since stays', () => {
    const light = { weekStart: '2026-12-07', setsFactor: 0.5, from: 'blokeinde' as const, at: '2026-12-05T09:00:00.000Z' };
    const after: StrengthSettings = { ...BEFORE, forgePlan: { oud: { focus: { muscles: ['chest'], from: '2026-12-05' } } } };
    const now: StrengthSettings = { ...after, forgePlan: { oud: { ...after.forgePlan!.oud, lightWeeks: [light] } } };
    expect(strengthModelUndone(now, { modelBefore: BEFORE, modelAfter: after }, [])).toEqual({ ...BEFORE, forgePlan: { oud: { ...BEFORE.forgePlan!.oud, lightWeeks: [light] } } });
  });

  it('your level is a history and stays', () => {
    const grown = { ...AFTER, levelHistory: [{ level: 'gevorderd', from: '2026-12-05' }] } as unknown as StrengthSettings;
    expect(strengthModelUndone(grown, { modelBefore: BEFORE, modelAfter: grown }, ['nieuw'])?.levelHistory).toEqual(grown.levelHistory);
  });

  it('without settings before, nothing is left over', () => {
    const after: StrengthSettings = { strengthAim: 'kracht', forgePlan: { nieuw: { focus: { muscles: ['chest'], from: '2026-12-05' } } } };
    expect(strengthModelUndone(after, { modelAfter: after }, ['nieuw'])).toBeUndefined();
  });
});

describe('which blocks an undo touches', () => {
  it('a new block: the old one comes back and the new one goes; a third is left alone', () => {
    const old = block('oud');
    const third = block('derde', { status: 'completed' });
    const touched = touchedBlocks([third, old], [third, { ...old, status: 'completed' }, block('nieuw')]);
    expect(touched.strategiesBefore).toEqual([old]);
    expect(touched.strategiesAfter.map((s) => s.id)).toEqual(['oud', 'nieuw']);
    expect(blocksGone(touched)).toEqual(['nieuw']);
  });

  it('the notice says what undo does, and that your level stays when it went along', () => {
    const changed = { strategiesBefore: [block('oud')], strategiesAfter: [block('oud', { sessionsPerWeek: 4 })] };
    expect(blockNoticeText({ ...changed, ...undo }).title).toBe('Krachtblok aangepast');
    expect(blockNoticeText({ strategiesBefore: [], strategiesAfter: [block('nieuw')] })).toEqual({ title: 'Nieuw krachtblok', why: 'Ongedaan maken haalt dit blok weg en zet je planning terug.' });
    const level = { ...AFTER, levelHistory: [{ level: 'gevorderd', from: '2026-12-05' }] } as unknown as StrengthSettings;
    expect(blockNoticeText({ ...changed, modelBefore: BEFORE, modelAfter: level }).why).toContain('Je niveau blijft staan.');
  });
});

describe('Nu al laten ingaan', () => {
  const far = row('ver');
  const farAfter = { ...far, scheduledDate: '2026-12-08' };
  const near = row('dichtbij', { scheduledDate: '2026-12-01' });
  const nearAfter = { ...near, status: 'skipped' as const };
  const prev: RecentPlanChange = {
    id: 'p1', trigger: 'strength_program_changed', title: 'Nieuw krachtblok', lines: ['een'], why: 'w', before: [far], addedIds: [], written: [farAfter], createdAt: '2026-12-05T09:00:00.000Z',
    blockUndo: { strategiesBefore: [], strategiesAfter: [block('nieuw')] },
  };
  const placed = {
    strategyId: 'nieuw', proposal: { id: 'p2', trigger: 'strength_program_changed' as const }, lines: ['twee'], before: [near], addedIds: ['extra'],
    touched: new Map<string, SyncTouch>([['dichtbij', { before: near, after: nearAfter }], ['extra', { before: null, after: row('extra') }]]), now: '2026-12-05T09:02:00.000Z',
  };

  it('right after Akkoord it joins that notice, so one undo takes back both', () => {
    const joined = placedNowNotice(prev, placed);
    expect(joined.id).toBe('p1');
    expect(joined.before).toEqual([far, near]);
    expect(joined.addedIds).toEqual(['extra']);
    expect(joined.written).toEqual([farAfter, nearAfter, row('extra')]);
    expect(joined.blockUndo?.placedNow).toEqual({ id: 'p2', lines: ['twee'] });
  });

  it('without that notice, or for another block, it stands on its own and leaves the block alone', () => {
    for (const p of [null, { ...prev, blockUndo: { strategiesBefore: [], strategiesAfter: [block('ander')] } }]) {
      const own = placedNowNotice(p, placed);
      expect(own.id).toBe('p2');
      expect(own.blockUndo).toBeUndefined();
      expect(own.before).toEqual([near]);
      expect(own.written).toEqual([nearAfter, row('extra')]);
    }
  });

  it('later on, when the notice is gone, it no longer takes the whole block along', () => {
    expect(placedNowNotice(prev, { ...placed, now: '2026-12-05T09:11:00.000Z' }).blockUndo).toBeUndefined();
  });

  it('restarting the program places the block too, without a notice that would undo half of it', () => {
    const sources = import.meta.glob<string>('../../../{state,components}/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
    const calls = Object.entries(sources).filter(([p]) => !p.includes('.test.')).flatMap(([p, text]) => [...text.matchAll(/applyStrengthPlacementToCommittedRange\((\w+)(, true)?\)/g)].map((m) => [p.split('/').at(-1), !!m[2]]));
    expect(calls.sort()).toEqual([['AppDataProvider.tsx', false], ['CommittedRangeOffer.tsx', true], ['DoneStep.tsx', true]]);
  });

  it('a row changed by you between the two taps is not taken over, so undo refuses it', () => {
    const yours = { ...far, scheduledDate: '2026-12-10' };
    const again = { ...yours, status: 'skipped' as const };
    const joined = placedNowNotice(prev, { ...placed, before: [yours], addedIds: [], touched: new Map([['ver', { before: yours, after: again }]]) });
    expect(joined.before).toEqual([far]);
    expect(joined.written).toEqual([farAfter]);
  });
});
