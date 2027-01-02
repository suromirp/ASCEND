// @vitest-environment happy-dom
// On the route screen the way the advice named is the way back to it: a loop you tapped is forgotten too.
import { act, createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { RouteProposal, RouteStyle } from '../../models/route';
import type { PlannedSession } from '../../models/training';
import { todayISO } from '../../utils/dates';
import { TrainingBriefing } from './briefing/TrainingBriefing';

const { templates, program } = buildDefaultProgramData();
const template = templates.find((t) => t.id === 'tpl_hill_intervals')!;
const TODAY = todayISO();
const session: PlannedSession = { id: 'p1', templateId: template.id, scheduledDate: TODAY, weekStartDate: TODAY, status: 'planned', order: 0 };
const target = { distanceKm: 7, ascentM: 200 };
const loop = (over: Partial<RouteProposal>): RouteProposal => ({ style: 'adventure', source: 'brouter', points: [{ lat: 0, lon: 0 }, { lat: 0.01, lon: 0 }], distanceM: 7_200, ascentM: 210, repeatedShare: 0, hills: 2, ...over });
const fake = vi.hoisted(() => ({ tapped: undefined as string | undefined, away: false, setChosen: vi.fn(), ways: undefined as { all: { key: string; advised: boolean }[]; onPick: (key: string) => void } | undefined }));
vi.mock('../route/start/RouteStartScreen', () => ({ RouteStartScreen: (p: { ways: typeof fake.ways }) => { fake.ways = p.ways; return null; } }));

vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({ settings: {}, sessionLogs: [], plannedSessions: [session], templates, program, weather: {}, leavePeriods: [], injuryNotes: [], updateSettings: async () => undefined, goals: [], trainingGoals: [], goalMilestones: [], strengthExternal: [] }),
}));
vi.mock('../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../core/motion', () => ({ useMotionMode: () => 'off' }));
vi.mock('../route/usePlaceAdvice', () => ({
  usePlaceAdvice: () => ({ kind: 'advice', state: 'home', rule: 'A', reason: 'r', miss: 'Je mist hoogtemeters.', indoor: { main: 'treadmill', mainKey: 'incline_treadmill_intervals' } }),
}));
vi.mock('../route/search/useRouteSearch', () => ({
  useRouteSearch: () => {
    const plans = { adventure: { ok: true, proposal: loop({}) }, simple: { ok: true, proposal: loop({ style: 'simple', distanceM: 7_000, ascentM: 30, hills: 0 }) } };
    const picked = (fake.tapped ?? 'adventure') as RouteStyle;
    return {
      stage: 'plans', lat: 0, lon: 0, target, trainingTarget: target, startLine: '', startChips: [{ kind: 'here', label: 'Waar je nu bent' }], startChip: 'here', savedStarts: [], hasHome: true,
      order: ['adventure', 'simple'], plans, okStyles: ['adventure', 'simple'], picked, pickedOutcome: plans[picked as 'simple'], ...(fake.tapped ? { chosenByYou: picked } : {}),
      mapRoutes: [], mapStartPoint: { lat: 0, lon: 0 }, base: 'dark', photo: 'map', steps: ['terrain'], currentStep: 'terrain', limitLine: '', limitMs: 1, searchKey: 'k', foundLines: [], mapLine: '', sources: [], parts: [], sender: null,
      adjust: { deltaKm: 0, avoid: [], reversed: [] }, adjustLine: '', setChosen: fake.setChosen,
      ...(fake.away ? { startChip: 'p1', placeStart: { name: 'Hut', point: { lat: 0.3, lon: 0.3 } }, savedPlaces: [{ id: 'p1', name: 'Hut', lat: 0.3, lon: 0.3 }], mePoint: { lat: 0, lon: 0 } } : {}), adjustFail: '', other: { available: false, windLine: '', busy: false, failLine: '', note: '' }, pieces: [], failLine: '',
    };
  },
}));

describe('back to the advice on the route screen', () => {
  it('forgets the loop you tapped, and another way does not', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    document.body.innerHTML = '<div id="root"></div>';
    fake.tapped = 'simple';
    const root = createRoot(document.getElementById('root')!);
    act(() => root.render(createElement(MemoryRouter, null, createElement(TrainingBriefing, { template, session, date: TODAY, program, onClose: () => undefined, onManual: () => undefined }))));
    // The start opens the choice how you go; the map with its ways is behind the three dots, and a tap on the map itself.
    act(() => document.querySelector<HTMLButtonElement>('button[aria-label="Meer keuzes"]')!.click());
    act(() => [...document.querySelectorAll('[role=group] button')].find((b) => b.textContent === 'Kies waar je traint')!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    const advised = fake.ways!.all.find((w) => w.key === 'incline_treadmill_intervals')!;
    const another = fake.ways!.all.find((w) => w.key !== advised.key)!;
    act(() => fake.ways!.onPick(another.key));
    expect(fake.setChosen).not.toHaveBeenCalled();
    act(() => fake.ways!.onPick(advised.key));
    expect(fake.setChosen).toHaveBeenCalledWith(undefined);
    act(() => root.unmount());
    vi.unstubAllGlobals();
  });
});
