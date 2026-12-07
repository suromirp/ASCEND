import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { blockEndView, type BlockEndInput } from '../../engine/blockEnd';
import type { BlockEnd } from './useBlockEnd';
import { BlockEndProposal } from './BlockEndProposal';

// Het blad Je blok is klaar (Krachtblok-wizard fase 5, ontwerp 7.3), echt gerenderd zonder DOM met een nagemaakt blok.
vi.mock('../Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => ({ settings: { strengthModel: {} } }) }));

const { templates } = buildDefaultProgramData();
const block: StrengthProgramStrategy = {
  id: 'strength_old', source: 'manual', startDate: '2026-10-05', plannedBlockWeeks: 8, plannedEndDate: '2026-11-30', sessionsPerWeek: 2, splitType: 'upper_lower',
  sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a'], status: 'active', createdAt: '2026-10-05T08:00:00.000Z', updatedAt: '2026-10-05T08:00:00.000Z',
};
const input = (over: Partial<BlockEndInput> = {}): BlockEndInput => ({
  strategies: [block], templates, model: { forgePlan: { strength_old: { focus: { muscles: ['lats', 'biceps'], from: '2026-10-05', levels: { rug: 'meer', armen: 'meer' } } } } },
  logs: [], levels: { mode: 'een', boven: 'gevorderd', benen: 'gevorderd' }, milestones: [], today: '2026-12-07', conceptOpen: false, ...over,
});

const render = (over: Partial<BlockEndInput> = {}, busy = false) => {
  const view = blockEndView(input(over))!;
  const blockEnd = { view, level: undefined, next: undefined, effect: { where: 'Je planning klopt hier al mee.', firstWeek: [], weeksChanged: 0, weeksNotFitting: 0 }, busy, accept: async () => ({ done: true }), decline: async () => ({ done: true }) } as unknown as BlockEnd;
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(BlockEndProposal, { view, blockEnd, onClose: () => undefined })));
};

describe('het blad Je blok is klaar', () => {
  it('van boven naar beneden: titel, nieuw blok, nadruk, schakelaar, effect, knoppen', () => {
    const html = render();
    const order = ['Krachtblok', 'Je blok is klaar', 'Nieuw blok: zelfde trainingen, 8 weken, tot 1 februari 2027.', 'Je nadruk lag 8 weken op rug en armen.', 'Nadruk wisselen', 'Begin met een lichte week', 'Week 1: de helft van je sets', 'Je planning klopt hier al mee.', 'Liever niet', 'Akkoord', 'Liever niet: je blok loopt 4 weken door.', 'Zelf samenstellen'];
    let at = -1;
    for (const text of order) {
      const i = html.indexOf(text, at + 1);
      expect(i, text).toBeGreaterThan(at);
      at = i;
    }
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
  });

  it('bij Beginner staat de schakelaar uit en de uitleg weg', () => {
    const html = render({ levels: { mode: 'een', boven: 'beginner', benen: 'beginner' } });
    expect(html).toContain('aria-checked="false"');
    expect(html).not.toContain('Week 1: de helft');
  });

  it('bij 4 weken geen schakelaar', () => {
    const html = render({ strategies: [{ ...block, plannedBlockWeeks: 4, plannedEndDate: '2026-11-02' }] });
    expect(html).not.toContain('Begin met een lichte week');
  });

  it('bezig: Bezig… op de knop', () => {
    expect(render({}, true)).toContain('Bezig…');
  });

  it('het losse voorstel: de week en de knoppen, geen schakelaar en geen Zelf samenstellen', () => {
    const running = { ...block, startDate: '2026-08-03', plannedBlockWeeks: 20, plannedEndDate: '2026-12-21' };
    const html = render({ strategies: [running], model: undefined, today: '2026-09-28' });
    expect(html).toContain('Tijd voor een lichte week');
    expect(html).toContain('De week van 28 september');
    expect(html).not.toContain('role="switch"');
    expect(html).not.toContain('Zelf samenstellen');
    expect(html).not.toContain('je blok loopt');
  });
});
