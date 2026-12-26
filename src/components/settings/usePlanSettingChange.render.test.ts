// @vitest-environment happy-dom
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { DEFAULT_GOAL_ENGINE_CONFIG } from '../../models/goalEngineConfig';
import type { HorizonChangeInput } from '../../storage/planning/horizonPlan';

// Every setting that the planning run reads goes to the proposal; the hook itself stores nothing.

const mocks = vi.hoisted(() => ({ app: {} as Record<string, unknown>, asked: [] as unknown[], declined: [] as (string | undefined)[], options: [] as unknown[], updateSettings: vi.fn(async () => undefined) }));
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => mocks.app }));
vi.mock('../goals/useHorizonChange', () => ({
  useHorizonChange: () => ({
    busy: false, note: null, clearNote: () => undefined, sheet: null,
    propose: async (make: () => Promise<unknown>, options: { declined?: string }) => { mocks.declined.push(options.declined); mocks.options.push(options); await make(); },
  }),
}));

import { horizonAsk } from '../goals/horizonAsk';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';
import { usePlanSettingChange } from './usePlanSettingChange';

let root: Root;
const seen: { hook?: ReturnType<typeof usePlanSettingChange> } = {};
function Probe() {
  const hook = usePlanSettingChange();
  useEffect(() => { seen.hook = hook; });
  return null;
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  mocks.asked.length = 0;
  mocks.declined.length = 0;
  mocks.options.length = 0;
  vi.clearAllMocks();
  const { templates, program } = buildDefaultProgramData();
  mocks.app = {
    settings: { sportFrequency: { running: 3 } }, goalEngineConfig: DEFAULT_GOAL_ENGINE_CONFIG, plannedSessions: [], sessionLogs: [], templates, program,
    templateById: new Map(templates.map((t) => [t.id, t])), updateSettings: mocks.updateSettings,
    planHorizonChange: async (input: HorizonChangeInput) => { mocks.asked.push(input); return null; },
  };
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(createElement(Probe)));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe('a setting that changes the planning', () => {
  it.each([
    ['two trainings a day', () => seen.hook!.setPairing('never'), { engineConfig: { strategy: { sameDayPairingPreference: 'never' } } }],
    ['the time per day', () => seen.hook!.saveBudget({ tue: { preferredMinutes: 45, softFlexMinutes: 15 } }), { engineConfig: { availability: { dailyTimeBudget: { tue: { preferredMinutes: 45, softFlexMinutes: 15 } } } } }],
    ['counting that time', () => seen.hook!.setBudgetOn(false), { engineConfig: { availability: { dailyTimeBudgetEnabled: false } } }],
    ['how often a sport', () => seen.hook!.setFrequency('running', 2), { settings: { sportFrequency: { running: 2 } } }],
    ['a sport back on automatic', () => seen.hook!.setFrequency('running', undefined), { settings: { sportFrequency: { running: undefined } } }],
  ] as const)('%s is asked first and stored nowhere', async (_name, change, expected) => {
    await act(async () => change());
    expect(mocks.asked).toHaveLength(1);
    expect(mocks.asked[0]).toMatchObject(expected);
    expect(mocks.updateSettings).not.toHaveBeenCalled();
    expect(mocks.declined).toEqual(['Je instelling en je planning blijven zoals ze waren.']);
  });

  it('a week that comes short is shown first, also when nothing moves and small changes go by themselves', async () => {
    const week = addDays(mondayOfWeek(todayISO()), 14);
    mocks.app.plannedSessions = [0, 1, 2, 3, 4, 5, 6].map((d) => ({ id: `p${d}`, templateId: 'tpl_mountain_hike', scheduledDate: addDays(week, d), weekStartDate: week, status: 'planned', order: 0 }));
    await act(async () => root.render(createElement(Probe)));
    await act(async () => { await seen.hook!.setFrequency('running', 4); });
    expect((mocks.asked[0] as HorizonChangeInput).notes?.[0]).toContain('Past eigenlijk niet');
    const options = mocks.options[0] as { ask: 'always' | 'setting'; alwaysAsk?: boolean };
    expect(horizonAsk({ items: 0, lengths: 0, ...options, settingAsks: () => false })).toBe(true);
  });

  it('the same value asks nothing', async () => {
    await act(async () => { await seen.hook!.setPairing(DEFAULT_GOAL_ENGINE_CONFIG.strategy.sameDayPairingPreference); await seen.hook!.setBudgetOn(true); await seen.hook!.setFrequency('running', 3); });
    expect(mocks.asked).toEqual([]);
  });
});
