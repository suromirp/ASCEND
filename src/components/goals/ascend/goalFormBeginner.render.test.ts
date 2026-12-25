// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GoalFormSheet } from './GoalFormSheet';
import { ladderText } from '../../../text/ladder';
import { addDays, todayISO } from '../../../utils/dates';
import type { TrainingGoal } from '../../../models/goals';
import { buildGoalDraft } from '../../../engine/goals/goalDraft';

let root: Root;
const onSubmit = vi.fn();
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  onSubmit.mockClear();
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

const race = buildGoalDraft({ id: 'race', now: '', tile: 'run_race', details: { variant: '10k' }, date: addDays(todayISO(), 70), name: '', priority: 'top', order: 0 });
const kinds: string[] = [];
const open = (asks: boolean, goal: TrainingGoal = race) => {
  const asksBeginner = (kind: string, dated: boolean) => {
    kinds.push(kind);
    return asks && dated;
  };
   act(() => root.render(createElement(GoalFormSheet, { existing: [], logs: [], goal, asksBeginner, onSubmit, onClose: () => undefined })));
};
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;

describe('a race or a trek in the goal form', () => {
  it('waits for the beginner question and passes the answer on', () => {
    open(true);
    expect(document.body.textContent).toContain(ladderText.ask.missing);
    expect(button('Volgende').disabled).toBe(true);
    act(() => button(ladderText.ask.fresh).click());
    act(() => button('Volgende').click());
    expect(onSubmit.mock.calls[0][2]).toBe(true);
  });

  it('asks about the kind on screen, and only once there is a date', () => {
    const trek = buildGoalDraft({ id: 'trek', now: '', tile: 'trek', details: { shelter: 'tent' }, date: addDays(todayISO(), 70), name: '', priority: 'top', order: 0 });
    open(true, trek);
    expect(kinds.at(-1)).toBe('trek_tent');
    expect(document.body.textContent).toContain(ladderText.ask.title);
    act(() => root.render(null));
    open(true, { ...trek, status: 'paused', targetDate: undefined });
    expect(document.body.textContent).not.toContain(ladderText.ask.title);
  });

  it('a race behind you that keeps its date brings no question', () => {
    open(true, { ...race, targetDate: addDays(todayISO(), -30) });
    expect(document.body.textContent).not.toContain(ladderText.ask.title);
  });

  it('does not ask when the log already answers', () => {
    open(false);
    expect(document.body.textContent).not.toContain(ladderText.ask.title);
    act(() => button('Volgende').click());
    expect(onSubmit.mock.calls[0][2]).toBeUndefined();
  });
});
