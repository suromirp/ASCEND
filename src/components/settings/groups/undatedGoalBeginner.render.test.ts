// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { changeSetting, data } = vi.hoisted(() => ({ changeSetting: vi.fn(), data: { value: {} as Record<string, unknown> } }));
vi.mock('../usePlanSettingChange', () => ({ usePlanSettingChange: () => ({ changeSetting, sheet: null, busy: false }) }));
vi.mock('../useDirectionChange', () => ({ useDirectionChange: () => ({ sheet: null }) }));
vi.mock('../useShelterChange', () => ({ useShelterChange: () => ({ sheet: null }) }));
vi.mock('../../../engine/settings/settingsSummary', () => ({ rowSummary: () => ({ value: '' }) }));
vi.mock('./SummaryRow', () => ({ SummaryRow: ({ title, onClick }: { title: string; onClick?: () => void }) => createElement('button', { type: 'button', onClick }, title) }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => data.value }));

import { GoalGroup } from './GoalGroup';
import { CHOICES } from '../../../data/settingsChoices';
import { buildGoalDraft } from '../../../engine/goals/goalDraft';
import { ladderText } from '../../../text/ladder';
import { mondayOfWeek, todayISO } from '../../../utils/dates';
import type { GroupProps } from './types';

let root: Root;
const wish = (tile: 'trek' | 'stronger') => buildGoalDraft({ id: 'wish', now: '', tile, details: tile === 'trek' ? { shelter: 'hut' } : {}, date: undefined, name: '', priority: 'top', order: 0 });
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(label))!;

const tap = (label: string) => act(async () => {
  button(label).click();
  await vi.advanceTimersByTimeAsync(1000);
});

/** Opens the setting for a goal with no date and picks that it steers. */
async function pickSteer(goals: unknown[]): Promise<void> {
  data.value = {
    settings: {}, updateSettings: vi.fn(async () => undefined), refresh: vi.fn(async () => undefined), trainingGoals: goals, goalMilestones: [],
    plannedSessions: [], sessionLogs: [], templates: [], program: null,
  };
  await act(async () => root.render(createElement(MemoryRouter, null, createElement(GoalGroup, { facts: {}, reload: () => undefined, sheet: 'bundel-zonder-doel', setSheet: () => undefined } as unknown as GroupProps))));
  await tap('Doel zonder datum');
  await tap(CHOICES.doelZonderDatum.options.find((o) => o.value === 'steer')!.label);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  changeSetting.mockReset();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('a goal without a date that starts to steer', () => {
  it('asks the beginner question first, and a yes brings the ladder into the proposal', async () => {
    await pickSteer([wish('trek')]);
    expect(changeSetting).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(ladderText.ask.title);
    await tap(ladderText.ask.fresh);
    expect(changeSetting).toHaveBeenCalledTimes(1);
    const [, patch, , options] = changeSetting.mock.calls[0];
    expect(patch).toEqual({ goalWithoutDate: 'steer', calmStart: mondayOfWeek(todayISO()), calmLadder: 'gentle' });
    expect(options.alwaysAsk).toBe(true);
    expect(options.notes.length).toBeGreaterThan(0);
  });

  it('a no only lets the goal steer', async () => {
    await pickSteer([wish('trek')]);
    await tap(ladderText.ask.regular);
    expect(changeSetting.mock.calls.map((c) => [c[1], c[3]])).toEqual([[{ goalWithoutDate: 'steer' }, undefined]]);
  });

  it('closing the question changes nothing', async () => {
    await pickSteer([wish('trek')]);
    await act(async () => {
      [...document.querySelectorAll<HTMLElement>('[aria-label="Sluiten"]')].at(-1)!.click();
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(document.body.textContent).not.toContain(ladderText.ask.title);
    expect(changeSetting).not.toHaveBeenCalled();
  });

  it('does not ask for a goal that brings no race or trek', async () => {
    await pickSteer([wish('stronger')]);
    expect(document.body.textContent).not.toContain(ladderText.ask.title);
    expect(changeSetting).toHaveBeenCalledTimes(1);
  });
});
