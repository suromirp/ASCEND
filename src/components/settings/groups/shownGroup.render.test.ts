// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  settings: {} as Record<string, unknown>, updateSettings: vi.fn(async () => undefined), showFailure: vi.fn(),
  changeSetting: vi.fn(async () => undefined), writeStrengthPatch: vi.fn(async () => undefined), clearAscentAsks: vi.fn(async () => undefined),
}));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: mocks.settings, updateSettings: mocks.updateSettings, showFailure: mocks.showFailure }) }));
vi.mock('../usePlanSettingChange', () => ({ usePlanSettingChange: () => ({ changeSetting: mocks.changeSetting, note: null, impact: null }) }));
vi.mock('../../../storage/forge/strengthPatchWrite', () => ({ writeStrengthPatch: mocks.writeStrengthPatch }));
vi.mock('../../../storage/running/ascentAsk', () => ({ clearAscentAsks: mocks.clearAscentAsks }));

import { ShownGroup } from './ShownGroup';
import { ALL_SHOWN } from '../../../engine/settings/shownSettings';
import { LIGHT_PLAN_OFF } from '../../../engine/forge/program/strengthSettings/forgePlan';
import { mondayOfWeek, todayISO } from '../../../utils/dates';
import { rowShown } from './rowShown';
import { jumpRoute } from '../jump';
import type { SettingsFacts } from '../../../engine/settings/summary/summaryTypes';

let root: Root;
const factsOf = (settings: Record<string, unknown>) => ({
  today: '2026-12-23', settings, dailyTimeBudget: {}, pairing: 'automatic', position: null, goal: null, treks: 1, trekGoal: true, mountain: true, vacations: 0, activeInjuries: 0,
  ambition: { chosen: 'standaard', effective: 'standaard' }, weight: null, hasBodyFat: true, watch: null, strengthDurations: [], folderSupported: true, snapshots: 0, longSundayVisible: false,
}) as unknown as SettingsFacts;

const show = async (settings: Record<string, unknown>) => {
  mocks.settings = settings;
  await act(async () => root.render(createElement(MemoryRouter, null, createElement(ShownGroup, { facts: factsOf(settings), reload: () => undefined, sheet: null, setSheet: () => undefined }))));
};
const row = (id: string) => document.querySelector<HTMLElement>(`[data-row="${id}"]`);
const tap = (id: string) => act(async () => row(id)!.querySelector('button')!.click());
const headings = () => [...document.querySelectorAll('.st-eyebrow')].map((e) => e.textContent);
/** The heading a row stands under. */
const under = (id: string) => row(id)!.closest('.st-list')!.previousElementSibling?.textContent;

const ALL_ON = { strengthModel: { showPlates: true } };

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.clearAllMocks();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe('the page Laat zien en vraagt', () => {
  it('draws every switch that is there exactly once, by place, without Staat uit when all is on', async () => {
    await show(ALL_ON);
    expect(headings()).toEqual(['Vandaag', 'Week', 'Bij je training', 'Na je training', 'Forge', 'Ascend en Je stand']);
    for (const id of ALL_SHOWN) expect(document.querySelectorAll(`[data-row="${id}"]`).length, id).toBe(rowShown(id, factsOf(ALL_ON)) ? 1 : 0);
    expect(row('kaarten')).not.toBeNull();
  });

  it('what is off stands on top, once', async () => {
    await show({ ...ALL_ON, overviews: { dayWeather: false } });
    expect(headings()[0]).toBe('Staat uit');
    expect(under('dagweer')).toBe('Staat uit');
    expect(document.querySelectorAll('[data-row="dagweer"]').length).toBe(1);
  });

  it('a row keeps its place after a tap, and writes only its own field', async () => {
    await show(ALL_ON);
    await tap('dagweer');
    expect(mocks.updateSettings).toHaveBeenCalledWith({ overviews: { dayWeather: false } });
    await show({ ...ALL_ON, overviews: { dayWeather: false } });
    expect(under('dagweer')).toBe('Vandaag');
    expect(headings()).not.toContain('Staat uit');
  });

  it('a Forge switch goes through the strength patch, and says so when it was not saved', async () => {
    await show(ALL_ON);
    await tap('forge-lichte-week');
    expect(mocks.writeStrengthPatch).toHaveBeenLastCalledWith({ lightWeek: false });
    expect(mocks.updateSettings).toHaveBeenLastCalledWith({});
    mocks.writeStrengthPatch.mockRejectedValueOnce(new Error('vol'));
    await tap('samenvoegen');
    expect(mocks.showFailure).toHaveBeenCalledWith('Niet opgeslagen.', 'Samenvoegen staat nog zoals het stond.');
  });

  it('the light week with your rest week counts from this week on, and remembers a no', async () => {
    await show(ALL_ON);
    await tap('forge-lichte-week-plan');
    expect(mocks.writeStrengthPatch).toHaveBeenLastCalledWith({ lightWithPlan: mondayOfWeek(todayISO()) });
    await show({ ...ALL_ON, strengthModel: { showPlates: true, lightWithPlan: '2026-12-21' } });
    await tap('forge-lichte-week-plan');
    expect(mocks.writeStrengthPatch).toHaveBeenLastCalledWith({ lightWithPlan: LIGHT_PLAN_OFF });
  });

  it('turning the leg index off with a factor of your own asks first', async () => {
    await show({ ...ALL_ON, legFactorLog: [{ at: '2026-01-01T07:00:00.000Z', factor: 1.15, source: 'akkoord' }] });
    await tap('beenindex-leert');
    expect(mocks.changeSetting).toHaveBeenCalledTimes(1);
    expect(mocks.updateSettings).not.toHaveBeenCalled();
  });

  it('turning the ascent question off also clears what it waited for', async () => {
    await show(ALL_ON);
    await tap('hoogte-voorstel');
    expect(mocks.updateSettings).toHaveBeenCalledWith({ routeAscentAsk: false });
    expect(mocks.clearAscentAsks).toHaveBeenCalledTimes(1);
  });

  it('a link that still names the old group lands here', () => {
    expect(jumpRoute('app', { jumpTo: 'ochtendcheck' })).toEqual({ to: '/more/laat-zien', state: { jumpTo: 'ochtendcheck' } });
    expect(jumpRoute('lichaam', { jumpTo: 'instelling-slaap-patroon' }).to).toBe('/more/laat-zien');
    expect(jumpRoute('forge', { jumpTo: 'forge' }).to).toBe('/more/forge');
  });
});

describe('the way from a group page to its section', () => {
  it('scrolls to the section the pointer row names', async () => {
    vi.useFakeTimers();
    const seen: string[] = [];
    vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (this: HTMLElement) { seen.push(this.id); });
    mocks.settings = ALL_ON;
    await act(async () => root.render(createElement(MemoryRouter, { initialEntries: [{ pathname: '/more/laat-zien', state: { place: 'week' } }] },
      createElement(ShownGroup, { facts: factsOf(ALL_ON), reload: () => undefined, sheet: null, setSheet: () => undefined }))));
    act(() => { vi.advanceTimersByTime(100); });
    expect(seen).toEqual(['plek-week']);
    vi.useRealTimers();
  });
});
