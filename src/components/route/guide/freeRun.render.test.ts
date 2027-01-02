// @vitest-environment happy-dom
import { act, createElement, StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GuidedState } from '../../../integrations/routeCues';
import type { RunStep } from '../../../engine/running/runSteps';

const phone = vi.hoisted(() => ({ from: 'here' as string, known: false, send: (() => undefined) as (s: unknown) => void, track: vi.fn(), nextStep: vi.fn(), check: vi.fn(), start: vi.fn(), stop: vi.fn(), status: vi.fn(), overLock: vi.fn(), unlock: vi.fn(), openSaver: vi.fn(), change: vi.fn(), goOn: vi.fn(), preview: vi.fn(), logs: vi.fn(), turns: vi.fn(), kept: undefined as unknown[] | undefined }));
vi.mock('../../../integrations/heartStrap', () => ({ heartStrap: () => null }));
vi.mock('../../../state/useAppData', () => ({ useAppData: () => ({ settings: { heartRate: { lthr: 170, maxHr: 190 }, routeStart: phone.from }, sessionLogs: [], templates: [], plannedSessions: [], updateSettings: async () => undefined }) }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {}, sessionLogs: [], templates: [], updateSettings: async () => undefined }) }));
vi.mock('../../../integrations/mapLibre', () => ({ hasWebGL2: () => false, loadMapLibre: vi.fn() }));
vi.mock('../../../integrations/brouter', () => ({ brouterTurns: phone.turns }));
vi.mock('../../../integrations/phoneRoutes', () => ({ phoneCovers: () => phone.known, noWaysHere: () => false }));
vi.mock('../../../integrations/cueSounds', async () => {
  const { CUE_SOUNDS } = await import('../../../engine/route/turns/cueChoice');
  return { cueSounds: async () => Object.fromEntries(CUE_SOUNDS.map((key) => [key, { wav: 'x' }])), cueAudio: async () => ({ wav: 'x' }), longerSounds: () => ({}), stepSounds: () => ({}) };
});
vi.mock('../../../integrations/geolocation', () => ({ requestFineAppLocationPermission: async () => 'granted', appGeolocationOrUndefined: () => undefined }));
vi.mock('../../../integrations/notifications', () => ({ notificationPort: () => ({ requestNotifications: async () => 'granted' }) }));
vi.mock('../../../integrations/routeCues', () => ({ routeCues: () => ({ ...phone, onState: (l: (s: unknown) => void) => { phone.send = l; return () => undefined; } }) }));

const { GuideScreen } = await import('./GuideScreen');
const { RunFreeButton } = await import('./RunFreeButton');
const { runningFree, runningLine } = await import('../../../state/guidedRun');

const M = 1 / 111_195;
// A made-up run, a kilometre north and then 600 m east.
const EAST = M / Math.cos((52 * Math.PI) / 180);
const went = [...Array.from({ length: 101 }, (_, i) => ({ lat: 52 + i * 10 * M, lon: 5 })), ...Array.from({ length: 60 }, (_, i) => ({ lat: 52 + 1000 * M, lon: 5 + (i + 1) * 10 * EAST }))];
const here = went[went.length - 1];
const running = { phase: 'free', found: true, places: went.length, alongM: 1600, goneSec: 640, accuracyM: 5, bearing: 90, speedMps: 2.5, ...here } satisfies GuidedState;
const short = { ok: true, line: { points: [here, { lat: 52, lon: here.lon }, went[0]], hints: [{ at: 1, kind: 'turn', side: 'right', angle: 90 }] } };
const onClose = vi.fn();
let root: Root;

const text = () => document.body.textContent ?? '';
const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === name || b.getAttribute('aria-label') === name);
const tap = (name: string) => act(async () => button(name)!.click());
const send = (s: GuidedState) => act(async () => phone.send(s));
const render = (free: 'new' | 'running' = 'new', kept?: RunStep[]) => act(async () => root.render(createElement(StrictMode, null, createElement(GuideScreen, { loop: [], free, running: undefined, kept, onClose }))));
const SHORT = 'Kortste weg, 1,6 km, 11 minuten';
const CAME = 'Zoals je kwam, 1,6 km, 11 minuten';

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('__RELEASES_URL__', 'https://example.org/releases');
  vi.stubGlobal('__APP_VERSION__', 'test');
  vi.stubGlobal('__BUILD_TIME__', 'test');
  localStorage.clear();
  onClose.mockClear();
  phone.from = 'here';
  phone.known = false;
  phone.turns.mockReset().mockResolvedValue(short);
  phone.track.mockReset().mockImplementation(async (from: number) => went.slice(from));
  phone.check.mockReset().mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: false, freeRun: true, steps: true, newRoute: true });
  phone.start.mockReset().mockResolvedValue(true);
  phone.goOn.mockReset().mockResolvedValue(true);
  phone.stop.mockReset().mockResolvedValue(undefined);
  phone.status.mockReset().mockResolvedValue({ phase: 'waiting' });
  phone.overLock.mockReset().mockResolvedValue(undefined);
  phone.unlock.mockReset().mockResolvedValue(true);
  phone.logs.mockReset().mockResolvedValue([]);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

it('starts without a route and asks nobody for one', async () => {
  await render();
  expect(text()).toContain('Loop zonder route');
  expect(text()).not.toContain('Afslagen');
  await tap('Start');
  expect(phone.start.mock.calls[0][0]).toMatchObject({ free: true, points: [], cues: [] });
  expect(text()).toContain('Zoekt je plek');
  expect(runningFree()).toBeDefined();
  expect(runningLine()).toBeUndefined();
  await send(running);
  expect(text()).toContain('1,2km');
  expect(text()).toContain('Naar je start');
  expect(text()).toContain('Gelopen1,6km');
  expect(text()).toContain('Tijd10:40');
  expect(text()).not.toContain('Nog');
  expect(phone.turns).not.toHaveBeenCalled();
});

it('takes the shortest way home with one tap, behind the lock', async () => {
  await render('running');
  await send(running);
  await tap('Terug');
  expect(phone.turns.mock.calls[0][0]).toEqual([{ lat: here.lat, lon: here.lon }, went[0]]);
  expect(button(CAME)).toBeDefined();
  phone.unlock.mockResolvedValueOnce(false);
  await tap(SHORT);
  expect(phone.goOn).not.toHaveBeenCalled();
  expect(text()).not.toContain('Dat lukte niet');
  await tap(SHORT);
  const sent = phone.goOn.mock.calls[0][0];
  expect(sent.points[0]).toEqual(went[0]);
  expect(sent.points).toHaveLength(went.length + 1 + 3);
  // Your place now is the last one the phone kept, so the jump has no length.
  expect(sent.jumps).toEqual([went.length]);
  expect(sent.cues).toMatchObject([{ key: 'right' }]);
  expect(sent.sameM).toBeCloseTo(1600, -1);
  expect(runningLine()?.points).toHaveLength(went.length + 4);
  // Not "off the route": you still have to turn round, and no other route is asked.
  await send({ ...running, phase: 'off', places: undefined });
  expect(text()).toContain('Terug naar je start');
  expect(text()).toContain('Volg de lijn');
  expect(text()).not.toContain('Van de route');
  expect(phone.turns).toHaveBeenCalledOnce();
  await send({ ...running, phase: 'on', alongM: 2000, nextKey: 'right', nextM: 190, places: undefined });
  expect(text()).toContain('190m');
  expect(text()).toContain('Nog1,2km');
});

it('goes back the way you came without anybody, also when the planner has no answer', async () => {
  phone.turns.mockResolvedValue({ ok: false, reason: 'offline' });
  await render('running');
  await send(running);
  await tap('Terug');
  expect(text()).toContain('De kortste weg is nu niet te vinden.');
  await tap(CAME);
  const sent = phone.goOn.mock.calls[0][0];
  expect(sent.cues).toMatchObject([{ key: 'left' }]);
  expect(sent.points.at(-1)).toEqual(went[0]);
  expect(sent.say).toBe('around');
});

it('never sends your exact place out with Ongeveer, unless the phone itself knows the ways', async () => {
  phone.from = 'approx';
  await render('running');
  await send(running);
  await tap('Terug');
  expect(phone.turns).not.toHaveBeenCalled();
  expect(button(CAME)).toBeDefined();
  await tap('Verder lopen');
  expect(text()).toContain('Gelopen');
  phone.known = true;
  await tap('Terug');
  expect(phone.turns.mock.calls[0][1].mayGoOnline()).toBe(false);
  expect(button(SHORT)).toBeDefined();
});

it('asks the shortest way again when you ran on while you chose', async () => {
  await render('running');
  await send(running);
  await tap('Terug');
  await send({ ...running, lat: here.lat + 80 * M });
  phone.turns.mockResolvedValueOnce({ ok: false, reason: 'busy' });
  await tap(SHORT);
  expect(phone.turns.mock.calls[1][0][0].lat).toBeCloseTo(here.lat + 80 * M, 7);
  expect(phone.goOn).not.toHaveBeenCalled();
  expect(text()).toContain('Dat lukte niet. Tik nog een keer.');
  await tap(SHORT);
  expect(phone.goOn).toHaveBeenCalledOnce();
});

it('has no way home at your start or without a place', async () => {
  await render('running');
  await send({ ...running, ...went[2], alongM: 2400 });
  expect(text()).toContain('Je bent bij je start');
  expect(button('Terug')).toBeUndefined();
  await send({ ...running, phase: 'lost' });
  expect(text()).toContain('Geen gps');
  expect(button('Terug')).toBeUndefined();
});

it('counts a training in one piece down', async () => {
  await render('running', [{ part: 'easy', zone: 2, seconds: 3000 }]);
  await send(running);
  expect(text()).toContain('Training nog39:20');
  await send({ ...running, goneSec: 3100 });
  expect(text()).toContain('Tijd51:40');
});

it('has the button only in an app that can', async () => {
  const show = () => act(async () => root.render(createElement(RunFreeButton, { templateId: 't', beside: 'naast', otherwise: 'Gedaan' })));
  await show();
  expect(button('Loop zonder route')).toBeDefined();
  await act(async () => root.unmount());
  root = createRoot(document.body.appendChild(document.createElement('div')));
  phone.check.mockResolvedValue({});
  await show();
  expect(text()).toBe('Gedaan');
});
