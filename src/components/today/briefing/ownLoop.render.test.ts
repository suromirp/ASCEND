// @vitest-environment happy-dom
// A loop you tapped stays on the page when the advice would now keep you home. Made-up loops.
import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { RouteProposal, RouteStyle } from '../../../models/route';
import type { PlannedSession } from '../../../models/training';
import { todayISO } from '../../../utils/dates';
import { TrainingBriefing } from './TrainingBriefing';
import briefingSource from './TrainingBriefing.tsx?raw';

const { templates, program } = buildDefaultProgramData();
const template = templates.find((t) => t.id === 'tpl_hill_intervals')!;
const TODAY = todayISO();
const session: PlannedSession = { id: 'p1', templateId: template.id, scheduledDate: TODAY, weekStartDate: TODAY, status: 'planned', order: 0 };
const target = { distanceKm: 7, ascentM: 200 };
const loop = (over: Partial<RouteProposal>): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }], distanceM: 7_200, ascentM: 210, repeatedShare: 0, hills: 2, ...over });
const fake = vi.hoisted(() => ({ tapped: undefined as string | undefined, away: false }));

vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({ settings: {}, sessionLogs: [], plannedSessions: [session], templates, program, weather: {}, leavePeriods: [], injuryNotes: [], updateSettings: async () => undefined, goals: [], trainingGoals: [], goalMilestones: [], strengthExternal: [] }),
}));
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'off' }));
vi.mock('../../route/usePlaceAdvice', () => ({
  usePlaceAdvice: () => ({ kind: 'advice', state: 'home', rule: 'A', reason: 'r', miss: 'Je mist hoogtemeters.', indoor: { main: 'treadmill', mainKey: 'incline_treadmill_intervals' } }),
}));
vi.mock('../../route/search/useRouteSearch', () => ({
  useRouteSearch: () => {
    const plans = { adventure: { ok: true, proposal: loop({}) }, simple: { ok: true, proposal: loop({ style: 'simple', distanceM: 7_000, ascentM: 30, hills: 0 }) } };
    const picked = (fake.tapped ?? 'adventure') as RouteStyle;
    return {
      stage: 'plans', lat: 0, lon: 0, target, trainingTarget: target, startLine: '', startChips: [{ kind: 'here', label: 'Waar je nu bent' }], startChip: 'here', savedStarts: [], hasHome: true,
      order: ['adventure', 'simple'], plans, okStyles: ['adventure', 'simple'], picked, pickedOutcome: plans[picked as 'simple'], ...(fake.tapped ? { chosenByYou: picked } : {}),
      mapRoutes: [], mapStartPoint: { lat: 0, lon: 0 }, base: 'dark', photo: 'map', steps: ['terrain'], currentStep: 'terrain', limitLine: '', limitMs: 1, searchKey: 'k', foundLines: [], mapLine: '', sources: [], parts: [], sender: null,
      adjust: { deltaKm: 0, avoid: [], reversed: [] }, adjustLine: '',
      ...(fake.away ? { startChip: 'p1', placeStart: { name: 'Hut', point: { lat: 0.3, lon: 0.3 } }, savedPlaces: [{ id: 'p1', name: 'Hut', lat: 0.3, lon: 0.3 }], mePoint: { lat: 0, lon: 0 } } : {}), adjustFail: '', other: { available: false, windLine: '', busy: false, failLine: '', note: '' }, pieces: [], failLine: '',
    };
  },
}));

const render = (tapped?: RouteStyle, byHand = true) => {
  fake.tapped = tapped;
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(TrainingBriefing, { template, session, date: TODAY, program, onClose: () => undefined, ...(byHand ? { onManual: () => undefined } : {}) })));
};
const MAP = 'Groter: de kaart met je lus';

describe('the Briefing with advice for home', () => {
  it('shows no loop as long as you did not choose one', () => {
    const html = render();
    expect(html).not.toContain(MAP);
    expect(html).toContain('Je mist hoogtemeters.');
  });
  it('keeps the map with the loop you tapped, and the line names your choice instead of the advice', () => {
    const html = render('simple');
    expect(html).toContain(MAP);
    expect(html).not.toContain('Je mist hoogtemeters.');
  });
  it('back to the advice forgets the tap as well', () => {
    expect(briefingSource).toContain('onBack={() => { model.setChosen(undefined); backToAdvice(); }}');
  });
});

describe('the main button for a place you travel to', () => {
  it('is the way there, as on the start screen, with the file beside it', () => {
    fake.away = true;
    const bar = render('simple', false).split('data-briefing-bar')[1];
    const withDone = render('simple').split('data-briefing-bar')[1];
    fake.away = false;
    expect(bar).toContain('google.com/maps');
    expect(bar).toContain('Rijd erheen');
    expect(bar).toContain('aria-label="GPX downloaden"');
    expect(bar).not.toContain('>GPX downloaden<');
    // With Gedaan in the bar the file is behind the three dots, so there are never three buttons.
    expect(withDone).toContain('Rijd erheen');
    expect(withDone).toContain('Gedaan');
    expect(withDone).not.toContain('GPX downloaden');
  });
});
