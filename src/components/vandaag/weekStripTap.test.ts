// Je week tot nu, spoor 6 (docs/visie/Ontwerp Je week tot nu.md): in het blad is een dag met een gedane training een
// knop over de hele dag, minstens 44 bij 44 px; een dag zonder is geen knop. Op Vandaag (zonder `tap`) geen knop.
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WeekStrip } from './WeekStrip';
import { weekPlan } from '../../engine/dayPlan';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';

const { templates } = buildDefaultProgramData();
const templateById = new Map(templates.map((t) => [t.id, t]));
const MONDAY = '2026-11-16';
const sessions: PlannedSession[] = [{ id: 'tempo', templateId: 'tpl_tempo_run', scheduledDate: '2026-11-18', weekStartDate: MONDAY, status: 'planned', order: 0 }];
const plan = weekPlan({ weekStart: MONDAY, sessions, logs: [], templateById, today: '2026-11-19' });

describe('de strip als bedieningsvlak', () => {
  it('alleen de dag met een regel in tap is een knop, met tikdoel van minstens 44 px en eigen label', () => {
    const html = renderToStaticMarkup(createElement(WeekStrip, { plan, today: '2026-11-19', plain: true, tap: new Map([['2026-11-18', { hint: 'Open Tempoloop', open: () => {} }]]) }));
    const buttons = [...html.matchAll(/<button[^>]*>/g)].map((m) => m[0]);
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toContain('aria-label="Open Tempoloop"');
    expect(buttons[0]).toMatch(/min-h-\[44px\]/);
    expect(buttons[0]).toMatch(/min-w-\[44px\]/);
    expect(html.match(/<li/g)).toHaveLength(7);
    expect(html).toContain('gap-0');
  });

  it('zonder tap (Vandaag) is geen dag een knop en blijft de ruimte tussen de dagen', () => {
    const html = renderToStaticMarkup(createElement(WeekStrip, { plan, today: '2026-11-19' }));
    expect(html).not.toContain('<button');
    expect(html).toContain('gap-1');
  });
});
