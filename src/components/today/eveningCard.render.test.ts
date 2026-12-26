// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import type { EveningPart, EveningTrainingView } from '../../engine/today/eveningBefore';
import { eveningText } from '../../text/evening';
import { clearBriefingReturn, markBriefingReturn } from '../../utils/briefingReturn';

// Made-up trainings from the demo program; the card gets its view ready-made and the Briefing is a stand-in.
const { templates, program } = buildDefaultProgramData();
const TOMORROW = '2026-11-13';
const part = (templateId: string, over: Partial<EveningPart> = {}): EveningPart => ({
  session: { id: `s_${templateId}`, templateId, scheduledDate: TOMORROW, weekStartDate: '2026-11-09', status: 'planned', order: 0 },
  template: templates.find((t) => t.id === templateId)!,
  minutes: 40, later: false, wear: [], coverSkin: false, ...over,
});
const viewOf = (parts: EveningPart[], over: Partial<EveningTrainingView> = {}): EveningTrainingView => ({ kind: 'training', date: TOMORROW, title: '', lines: ['x'], parts, ...over });
const app = vi.hoisted(() => ({ view: undefined as unknown, planned: [] as unknown[] }));

vi.mock('./useEveningBefore', () => ({ useEveningBefore: () => app.view }));
vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({ settings: {}, program, plannedSessions: app.planned, templateById: new Map(templates.map((t) => [t.id, t])) }),
}));
vi.mock('./briefing/TrainingBriefing', () => ({
  TrainingBriefing: ({ template, onClose }: { template: { name: string }; onClose: () => void }) => createElement('button', { 'data-briefing': template.name, onClick: onClose }),
}));

const { EveningBeforeCard } = await import('./EveningBeforeCard');

let root: Root;
const opened = vi.fn<(s: PlannedSession) => void>();
const show = (view: EveningTrainingView | undefined) => act(() => {
  app.view = view;
  root.render(createElement(MemoryRouter, null, createElement(EveningBeforeCard, { onOpenTraining: opened })));
});
const card = () => document.querySelector('[data-evening-before]');
const briefing = () => document.querySelector<HTMLElement>('[data-briefing]');
const rows = () => [...document.querySelectorAll<HTMLElement>('[data-evening-before] li button')];

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  opened.mockReset();
  clearBriefingReturn();
  app.planned = [];
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe('a tap on a training in De avond ervoor', () => {
  it('opens the Briefing of a run and the sheet of a strength training', () => {
    show(viewOf([part('tpl_lower_a'), part('tpl_easy_run')]));
    act(() => rows()[1].click());
    expect(briefing()?.dataset.briefing).toBe(part('tpl_easy_run').template.name);
    expect(opened).not.toHaveBeenCalled();
    act(() => briefing()!.click());
    expect(briefing()).toBeNull();
    act(() => rows()[0].click());
    expect(opened.mock.calls[0][0].id).toBe('s_tpl_lower_a');
    expect(briefing()).toBeNull();
  });

  it('keeps the Briefing open when the card goes away, and once closed it stays closed', () => {
    const view = viewOf([part('tpl_easy_run')]);
    show(view);
    act(() => rows()[0].click());
    show(undefined);
    expect(card()).toBeNull();
    expect(briefing()).not.toBeNull();
    act(() => briefing()!.click());
    show(view);
    expect(card()).not.toBeNull();
    expect(briefing()).toBeNull();
  });

  it('Back from a page opens its Briefing again, also while the card has nothing yet, but not of a training that is gone', () => {
    const { session, template } = part('tpl_easy_run');
    const mark = () => markBriefingReturn({ origin: 'evening', templateId: template.id, date: TOMORROW, sessionId: session.id, path: '/', entry: 'default' });
    mark();
    show(undefined);
    expect(briefing()).toBeNull();
    act(() => root.unmount());
    root = createRoot(document.getElementById('root')!);
    app.planned = [session];
    mark();
    show(undefined);
    expect(briefing()?.dataset.briefing).toBe(template.name);
  });
});

describe('the hours and the warning on the rows', () => {
  const text = (i: number) => rows()[i].textContent ?? '';
  it('a known hour stays beside the hours after the first; "later" makes way for them', () => {
    show(viewOf([part('tpl_lower_a'), part('tpl_easy_run', { start: '18:00', gapHours: 6 })]));
    expect(text(1)).toContain(`18:00 · ${eveningText.hoursLater(6)} · 40 min`);
    show(viewOf([part('tpl_easy_run', { start: '09:00' }), part('tpl_easy_run', { start: '09:00', later: true, gapHours: 5 })]));
    expect(text(1)).toContain(`${eveningText.hoursLater(5)} · 40 min`);
    expect(text(1)).not.toContain('09:00');
    show(viewOf([part('tpl_easy_run', { start: '09:00' }), part('tpl_easy_run', { start: '09:00', later: true })]));
    expect(text(1)).toContain(`${eveningText.later} · 40 min`);
  });
  it('too much for one day stands once, above the first training', () => {
    show(viewOf([part('tpl_lower_a'), part('tpl_easy_run')], { tooMuch: true }));
    expect(card()!.textContent!.split(eveningText.tooMuch)).toHaveLength(2);
    expect(document.querySelector('[data-evening-before] li')!.textContent).toContain(eveningText.tooMuch);
  });
});
