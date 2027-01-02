import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WeekStrip } from './WeekStrip';
import { weekPlan } from '../../../engine/week/dayPlan';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { PlannedSession } from '../../../models/training';

const { templates } = buildDefaultProgramData();
const templateById = new Map(templates.map((t) => [t.id, t]));
const MONDAY = '2026-11-16';
const sessions: PlannedSession[] = [{ id: 'tempo', templateId: 'tpl_tempo_run', scheduledDate: '2026-11-18', weekStartDate: MONDAY, status: 'planned', order: 0 }];
const plan = weekPlan({ weekStart: MONDAY, sessions, logs: [], templateById, today: '2026-11-19' });

describe('the strip as a control surface', () => {
  it('only the day with a line in tap is a button, with tap target of at least 44 px and own label', () => {
    const html = renderToStaticMarkup(createElement(WeekStrip, { plan, emptyKind: () => 'rest' as const, today: '2026-11-19', plain: true, tap: new Map([['2026-11-18', { hint: 'Open Tempoloop', open: () => {} }]]) }));
    const buttons = [...html.matchAll(/<button[^>]*>/g)].map((m) => m[0]);
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toContain('aria-label="Open Tempoloop"');
    expect(buttons[0]).toMatch(/min-h-\[44px\]/);
    expect(buttons[0]).toMatch(/min-w-\[44px\]/);
    expect(html.match(/<li/g)).toHaveLength(7);
    expect(html).toContain('gap-0');
  });

  it('without tap no day is a button and the space between the days stays', () => {
    const html = renderToStaticMarkup(createElement(WeekStrip, { plan, emptyKind: () => 'rest' as const, today: '2026-11-19' }));
    expect(html).not.toContain('<button');
    expect(html).toContain('gap-1');
  });
});
