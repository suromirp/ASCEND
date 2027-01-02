// @vitest-environment happy-dom
import { act, createElement, StrictMode, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cumulative } from '../../../engine/route/routeGeometry';
import type { GuidedState } from '../../../integrations/routeCues';
import type { RunStep } from '../../../engine/running/runSteps';

const phone = vi.hoisted(() => ({ nextStep: vi.fn(), from: undefined as string | undefined, send: (() => undefined) as (s: unknown) => void, check: vi.fn(), start: vi.fn(), stop: vi.fn(), status: vi.fn(), overLock: vi.fn(), unlock: vi.fn(), openSaver: vi.fn(), change: vi.fn(), goOn: vi.fn(), preview: vi.fn(), logs: vi.fn(), shareLog: vi.fn(), deleteLog: vi.fn(), place: 'granted', turns: vi.fn(), traced: vi.fn(), paths: vi.fn(), sounds: vi.fn(), rings: vi.fn() }));
const strap = vi.hoisted(() => ({ send: (() => undefined) as (s: unknown) => void, follow: vi.fn(), stop: vi.fn(), there: false }));
const updateSettings = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('../../../integrations/heartStrap', () => ({ heartStrap: () => (strap.there ? { follow: strap.follow } : null) }));
vi.mock('../../../state/useAppData', () => ({ useAppData: () => ({ settings: { heartRate: { lthr: 170, maxHr: 190 }, routeStart: phone.from }, sessionLogs: [], templates: [], plannedSessions: [], updateSettings }) }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {}, sessionLogs: [], templates: [], updateSettings }) }));
vi.mock('../../../integrations/mapLibre', () => ({ hasWebGL2: () => false, loadMapLibre: vi.fn() }));
vi.mock('../../../integrations/brouter', () => ({ brouterTurns: phone.turns }));
vi.mock('../../../integrations/overpass', () => ({ fetchRoundabouts: phone.rings }));
vi.mock('../../../integrations/valhalla', () => ({ valhallaTurns: phone.traced, valhallaPaths: phone.paths }));
// The gate itself, without the second between two requests.
vi.mock('../../../integrations/routing', () => ({ isOffline: () => navigator.onLine === false, routeGate: async (job: () => unknown, skip?: () => unknown) => { const skipped = skip?.(); return skipped === undefined ? job() : skipped; } }));
vi.mock('../../../integrations/cueSounds', () => ({ cueSounds: phone.sounds, cueAudio: async () => ({ wav: 'x' }), longerSounds: () => ({ longer: { say: 'langer' }, aroundLonger: { say: 'keer om, langer' } }), stepSounds: (_: unknown, steps: unknown[]) => Object.fromEntries([...steps, 0].map((_s, i) => [`step${i}`, { say: `stap ${i}` }])) }));
vi.mock('../../../integrations/geolocation', () => ({ requestFineAppLocationPermission: async () => phone.place }));
vi.mock('../../../integrations/notifications', () => ({ notificationPort: () => ({ requestNotifications: async () => 'granted' }) }));
vi.mock('../../../integrations/routeCues', () => ({ routeCues: () => ({ ...phone, onState: (l: (s: unknown) => void) => { phone.send = l; return () => undefined; } }) }));

const { GuideScreen } = await import('./GuideScreen');
const { CUE_SOUNDS, cueLabels } = await import('../../../engine/route/turns/cueChoice');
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
const render = (running?: object, kept?: RunStep[]) => act(async () => root.render(createElement(StrictMode, null, createElement(GuideScreen, { loop, running: running as never, kept, onClose }))));

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('__RELEASES_URL__', 'https://example.org/releases');
  vi.stubGlobal('__APP_VERSION__', 'test');
  vi.stubGlobal('__BUILD_TIME__', 'test');
  localStorage.clear();
  onClose.mockClear();
  strap.there = false;
  strap.stop.mockReset();
  strap.follow.mockReset().mockImplementation((l: (s: unknown) => void) => { strap.send = l; return strap.stop; });
  phone.place = 'granted';
  phone.turns.mockReset().mockResolvedValue({ ok: true, line: { points: loop, hints } });
  phone.traced.mockReset().mockResolvedValue(REFUSED);
  phone.paths.mockReset().mockResolvedValue({ ok: true, found: loop.map(({ lat, lon }, i) => ({ lat, lon, joined: i > 0, choice: false })) });
  phone.check.mockReset().mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true });
  phone.start.mockReset().mockResolvedValue(true);
  phone.stop.mockReset().mockResolvedValue(undefined);
  phone.status.mockReset().mockResolvedValue({ phase: 'waiting' });
  phone.overLock.mockReset().mockResolvedValue(undefined);
  phone.unlock.mockReset().mockResolvedValue(true);
  phone.preview.mockReset().mockResolvedValue(true);
  phone.logs.mockReset().mockResolvedValue([]);
  phone.shareLog.mockReset().mockResolvedValue(undefined);
  phone.deleteLog.mockReset().mockResolvedValue(undefined);
  phone.rings.mockReset().mockResolvedValue([]);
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
  await send({ phase: 'off', found: true, alongM: 0, lat: 52, lon: 5.001, backwards: true, homeM: 118 });
  expect(text()).toContain('Verkeerde kant op');
  expect(text()).toContain('Keer om, 120 m naar je start');
  await send({ phase: 'off', found: true, alongM: 0, lat: 52, lon: 5.001, backwards: true, turned: true, homeM: 80 });
  expect(text()).toContain('Terug naar je startNog 80 m');
  expect(text()).not.toContain('naar de lijn');
  await send({ phase: 'off', found: true, alongM: 380, lat: 52, lon: 5.001, backwards: true });
  expect(text()).toContain('Keer om en volg de lijn');
});

it('starts with the turns kept without roundabouts when the planner fails or the map service is slow', async () => {
  phone.rings.mockResolvedValue(undefined);
  await render();
  expect(text()).toContain('Afslagen1');
  await act(async () => root.unmount());
  root = createRoot(document.body.appendChild(document.createElement('div')));
  phone.turns.mockResolvedValue({ ok: false, reason: 'offline' });
  phone.traced.mockResolvedValue({ ok: false, reason: 'offline' });
  await render();
  expect(text()).toContain('Afslagen1');
  await act(async () => root.unmount());
  root = createRoot(document.body.appendChild(document.createElement('div')));
  phone.rings.mockReturnValue(new Promise(() => undefined));
  vi.useFakeTimers();
  try {
    await render();
    expect(text()).not.toContain('Afslagen1');
    expect(text()).toContain('Rotondes nakijken…');
    expect(button('Start')).toBeUndefined();
    await act(async () => vi.advanceTimersByTimeAsync(6_500));
    expect(text()).toContain('Afslagen1');
  } finally {
    vi.useRealTimers();
  }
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

it('stands above the lock screen only during the run, and asks for the code before it stops', async () => {
  await render();
  expect(phone.overLock).not.toHaveBeenCalled();
  await tap('Start');
  expect(phone.overLock).toHaveBeenLastCalledWith(true);
  phone.unlock.mockResolvedValue(false);
  await tap('Stoppen');
  expect(button('Annuleren')).toBeUndefined();
  phone.unlock.mockResolvedValue(true);
  await tap('Stoppen');
  // Locked again while the question stands there.
  phone.unlock.mockResolvedValue(false);
  await tap('Stoppen');
  expect(phone.stop).not.toHaveBeenCalled();
  await send({ phase: 'done' });
  expect(phone.overLock).toHaveBeenLastCalledWith(false);
});

it('says when you are back at the start, not beside the route', async () => {
  await render({ points: loop, hints });
  const at = { found: true, alongM: 380, nextKey: 'left', nextM: 120, lat: 52, lon: 5, backAtMs: new Date(2026, 11, 27, 15, 42).getTime() } as const;
  await send({ ...at, phase: 'on' });
  expect(text()).toContain('Terug om15:42');
  await send({ ...at, phase: 'off' });
  expect(text()).not.toContain('Terug om');
});

const profile = () => document.querySelector('[role=img]')!.parentElement!.parentElement!.textContent ?? '';
it('says the lowest and highest point and the slope of the climb', async () => {
  const hill = loop.map((p, i) => ({ ...p, ele: i < 8 ? -2 : Math.min(28, -2 + (i - 8) * 4) }));
  await render({ points: hill, hints });
  await send({ phase: 'on', found: true, alongM: 100, nextKey: 'left', nextM: 400, lat: 52, lon: 5 });
  expect(profile()).toMatch(/^[78]%/);
  expect(profile()).toContain('28 m\u22122 m');
  expect(text()).toMatch(/Over 3\d0 m[78]%/);
  await send({ phase: 'on', found: true, alongM: 600, nextKey: 'left', nextM: 100, lat: 52, lon: 5 });
  expect(text()).toContain('Helling8%');
});

it('keeps the band of the ground for a loop without heights', async () => {
  const bare = loop.map(({ lat, lon, surface }) => ({ lat, lon, surface }));
  phone.turns.mockResolvedValue({ ok: true, line: { points: bare, hints } });
  await act(async () => root.render(createElement(GuideScreen, { loop: bare, onClose } as never)));
  expect(document.querySelector('[role=img]')).toBeNull();
  expect(document.body.innerHTML).toContain('--color-ground-paved');
  expect(document.querySelectorAll('.pull-size span')).toHaveLength(1);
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

it('goes on by itself when the network is back', async () => {
  phone.turns.mockResolvedValue({ ok: false, reason: 'offline' });
  await render();
  expect(text()).toContain('Zonder netwerk');
  phone.turns.mockResolvedValue({ ok: true, line: { points: loop, hints } });
  await act(async () => window.dispatchEvent(new Event('online')));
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
  expect(phone.preview).toHaveBeenCalledWith('left', { wav: 'x' }, { vibrate: true, language: 'nl-NL', metres: 20 });
});

const NEW_APP = { place: true, gps: true, notifications: true, earbuds: true, testMode: true, spokenMetres: true };
const RUN = { name: 'ascend-loop-20270101-120000.txt', startedMs: Date.UTC(2027, 0, 1, 12), seconds: 1500, open: false };
const row = (name: string) => act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent?.startsWith(name))!.click());

it('keeps a run only in the test mode, says so while running, and shares it afterwards', async () => {
  phone.check.mockResolvedValue(NEW_APP);
  await render();
  await tap('Start');
  expect(phone.start.mock.calls[0][0].log).toBeUndefined();
  await tap('Stoppen');
  await tap('Stoppen');
  expect(onClose).toHaveBeenCalledOnce();
  act(() => root.unmount());
  onClose.mockClear();
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await render();
  await tap('Testmodus');
  expect(text()).toContain('Niemand ziet hem tot jij hem deelt');
  await tap('Start');
  expect(phone.start.mock.calls[1][0].log).toMatchObject({ app: 'test', kind: 'tone' });
  await send({ phase: 'waiting', log: 'on' });
  expect(text()).toContain('je loop wordt bewaard');
  phone.logs.mockResolvedValue([RUN]);
  await tap('Stoppen');
  await tap('Stoppen');
  expect(onClose).not.toHaveBeenCalled();
  await tap('Deel je testloop');
  expect(phone.shareLog).toHaveBeenCalledWith(RUN.name);
  expect(phone.start).toHaveBeenCalledTimes(2);
});

it('promises to keep the heart rate only when the app can, and gives the zones along', async () => {
  phone.check.mockResolvedValue({ ...NEW_APP, heartLog: true });
  await render();
  await tap('Testmodus');
  expect(text()).toContain('de hartslag van je borstband');
  await tap('Start');
  const { zones } = phone.start.mock.calls[0][0].log as { zones?: number[] };
  expect(zones).toHaveLength(5);
  expect([...zones!].sort((x, y) => x - y)).toEqual(zones);
});

it('waits with sharing until the phone has closed the file', async () => {
  phone.check.mockResolvedValue(NEW_APP);
  await render({ points: loop, hints });
  await send({ phase: 'on', found: true, alongM: 900, log: 'on' });
  phone.logs.mockResolvedValue([{ ...RUN, open: true }]);
  vi.useFakeTimers();
  try {
    await send({ phase: 'done', log: 'on' });
    expect((button('Deel je testloop') as HTMLButtonElement).disabled).toBe(true);
    phone.logs.mockResolvedValue([RUN]);
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect((button('Deel je testloop') as HTMLButtonElement).disabled).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

it('says when the run is not being kept', async () => {
  await render({ points: loop, hints });
  await send({ phase: 'on', found: true, alongM: 100, log: 'failed' });
  expect(text()).toContain('Je loop wordt niet bewaard');
});

it('an app from before the test mode starts as before and says where the new one is', async () => {
  localStorage.setItem('ascend.testMode', 'on');
  await render();
  expect(button('Testmodus')).toBeUndefined();
  expect(text()).toContain('nieuwere versie van de app');
  await tap('Start');
  expect(phone.start.mock.calls[0][0].log).toBeUndefined();
  expect(phone.start).toHaveBeenCalledOnce();
});

it('erases a run only after a question', async () => {
  phone.check.mockResolvedValue(NEW_APP);
  phone.logs.mockResolvedValue([RUN]);
  await render();
  await row('Testloopjes');
  expect(text()).toContain('25 min');
  await act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Wissen')!.click());
  expect(phone.deleteLog).not.toHaveBeenCalled();
  phone.logs.mockResolvedValue([]);
  await tap('Wissen');
  expect(phone.deleteLog).toHaveBeenCalledWith(RUN.name);
  expect(text()).toContain('nog geen testloopjes');
  await tap('Terug');
  expect(button('Start')).toBeDefined();
});

it('leaves no clock running behind the page of the cues', async () => {
  await render();
  await row('Seintje');
  await row('Wat elk seintje betekent');
  const set = vi.spyOn(globalThis, 'setTimeout');
  const cleared = vi.spyOn(globalThis, 'clearTimeout');
  for (const key of CUE_SOUNDS.slice(0, 2)) await tap(cueLabels()[key]);
  await tap('Terug');
  const clocks = set.mock.calls.flatMap(([, ms], i) => (ms === 900 ? [set.mock.results[i].value] : []));
  expect(clocks).toHaveLength(2);
  for (const clock of clocks) expect(cleared).toHaveBeenCalledWith(clock);
  set.mockRestore();
  cleared.mockRestore();
});

it('lets you hear what every cue means, and goes back where you came from', async () => {
  await render();
  await row('Seintje');
  await row('Wat elk seintje betekent');
  expect(text()).toContain('RechtdoorStil');
  for (const key of CUE_SOUNDS) await tap(cueLabels()[key]);
  // Straight across a roundabout has no tone.
  expect(phone.preview.mock.calls.map(([key]) => key)).toEqual(CUE_SOUNDS.filter((key) => key !== 'roundStraight'));
  expect([...document.querySelectorAll('.grid-cols-2 button')]).toHaveLength(CUE_SOUNDS.length);
  await tap('Terug');
  await row('Stem');
  expect(text()).toContain('“Links”');
  phone.preview.mockResolvedValue(false);
  await tap('Luister naar de stem');
  expect(text()).toContain('geen Nederlandse stem');
  await tap('Terug');
  expect(button('Start')).toBeDefined();
});

it('says the metres when the installed app can', async () => {
  phone.check.mockResolvedValue(NEW_APP);
  await render();
  await row('Seintje');
  await row('Stem');
  expect(text()).toContain('“Over 20 meter links”');
});

const FULL_APP = { place: true, gps: true, notifications: true, earbuds: true, testMode: true, spokenMetres: true, changeSound: true };
const HERE = { phase: 'on', found: true, alongM: 380, nextKey: 'left', nextM: 120, lat: 52, lon: 5 } as const;

it('shows your pace now, and only in an app that knows it', async () => {
  await render({ points: loop, hints });
  await send({ ...HERE, speedMps: 2.5 });
  expect(text()).not.toContain('Tempo nu');
  act(() => root.unmount());
  root = createRoot(document.body.appendChild(document.createElement('div')));
  phone.check.mockResolvedValue(FULL_APP);
  await render({ points: loop, hints });
  await send({ ...HERE, speedMps: 2.5, backAtMs: new Date(2026, 11, 27, 15, 42).getTime() });
  expect(text()).toContain('Tempo nu6:40/km');
  // Without a pace to aim for the time back stands beside it, once.
  expect(text().split('Terug om')).toHaveLength(2);
  await send(HERE);
  expect(text()).toContain('Tempo nu…/km');
});

it('changes the sound during the run; silence is only for this run', async () => {
  phone.check.mockResolvedValue(FULL_APP);
  phone.change.mockReset().mockResolvedValue(undefined);
  updateSettings.mockClear();
  await render({ points: loop, hints });
  await send(HERE);
  await tap('Geluid wisselen');
  await tap('Stil');
  expect(phone.change).toHaveBeenLastCalledWith({ sounds: {}, vibrate: false, language: 'nl-NL' });
  expect(updateSettings).not.toHaveBeenCalled();
  expect(phone.preview).not.toHaveBeenCalled();
  expect(button('Stem')).toBeUndefined();
  await tap('Geluid wisselen');
  await tap('Stem');
  expect(phone.change.mock.calls.at(-1)![0]).toMatchObject({ sounds: ALL, vibrate: true });
  expect(updateSettings).toHaveBeenCalledWith({ routeCues: expect.objectContaining({ kind: 'word' }) });
});

it('keeps the sound you had when the new one does not load', async () => {
  phone.check.mockResolvedValue(FULL_APP);
  phone.change.mockReset();
  phone.sounds.mockResolvedValue({});
  updateSettings.mockClear();
  await render({ points: loop, hints });
  await send(HERE);
  await tap('Geluid wisselen');
  await tap('Stem');
  expect(phone.change).not.toHaveBeenCalled();
  expect(updateSettings).not.toHaveBeenCalled();
  expect(text()).toContain('Je houdt het geluid dat je had');
});

it('says before the start and during the run that the phone saves power, with the way to its page', async () => {
  phone.check.mockResolvedValue({ ...FULL_APP, saver: true });
  phone.openSaver.mockReset().mockResolvedValue(undefined);
  await render();
  expect(text()).toContain('Je telefoon staat in de spaarstand');
  await tap('Zet uit');
  expect(phone.openSaver).toHaveBeenCalledOnce();
  phone.check.mockResolvedValue(FULL_APP);
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));
  expect(text()).not.toContain('spaarstand');
  await tap('Start');
  await send({ ...HERE, saver: true });
  expect(text()).toContain('Spaarstand staat aan');
  await send(HERE);
  expect(text()).not.toContain('Spaarstand');
});

it('says which cue you just heard, for half a minute', async () => {
  await render({ points: loop, hints });
  await send({ ...HERE, heardKey: 'lost', heardSec: 12 });
  expect(text()).toContain('Net gehoord: Geen gps');
  await send({ ...HERE, heardKey: 'lost', heardSec: 31 });
  expect(text()).not.toContain('Net gehoord');
});

const BACK = new Date(2026, 11, 27, 15, 42).getTime();
const beat = (s: object) => act(async () => strap.send(s));

it('shows your heart rate from the strap, and never lets the last one stand when it drops out', async () => {
  phone.check.mockResolvedValue(FULL_APP);
  strap.there = true;
  await render();
  // Nobody reads the strap before the run is there.
  expect(strap.follow).not.toHaveBeenCalled();
  await tap('Start');
  await send({ ...HERE, speedMps: 2.5, backAtMs: BACK });
  expect(strap.follow).toHaveBeenCalled();
  expect(text()).not.toContain('Hartslag');
  await beat({ phase: 'on', bpm: 146 });
  expect(text()).toContain('Hartslag146');
  expect(text()).toContain('12345');
  expect(text().split('Terug om')).toHaveLength(2);
  // The turn stays what it was.
  expect(text()).toContain('120m');
  for (const away of [{ phase: 'searching', lost: true }, { phase: 'on' }, { phase: 'bluetooth' }, { phase: 'permission' }, { phase: 'none' }]) {
    await beat({ phase: 'on', bpm: 146 });
    await beat(away);
    expect(text()).toContain('Hartslag--');
    expect(text()).toContain('Tempo nu6:40/km');
    expect(text()).toContain('120m');
  }
  await tap('Stoppen');
  await tap('Stoppen');
  expect(phone.stop).toHaveBeenCalledOnce();
  expect(strap.stop).toHaveBeenCalledTimes(strap.follow.mock.calls.length - 1);
});

it('a strap that fails leaves the run alone', async () => {
  phone.check.mockResolvedValue(FULL_APP);
  strap.there = true;
  strap.follow.mockImplementation(() => { throw new Error('no'); });
  await render();
  await tap('Start');
  expect(phone.start).toHaveBeenCalledOnce();
  await send({ ...HERE, speedMps: 2.5 });
  expect(text()).toContain('Tempo nu6:40/km');
  expect(text()).toContain('120m');
});

it('goes on on another line only when the phone does', async () => {
  const { useGuidedRun } = await import('./useGuidedRun');
  const line = { points: loop, hints } as never;
  const way = { line: { points: [...loop, { lat: 52, lon: 5.01 }], hints: [] }, sameM: 400, way: [], own: [], extraM: 0 } as never as Parameters<ReturnType<typeof useGuidedRun>['goOn']>[0];
  let run!: ReturnType<typeof useGuidedRun>;
  const Probe = () => {
    const now = useGuidedRun(loop, line, true, 'easy');
    useEffect(() => {
      run = now;
    });
    return null;
  };
  await act(async () => root.render(createElement(Probe)));
  const choice = { kind: 'tone', tone: 'marimba', vibrate: true, moment: 'normal' } as const;
  phone.goOn.mockResolvedValue(false);
  await act(async () => void (await run.goOn(way, choice)));
  expect(run.line).toBe(line);
  expect(runningLine()).toBeUndefined();
  phone.goOn.mockResolvedValue(true);
  await act(async () => void (await run.goOn(way, choice)));
  expect(phone.goOn).toHaveBeenLastCalledWith({ points: way.line.points, cues: [], leadSec: 8, sameM: 400 });
  expect(run.line).toBe(way.line);
  expect(runningLine()).toMatchObject({ templateId: 'easy', points: way.line.points });
});

it('off the route a new one comes by itself, with your old route and the start one tap away', async () => {
  phone.check.mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true, otherWay: true, newRoute: true });
  phone.goOn.mockReset().mockResolvedValue(true);
  await render();
  expect(text()).toContain('naar de routeplanner als je van je route raakt');
  await tap('Start');
  await send({ phase: 'on', found: true, alongM: 380, nextKey: 'left', nextM: 120, lat: 52 + 380 * M, lon: 5 });
  phone.turns.mockClear();
  phone.turns.mockImplementation(async ([from, to]: { lat: number; lon: number }[]) => ({ ok: true, line: { points: [from, { lat: to.lat - 60 * M, lon: from.lon }, { lat: to.lat - 60 * M, lon: to.lon }, to], hints: [] } }));
  const off: GuidedState = { phase: 'off', found: true, alongM: 380, lat: 52 + 380 * M, lon: 5.0015, accuracyM: 5, bearing: 0 };
  await send(off);
  expect(phone.turns).toHaveBeenCalledOnce();
  expect(phone.goOn.mock.calls[0][0]).toMatchObject({ sameM: 380, jumps: [expect.any(Number)] });
  expect(text()).toContain('Nieuwe route');
  expect(phone.goOn.mock.calls[0][0].say).toBeUndefined();
  expect(text()).toContain('Volg de lijn');
  expect(button('Naar start')).toBeDefined();
  // Another place while you turn onto it asks nothing more.
  await send({ ...off, lat: 52 + 385 * M });
  expect(phone.turns).toHaveBeenCalledOnce();
  await tap('Oude route');
  expect(phone.goOn.mock.calls[1][0]).toMatchObject({ sameM: 380, points: loop });
  expect(button('Oude route')).toBeUndefined();
  expect(text()).toContain('Van de route');
});

it('an app that cannot go on on another line sends no place and says only the way back', async () => {
  // As the apps from before: they change to another way, but do not know when you are on a new route.
  phone.check.mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true, otherWay: true });
  await render();
  expect(text()).not.toContain('routeplanner');
  await tap('Start');
  phone.turns.mockClear();
  await send({ phase: 'off', found: true, alongM: 380, lat: 52 + 380 * M, lon: 5.0015, accuracyM: 5 });
  expect(phone.turns).not.toHaveBeenCalled();
  expect(text()).toContain('naar de lijn');
});

it('says turn round by the way you run when the new route comes, not when it was asked', async () => {
  phone.check.mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true, otherWay: true, newRoute: true });
  phone.goOn.mockReset().mockResolvedValue(true);
  const off: GuidedState = { phase: 'off', found: true, alongM: 380, lat: 52 + 380 * M, lon: 5.0015, accuracyM: 5 };
  for (const [asked, now, say] of [[0, 180, 'around'], [180, 0, undefined]] as const) {
    await render();
    await tap('Start');
    let answer: () => void = () => undefined;
    phone.turns.mockImplementation(([from, to]: { lat: number; lon: number }[]) => new Promise((done) => { answer = () => done({ ok: true, line: { points: [from, { lat: to.lat - 60 * M, lon: from.lon }, { lat: to.lat - 60 * M, lon: to.lon }, to], hints: [] } }); }));
    await send({ ...off, bearing: asked });
    await send({ ...off, bearing: now });
    await act(async () => answer());
    expect(phone.goOn.mock.calls.at(-1)![0].say).toBe(say);
    act(() => root.unmount());
    root = createRoot(document.body.appendChild(document.createElement('div')));
  }
});

it('with Ongeveer as the start your exact place stays on the phone, also off the route', async () => {
  phone.from = 'approx';
  try {
    phone.check.mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true, otherWay: true, newRoute: true });
    await render();
    expect(text()).not.toContain('routeplanner');
    await tap('Start');
    phone.turns.mockClear();
    await send({ phase: 'off', found: false, alongM: 0, lat: 52 - 600 * M, lon: 5, accuracyM: 5 });
    expect(phone.turns).not.toHaveBeenCalled();
  } finally {
    phone.from = undefined;
  }
});

it('says before the start how often the route goes back the way it came', async () => {
  const { keepFoundTurns } = await import('../../../storage/route/foundTurns');
  keepFoundTurns(loop, { points: loop, hints: [{ at: 10, kind: 'around', angle: 180 }] });
  await render();
  expect(text()).toContain('Op deze route keer je één keer om.');
});

const STEPS: RunStep[] = [
  { part: 'warmup', seconds: 600, zone: 1, free: true },
  { part: 'test', seconds: 240, zone: 3, pace: { fast: 343, slow: 357 }, free: true },
  { part: 'stand', seconds: 60, zone: 1, free: true },
  { part: 'easy', seconds: 1200, zone: 2 },
];
const ON: GuidedState = { phase: 'on', found: true, alongM: 380, nextKey: 'left', nextM: 120, lat: 52, lon: 5, speedMps: 2.857 };

it('gives the phone the clock of the steps with a word for each, and says what you do, how long still and what comes next', async () => {
  phone.check.mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true, changeSound: true, steps: true });
  await render(undefined, STEPS);
  await tap('Start');
  expect(phone.start.mock.calls[0][0]).toMatchObject({ steps: [600, 240, 60, 1200], sounds: { step0: { say: 'stap 0' }, step4: { say: 'stap 4' } } });
  expect(runningLine()?.steps).toEqual(STEPS);
  await send({ ...ON, step: 1, stepLeftSec: 155, stepSec: 85 });
  expect(text()).toContain('Test: gelijk tempo2:35');
  expect(document.querySelector('[aria-label="stap 2 van 4, 2:35"]')).not.toBeNull();
  expect(text()).toContain('5:45 tot 5:55');
  expect(text()).toContain('Straks Rechtop stilstaan1:00');
  await tap('Nu beginnen');
  expect(phone.nextStep).toHaveBeenCalledWith(1);
  await send({ ...ON, step: 3, stepLeftSec: 1050, stepSec: 150 });
  expect(text()).toContain('Rustig lopen17:30');
  expect(text()).toContain('Daarna ben je klaar');
  await send({ ...ON, step: 4 });
  expect(text()).toContain('Je training zit erop');
  expect(button('Klaar')).toBeUndefined();
  expect(button('Stoppen')).toBeDefined();
});

it('an app that keeps no clock gets no steps and shows none', async () => {
  phone.check.mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true, changeSound: true });
  await render(undefined, STEPS);
  await tap('Start');
  expect(phone.start.mock.calls[0][0].steps).toBeUndefined();
  expect(phone.start.mock.calls[0][0].sounds).toEqual(ALL);
  await send(ON);
  expect(text()).not.toContain('Straks');
});

it('one heart rate to steer on with a strap, in an easy piece and not in the test', async () => {
  strap.there = true;
  phone.check.mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true, changeSound: true, steps: true });
  await render(undefined, STEPS);
  await tap('Start');
  await send({ ...ON, step: 3, stepLeftSec: 1050 });
  expect(text()).not.toContain('Mik op');
  await act(async () => strap.send({ phase: 'on', bpm: 148 }));
  // The zones by their number, never the edges of one.
  expect(text()).toMatch(/Hartslag148Mik op1\d\d12345/);
  expect(text()).toContain('Tempo nu5:50/km');
  await send({ ...ON, step: 1, stepLeftSec: 100 });
  expect(text()).not.toContain('Mik op');
  expect(text()).toContain('148');
  // A training in one piece has the same heart rate, also without steps.
  await act(async () => root.unmount());
  root = createRoot(document.body.appendChild(document.createElement('div')));
  await render(undefined, [STEPS[3]]);
  await tap('Start');
  await send(ON);
  await act(async () => strap.send({ phase: 'on', bpm: 148 }));
  expect(text()).toContain('Mik op');
  expect(text()).not.toContain('Straks');
});

it('another sound keeps the words of the steps, and silence is silence there too', async () => {
  phone.check.mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true, changeSound: true, steps: true });
  phone.change.mockReset().mockResolvedValue(undefined);
  await render(undefined, STEPS);
  await tap('Start');
  await send({ ...ON, step: 1, stepLeftSec: 155 });
  await tap('Geluid wisselen');
  await tap('Stem');
  expect(phone.change.mock.calls.at(-1)![0].sounds).toMatchObject({ step1: { say: 'stap 1' }, step4: { say: 'stap 4' } });
  await tap('Geluid wisselen');
  await tap('Stil');
  expect(phone.change.mock.calls.at(-1)![0].sounds).toEqual({});
});

it('a distance ends with your tap, so that button stays beside a new route', async () => {
  phone.check.mockResolvedValue({ place: true, gps: true, notifications: true, earbuds: true, changeSound: true, steps: true });
  await render(undefined, [STEPS[0], { part: 'race', zone: 4, free: true }, { ...STEPS[3], part: 'cooldown' }]);
  await tap('Start');
  expect(phone.start.mock.calls[0][0].steps).toEqual([600, 0, 1200]);
  await send({ ...ON, step: 1, stepSec: 90 });
  expect(text()).toContain('Testloop1:30');
  await tap('Klaar');
  expect(phone.nextStep).toHaveBeenLastCalledWith(1);
});

const HILL: RunStep[] = [
  { part: 'warmup', seconds: 600, zone: 2, free: true },
  { part: 'up', seconds: 60, zone: 4, hill: true, turn: { n: 1, of: 1 } },
  { part: 'down', seconds: 120, zone: 1, free: true, hill: true, turn: { n: 1, of: 1 } },
  { part: 'stride', seconds: 20, zone: 3, free: true, turn: { n: 2, of: 6 } },
  { part: 'race', zone: 4, free: true, meters: 5000 },
];
const HILLS = { place: true, gps: true, notifications: true, earbuds: true, changeSound: true, steps: true, hills: true };

it('on a hill it says up and down, which time and the zone, and the button ends the climb at the top', async () => {
  strap.there = true;
  phone.check.mockResolvedValue(HILLS);
  await render(undefined, HILL);
  await tap('Start');
  expect(phone.start.mock.calls[0][0].hills).toEqual([false, true, true, false, false]);
  await send({ ...ON, step: 1, stepLeftSec: 20, stepSec: 40 });
  expect(text()).toContain('Hard bergop1 van 10:20');
  expect(text()).toContain('Mik opZone 4');
  expect(text()).toContain('Straks Naar beneden2:00 · wandelen mag');
  // The next turn of the route is for after the hill, unless you run up to it.
  expect(text()).toContain('Blijf op je heuvel');
  await send({ ...ON, nextM: 40, step: 1, stepLeftSec: 20 });
  expect(text()).not.toContain('Blijf op je heuvel');
  await act(async () => strap.send({ phase: 'on', bpm: 166 }));
  expect(text()).toContain('166');
  expect(text()).not.toContain('Mik op');
  await tap('Ik ben boven');
  expect(phone.nextStep).toHaveBeenLastCalledWith(1);
  await send({ ...ON, step: 2, stepLeftSec: 85 });
  expect(text()).toContain('Naar beneden1 van 11:25');
  expect(button('Nu beginnen')).toBeDefined();
  await send({ ...ON, step: 0, stepLeftSec: 85 });
  expect(text()).not.toContain('Blijf op je heuvel');
});

it('a stride is run by feel, without a heart rate beside it', async () => {
  strap.there = true;
  phone.check.mockResolvedValue(HILLS);
  await render(undefined, HILL);
  await tap('Start');
  await act(async () => strap.send({ phase: 'on', bpm: 154 }));
  await send({ ...ON, step: 3, stepLeftSec: 12 });
  expect(text()).toContain('Versnelling2 van 60:12');
  expect(text()).toContain('Op gevoelSoepel snel');
  expect(text()).not.toContain('154');
  expect(text()).not.toContain('Mik op');
});

it('a test over a distance counts down what is left of it, when the phone says how far you came', async () => {
  phone.check.mockResolvedValue(HILLS);
  await render(undefined, HILL);
  await tap('Start');
  await send({ ...ON, step: 4, stepSec: 600, stepM: 1840 });
  expect(text()).toContain('Testloopnog 3,2 km10:00');
  await send({ ...ON, step: 4, stepSec: 600 });
  expect(text()).toContain('Testloop10:00');
});

it('an app that cannot follow you on a hill gets no word of it', async () => {
  phone.check.mockResolvedValue({ ...HILLS, hills: false });
  await render(undefined, HILL);
  await tap('Start');
  expect(phone.start.mock.calls[0][0].hills).toBeUndefined();
  await send({ ...ON, step: 1, stepLeftSec: 20 });
  expect(text()).toContain('Hard bergop');
  expect(text()).not.toContain('Blijf op je heuvel');
});

it('says aloud that the new route is a long way round, and only in an app that keeps that apart from the turns', async () => {
  const { useGuidedRun } = await import('./useGuidedRun');
  const choice = { kind: 'tone', tone: 'marimba', vibrate: true, moment: 'normal' } as const;
  // Leaves the line at 400 m and begins there, going back south.
  const back = [...loop.slice(0, 9), ...[0, 1, 2, 3].map((i) => ({ lat: 52 + (400 - i * 20) * M, lon: 5.001 }))];
  const way = { line: { points: back, hints: [], jumps: [{ fromM: 400, toM: cumulative(back)[9] }] }, sameM: 400, longM: 1234 };
  for (const [saysLonger, bearing, said] of [[true, 180, 'longer'], [true, 0, 'aroundLonger'], [false, 0, 'around'], [false, 180, undefined]] as const) {
    phone.check.mockResolvedValue({ ...FULL_APP, saysLonger });
    phone.goOn.mockReset().mockResolvedValue(true);
    phone.start.mockClear();
    let run!: ReturnType<typeof useGuidedRun>;
    const Probe = () => {
      const now = useGuidedRun(loop, undefined, true, 'easy');
      useEffect(() => {
        run = now;
      });
      return null;
    };
    await act(async () => root.render(createElement(Probe, { key: `${saysLonger}${bearing}` })));
    await act(async () => run.start(choice, false, undefined));
    expect('longer' in phone.start.mock.calls[0][0].sounds).toBe(saysLonger);
    await send({ ...HERE, bearing });
    await act(async () => void (await run.goOn(way, choice)));
    expect(phone.goOn.mock.calls[0][0].say).toBe(said);
    expect(phone.goOn.mock.calls[0][0].sayM).toBe(saysLonger ? 1250 : undefined);
    if (bearing !== 0) continue;
    // Turning back says how far your route is, also when that is a long way.
    await act(async () => void (await run.goOn({ ...way, sameM: 400, backM: 210 }, choice)));
    expect(phone.goOn.mock.calls[1][0]).toMatchObject(saysLonger ? { say: 'aroundBack', sayM: 200 } : { say: 'around' });
  }
});
