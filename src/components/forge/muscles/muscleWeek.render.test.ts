import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../../models/training';
import barSrc from './MuscleBar.tsx?raw';
import entrySrc from './MuscleWeekEntry.tsx?raw';
import sheetSrc from './MuscleWeekSheet.tsx?raw';
import stripSrc from './MuscleWeekStrip.tsx?raw';
import hookSrc from './useMuscleWeek.ts?raw';

// Really rendered without a DOM; today is a Wednesday.
const { templates } = buildDefaultProgramData();
const app = vi.hoisted(() => ({ value: undefined as unknown }));
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => app.value }));

const planned = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-12-07', status: 'planned', order: 0 });
const bench = { exerciseId: 'mf_barbell_bench_press', exerciseName: 'Barbell Bench Press', sets: [{ reps: 8, rir: 2 }, { reps: 8, rir: 2 }, { reps: 8, rir: 1 }] };
const logOf = (id: string, plannedSessionId: string, date: string): SessionLog => ({ id, plannedSessionId, templateId: 'tpl_upper_a', type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData: [bench] });

const world = (withPlan: boolean) => ({
  settings: {},
  program: undefined,
  templateById: new Map(templates.map((t) => [t.id, t])),
  // The target per muscle reads the active strategy; there is none here.
  templates,
  strengthProgramStrategies: [],
  plannedSessions: withPlan ? [planned('ps1', 'tpl_upper_a', '2026-12-07'), planned('ps2', 'tpl_lower_a', '2026-12-09'), planned('ps3', 'tpl_upper_b', '2026-12-11')] : [],
  sessionLogs: withPlan ? [logOf('l1', 'ps1', '2026-12-07')] : [],
});

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T10:00:00'));
});
afterAll(() => vi.useRealTimers());

const { MuscleWeekSheet } = await import('./MuscleWeekSheet');
const { MuscleWeekEntry } = await import('./MuscleWeekEntry');
const html = (node: ReactNode) => renderToStaticMarkup(createElement(MemoryRouter, null, node));
const sheet = (withPlan = true) => {
  app.value = world(withPlan);
  return html(createElement(MuscleWeekSheet, { onClose: () => undefined }));
};

describe('the sheet Week per spier', () => {
  it('shows the title, the three choices, the judgment and four group headings in the fixed order', () => {
    const out = sheet();
    expect(out).toContain('Week per spier');
    for (const label of ['Deze week', 'Volgende', '4 weken']) expect(out).toContain(`>${label}<`);
    expect(out).toMatch(/Een gat|Gaten|Scheef|In balans|Nog leeg/);
    const at = ['Rug', 'Borst en schouders', 'Armen', 'Benen'].map((t) => out.indexOf(`aria-label="${t}"`));
    expect(at.every((i) => i > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(out).toContain('aria-label="Dagen van deze week"');
    expect(out).toContain('Overig, 8 spieren');
  });

  it('every row has a full label and the bar is aria-hidden', () => {
    const out = sheet();
    expect(out).toMatch(/aria-label="Lats: [\d,]+ gedaan, [\d,]+ gepland, doel 10\. Toon per dag\."/);
    expect(out).toMatch(/<div aria-hidden="true" class="relative h-2/);
  });

  it('without plan and logs: Nog leeg, the line, the button to Week and no rows', () => {
    const out = sheet(false);
    expect(out).toContain('Nog leeg');
    expect(out).toContain('Plan een krachttraining, dan zie je hier wat elke spier krijgt.');
    expect(out).toContain('>Naar Week<');
    expect(out).not.toContain('data-muscle=');
  });

  it('has no button for storage or autonomy (phase 2 and 3)', () => {
    const out = sheet();
    for (const word of ['Wat als', 'Je krachtweek', 'Voorstel bekijken', 'Akkoord', 'Terugdraaien']) expect(out).not.toContain(word);
  });
});

describe('the entries', () => {
  it('Week: a row with data-sheet-from, title and fact line; without strength training no row', () => {
    app.value = world(true);
    const out = html(createElement(MuscleWeekEntry, { place: 'week' }));
    expect(out).toContain('data-sheet-from');
    expect(out).toContain('Kracht per spier');
    app.value = world(false);
    expect(html(createElement(MuscleWeekEntry, { place: 'week' }))).toBe('');
  });

  it('Forge: one card with the judgment and four group bars; without a week "Nog geen krachtweek."', () => {
    app.value = world(true);
    const out = html(createElement(MuscleWeekEntry, { place: 'forge' }));
    expect(out).toContain('data-sheet-from');
    expect(out.match(/data-target/g)).toHaveLength(4);
    expect(out).not.toMatch(/<button[^>]*>(?:(?!<\/button>).)*<button/);
    app.value = world(false);
    expect(html(createElement(MuscleWeekEntry, { place: 'forge' }))).toContain('Nog geen krachtweek.');
  });
});

describe('the sources', () => {
  const sources: Record<string, string> = { MuscleBar: barSrc, MuscleWeekEntry: entrySrc, MuscleWeekSheet: sheetSrc, MuscleWeekStrip: stripSrc, useMuscleWeek: hookSrc };

  it('nothing under 12 px', () => {
    for (const [name, src] of Object.entries(sources)) expect(src, name).not.toMatch(/text-\[(?:[0-9]|1[01])(?:\.\d+)?px\]/);
  });

  it('every row, ribbon cell and text button is at least 44 px high', () => {
    expect(sheetSrc).toContain('min-h-[44px]');
    expect(stripSrc.match(/min-h-\[44px\]/g)?.length).toBeGreaterThanOrEqual(1);
    expect(entrySrc).toContain('min-h-[44px]');
  });

  it('no hex or rgba in the four new components', () => {
    for (const [name, src] of Object.entries({ MuscleBar: barSrc, MuscleWeekEntry: entrySrc, MuscleWeekSheet: sheetSrc, MuscleWeekStrip: stripSrc })) {
      expect(src, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src, name).not.toMatch(/rgba?\(/);
    }
  });

  it('no PrimaryButton in phase 1, no capitals button and no dashes', () => {
    for (const [name, src] of Object.entries(sources)) {
      expect(src, name).not.toContain('PrimaryButton');
      expect(src, name).not.toMatch(/[–—]/);
    }
    expect(sheetSrc).not.toMatch(/<button[^>]*uppercase/);
  });

  it('the sheet goes through ForgeSheet (useSheetClose, SheetGrip) and remembers choice and open row with usePageState', () => {
    expect(sheetSrc).toContain('ForgeSheet');
    expect(sheetSrc).toContain('usePageState');
  });

  it('the bar only moves in width, via the class that Rustig and Uit enforce', () => {
    expect(barSrc).toContain('mw-seg');
    expect(barSrc).not.toContain('animate-');
  });
});
