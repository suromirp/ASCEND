// @vitest-environment happy-dom
import { act, createElement, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GuidedState } from '../../../integrations/routeCues';

const phone = vi.hoisted(() => ({ send: (() => undefined) as (s: unknown) => void, check: vi.fn(), start: vi.fn(), stop: vi.fn(), status: vi.fn(), preview: vi.fn(), place: 'granted', turns: vi.fn(), traced: vi.fn(), paths: vi.fn(), sounds: vi.fn() }));
const updateSettings = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('../../../state/useAppData', () => ({ useAppData: () => ({ settings: {}, updateSettings }) }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {}, updateSettings }) }));
vi.mock('../../../integrations/mapLibre', () => ({ hasWebGL2: () => false, loadMapLibre: vi.fn() }));
vi.mock('../../../integrations/brouter', () => ({ brouterTurns: phone.turns }));
vi.mock('../../../integrations/valhalla', () => ({ valhallaTurns: phone.traced, valhallaPaths: phone.paths }));
// The gate itself, without the second between two requests.
vi.mock('../../../integrations/routing', () => ({ routeGate: async (job: () => unknown, skip?: () => unknown) => { const skipped = skip?.(); return skipped === undefined ? job() : skipped; } }));
vi.mock('../../../integrations/cueSounds', () => ({ cueSounds: phone.sounds, cueAudio: async () => ({ wav: 'x' }) }));
vi.mock('../../../integrations/geolocation', () => ({ requestFineAppLocationPermission: async () => phone.place }));
vi.mock('../../../integrations/notifications', () => ({ notificationPort: () => ({ requestNotifications: async () => 'granted' }) }));
vi.mock('../../../integrations/routeCues', () => ({ routeCues: () => ({ ...phone, onState: (l: (s: unknown) => void) => { phone.send = l; return () => undefined; } }) }));

const { GuideScreen } = await import('./GuideScreen');
const { CUE_SOUNDS } = await import('../../../engine/route/turns/cueChoice');
const { runningLine } = await import('../../../state/guidedRun');

const M = 1 / 111_195;
const loop = Array.from({ length: 21 }, (_, i) => ({ lat: 52 + i * 50 * M, lon: 5, ele: 10 + i, surface: 'paved' as const }));
const REFUSED = { ok: false, reason: 'busy' };
const hints = [{ at: 10, kind: 'turn', side: 'left', angle: -90 }];
const onClose = vi.fn();
const ALL = Object.fromEntries(CUE_SOUNDS.map((key) => [key, { wav: 'x' }]));
let root: Root;

const text = () => document.body.textContent ?? '';
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === name || b.getAttribute('aria-label') === name);
const tap = (name: string) => act(async () => button(name)!.click());
const send = (s: GuidedState) => act(async () => phone.send(s));
const render = (running?: object) => act(async () => root.render(createElement(StrictMode, null, createElement(GuideScreen, { loop, running: running as never, onClose }))));

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  onClose.mockClear();
  phone.place = 'granted';
  phone.turns.mockReset().mockResolvedValue({ ok: true, line: { points: loop, hints } });
  phone.traced.mockReset().mockResolvedValue(REFUSED);
  phone.paths.mockReset().mockResolvedValue({ ok: true, found: loop.map(({ lat, lon }, i) => ({ lat, lon, joined: i > 0, choice: false })) });
  phone.check.mockReset().mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true });
  phone.start.mockReset().mockResolvedValue(true);
  phone.stop.mockReset().mockResolvedValue(undefined);
  phone.status.mockReset().mockResolvedValue({ phase: 'waiting' });
  phone.sounds.mockReset().mockResolvedValue(ALL);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

it('starts with the turns of the loop and shows the next one', async () => {
  await render();
  expect(text()).toContain('Afslagen1');
  await tap('Start');
  expect(phone.start.mock.calls[0][0]).toMatchObject({ cues: [{ key: 'left' }], vibrate: true, leadSec: 8 });
  expect(text()).toContain('Zoekt je plek');
  expect(runningLine()?.points).toHaveLength(21);
  await send({ phase: 'on', found: true, alongM: 380, nextKey: 'left', nextM: 120, lat: 52, lon: 5 });
  expect(text()).toContain('120m');
  expect(text()).toContain('Links');
  await send({ phase: 'off', found: true, alongM: 380, lat: 52 + 380 * M, lon: 5.001 });
  expect(text()).toContain('Van de route');
  expect(text()).toContain('70 m naar de lijn');
});

it('stops only after a second tap, and forgets the line', async () => {
  await render();
  await tap('Start');
  await tap('Stoppen');
  expect(phone.stop).not.toHaveBeenCalled();
  await tap('Annuleren');
  await tap('Stoppen');
  await tap('Stoppen');
  expect(phone.stop).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalledOnce();
  expect(runningLine()).toBeUndefined();
});

it('ends at the finish', async () => {
  await render({ points: loop, hints });
  await send({ phase: 'done' });
  expect(text()).toContain('Je bent er');
});

it('ends when it is stopped from the notification', async () => {
  await render({ points: loop, hints });
  await send({ phase: 'none' });
  expect(text()).toContain('Seintjes gestopt');
});

it('stays open and says so when the phone does not stop', async () => {
  await render();
  await tap('Start');
  phone.stop.mockRejectedValue(new Error('no'));
  await tap('Stoppen');
  await tap('Stoppen');
  expect(onClose).not.toHaveBeenCalled();
  expect(text()).toContain('Stoppen lukte niet');
  expect(runningLine()).toBeDefined();
});

it('does not start without every sound', async () => {
  phone.sounds.mockResolvedValue({ left: {} });
  await render();
  await tap('Start');
  expect(phone.start).not.toHaveBeenCalled();
  expect(text()).toContain('Het geluid laadt niet');
});

it('says what is missing and does not start', async () => {
  phone.place = 'approximate';
  await render();
  await tap('Start');
  expect(text()).toContain('precieze locatie');
  phone.place = 'granted';
  phone.check.mockResolvedValue({ place: true, gps: false, notifications: true, earbuds: true });
  await tap('Start');
  expect(text()).toContain('locatie van je telefoon staat uit');
  expect(phone.start).not.toHaveBeenCalled();
});

it('without turns there is no start, only another try', async () => {
  const none = { ok: false, reason: 'none' };
  phone.turns.mockResolvedValue(none);
  phone.traced.mockResolvedValue(none);
  await render();
  expect(button('Start')).toBeUndefined();
  phone.turns.mockResolvedValue({ ok: true, line: { points: loop, hints } });
  await tap('Opnieuw proberen');
  expect(button('Start')).toBeDefined();
});

it('starts with the turns of the second source when the first is busy', async () => {
  phone.turns.mockResolvedValue(REFUSED);
  phone.traced.mockResolvedValue({ ok: true, found: [{ lat: loop[10].lat, lon: 5, kind: 'keep', side: 'left', angle: -20, heading: 0, lengthM: 0, part: 0, partM: 500 }] });
  await render();
  expect(text()).toContain('Afslagen1');
  expect(button('Start')).toBeDefined();
});

it('tries again by itself when both are busy, says so, and then says what helps', async () => {
  vi.useFakeTimers();
  try {
    phone.turns.mockResolvedValue(REFUSED);
    await render();
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    expect(text()).toContain('probeert het zo nog eens');
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(text()).toContain('Wacht een paar minuten');
    expect(button('Opnieuw proberen')).toBeDefined();
  } finally {
    vi.useRealTimers();
  }
});

it('asks nothing more once the screen is closed during the wait', async () => {
  vi.useFakeTimers();
  try {
    phone.turns.mockResolvedValue(REFUSED);
    await render();
    await act(() => vi.advanceTimersByTimeAsync(1_000));
    const asked = phone.turns.mock.calls.length;
    act(() => root.unmount());
    root = createRoot(document.body.appendChild(document.createElement('div')));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(phone.turns).toHaveBeenCalledTimes(asked);
  } finally {
    vi.useRealTimers();
  }
});

it('asks no route planner for a route it knows', async () => {
  await render();
  act(() => root.unmount());
  root = createRoot(document.body.appendChild(document.createElement('div')));
  phone.turns.mockClear();
  await render();
  expect(button('Start')).toBeDefined();
  expect(phone.turns).not.toHaveBeenCalled();
});

it('keeps a chosen tone', async () => {
  await render();
  await act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent?.startsWith('Seintje'))!.click());
  await tap('Lage trom');
  expect(updateSettings).toHaveBeenCalledWith({ routeCues: { kind: 'tone', tone: 'lage-trom', vibrate: true, moment: 'normal' } });
  await tap('Luister naar Diep hout');
  expect(phone.preview).toHaveBeenCalledWith('left', { wav: 'x' }, { vibrate: true, language: 'nl-NL' });
});
