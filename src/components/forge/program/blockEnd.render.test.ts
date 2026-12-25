import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { blockEndView, type BlockEndInput } from '../../../engine/planning/blockEnd';
import type { BlockEnd } from './useBlockEnd';
import { LightWeekProposal } from './BlockEndProposal';

vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: { strengthModel: {} } }) }));

const { templates } = buildDefaultProgramData();
const block: StrengthProgramStrategy = {
  id: 'strength_old', source: 'manual', startDate: '2026-10-05', plannedBlockWeeks: 8, plannedEndDate: '2026-11-30', sessionsPerWeek: 2, splitType: 'upper_lower',
  sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'], status: 'active', createdAt: '2026-10-05T08:00:00.000Z', updatedAt: '2026-10-05T08:00:00.000Z',
};
const input = (over: Partial<BlockEndInput> = {}): BlockEndInput => ({
  strategies: [block], templates, model: { forgePlan: { strength_old: { focus: { muscles: ['lats', 'biceps'], from: '2026-10-05', levels: { rug: 'meer', armen: 'meer' } } } } },
  logs: [], levels: { mode: 'een', boven: 'gevorderd', benen: 'gevorderd' }, today: '2026-12-07', conceptOpen: false, ...over,
});

const mount = (child: ReactNode) => renderToStaticMarkup(createElement(MemoryRouter, null, child));

const render = (over: Partial<BlockEndInput> = {}, busy = false) => {
  const view = blockEndView(input(over))!;
  const blockEnd = { view, busy, accept: async () => ({ done: true }), decline: async () => ({ done: true }) } as unknown as BlockEnd;
  return mount(createElement(LightWeekProposal, { view, blockEnd, onClose: () => undefined }));
};

describe('the small proposals', () => {
  it('the separate proposal: the week and the buttons, no switch and no Zelf samenstellen', () => {
    const running = { ...block, startDate: '2026-08-03', plannedBlockWeeks: 20, plannedEndDate: '2026-12-21' };
    const html = render({ strategies: [running], model: undefined, today: '2026-09-28' });
    expect(html).toContain('Tijd voor een lichte week');
    expect(html).toContain('De week van 28 september');
    expect(html).not.toContain('role="switch"');
    expect(html).not.toContain('Zelf samenstellen');
    expect(html).not.toContain('je blok loopt');
  });

  // A break of six weeks with a strength training tomorrow.
  const pause = {
    logs: [{ id: 'l-oud', templateId: 'tpl_upper_a', type: 'strength', completedDate: '2026-10-26', completedAt: '2026-10-26T10:00:00.000Z', variant: 'full', durationMinutes: 60 }] as unknown as BlockEndInput['logs'],
    planned: [{ id: 'p-next', templateId: 'tpl_upper_a', scheduledDate: '2026-12-08', status: 'planned' }] as unknown as NonNullable<BlockEndInput['planned']>,
    slotsFor: () => [{ id: 's1', exerciseName: 'Squat', sets: 4, reps: '5-8' }] as unknown as ReturnType<NonNullable<BlockEndInput['slotsFor']>>,
  };

  it('Rustig terug beginnen: the pause, the plan, the preview, the weight, and Liever niet', () => {
    const running = { ...block, plannedBlockWeeks: 17, plannedEndDate: '2027-01-31' };
    const html = render({ strategies: [running], ...pause });
    const order = ['Kracht', 'Rustig terug beginnen', 'Je laatste krachttraining was 6 weken geleden.', 'Deze week: de helft van je sets.', 'Squat: 2 sets in plaats van 4.', 'Je gewicht begint 5% lichter', 'Je niveau en je mijlpalen blijven zoals ze zijn.', 'Liever niet', 'Akkoord', 'Liever niet: je traint meteen met al je sets.'];
    let at = -1;
    for (const text of order) {
      const i = html.indexOf(text, at + 1);
      expect(i, text).toBeGreaterThan(at);
      at = i;
    }
    expect(html).not.toContain('role="switch"');
    expect(html).not.toContain('Zelf samenstellen');
  });

  it('busy: Bezig… on the button', () => {
    const running = { ...block, startDate: '2026-08-03', plannedBlockWeeks: 20, plannedEndDate: '2026-12-21' };
    expect(render({ strategies: [running], model: undefined, today: '2026-09-28' }, true)).toContain('Bezig…');
  });
});
