// @vitest-environment happy-dom
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { isAppBusy } from './appBusy';
import { UNDO_HOLD_MS } from './useAppHold';

// What lives only in the memory of a page holds the app on its version. Nothing here listens for taps, so only the
// holds count.
const app = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock('../state/AppDataContext', () => ({ useAppData: () => app.data }));
vi.mock('../components/forge/session/useForgeSession', () => ({ useSessionPill: () => undefined }));
vi.mock('../components/body/useMorningPrefill', () => ({
  useMorningPrefill: () => ({ prefill: { legs: { value: 'normaal' } }, afterEffort: false, rule: { askTired: true }, linked: false, sleepOn: false, lookedAt: [] }),
}));

let root: Root;
const show = (el: ReactElement) => act(async () => root.render(el));
const press = (text: string) => act(async () => {
  const button = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
  if (!button) throw new Error(`no button ${text} in: ${document.body.textContent}`);
  button.click();
});

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('the notice with Ongedaan maken: ten minutes by the clock, and again for a next change', async () => {
  const { ChangeNotice } = await import('../components/core/ChangeNotice');
  const change = (id: string) => {
    app.data = { recentChange: { id, title: `Training ${id}`, lines: ['verplaatst'] }, undoRecentChange: vi.fn(), dismissRecentChange: vi.fn() };
    return show(createElement(ChangeNotice, { key: 'notice' }));
  };
  vi.useFakeTimers();
  await change('a');
  expect(isAppBusy()).toBe(true);
  // The phone slept: the clock went on and the timers did not.
  vi.setSystemTime(Date.now() + UNDO_HOLD_MS);
  expect(isAppBusy()).toBe(false);
  await change('b');
  expect(isAppBusy()).toBe(true);
  app.data = { ...app.data, recentChange: null };
  await show(createElement(ChangeNotice, { key: 'notice' }));
  expect(isAppBusy()).toBe(false);
});

it('Ongedaan maken under a proposal, until it is undone', async () => {
  const { LadderAddNotice } = await import('../components/goals/ascend/LadderAddNotice');
  const text = { short: '', question: '', dose: '', done: 'Staat erin', undone: 'Weer weg' } as Parameters<typeof LadderAddNotice>[0]['text'];
  const notice = (state: 'done' | 'undone') => show(createElement(LadderAddNotice, { text, state, onAccept: vi.fn(), onDecline: vi.fn(), onUndo: vi.fn() }));
  await notice('done');
  expect(isAppBusy()).toBe(true);
  await notice('undone');
  expect(isAppBusy()).toBe(false);
});

it('a complaint that is filled in, also the second one on the same page', async () => {
  const { BodySpotPage } = await import('../pages/BodySpot');
  const { BODY_SPOTS } = await import('../data/bodySpots');
  app.data = { settings: {}, injuryNotes: [], addInjury: vi.fn(async () => undefined), resolveInjury: vi.fn(), deleteInjury: vi.fn() };
  await show(createElement(MemoryRouter, { initialEntries: [`/lichaam/${BODY_SPOTS[0].id}`] }, createElement(Routes, null, createElement(Route, { path: '/lichaam/:plek', element: createElement(BodySpotPage) }))));
  expect(isAppBusy()).toBe(false);
  for (let i = 0; i < 2; i++) {
    await press('Matig');
    expect(isAppBusy()).toBe(true);
    await press('Melden');
    expect(isAppBusy()).toBe(false);
  }
});

it('an answer on the morning card that is tapped and not saved', async () => {
  const { MorningCard } = await import('../components/body/MorningCard');
  app.data = { settings: {}, sessionLogs: [], plannedSessions: [], templates: [], injuryNotes: [], answeredAdviceIds: new Set(), updateSettings: vi.fn(async () => undefined) };
  await show(createElement(MemoryRouter, null, createElement(MorningCard)));
  expect(isAppBusy()).toBe(false);
  const tired = [...document.querySelectorAll('button[aria-pressed]')][0]?.textContent ?? '';
  await press(tired);
  expect(isAppBusy()).toBe(true);
  await press(tired);
  expect(isAppBusy()).toBe(false);
});
