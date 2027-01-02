// @vitest-environment happy-dom
// The map after a search: what a tap asks for, and what keeping the spot does when storage is slow or fails. Made-up places.
import { act, createElement, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoutePoint } from '../../../models/route';
import type { FoundPlace } from '../../../engine/route/placeSearch';
import { startSpotText as text } from '../../../text/startSpot';
import { routeStartText } from '../../../text/routeStart';

const fake = vi.hoisted(() => ({
  settings: {} as Record<string, unknown>,
  map: undefined as undefined | { center?: { lat: number; lon: number; zoom?: number }; pinPick: { onPin: (p: { lat: number; lon: number }) => void } },
  streetAt: vi.fn(),
  savePlace: vi.fn(),
  removePlace: vi.fn(),
  saveHome: vi.fn(),
}));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: fake.settings, updateSettings: async () => undefined }) }));
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../RouteMap', () => ({ RouteMap: (props: typeof fake.map) => { fake.map = props; return null; } }));
vi.mock('../../../integrations/pdok', () => ({ streetAt: fake.streetAt }));
vi.mock('../../../storage/route/places', () => ({ savePlace: fake.savePlace, removePlace: fake.removePlace }));
vi.mock('../../../storage/route/routeStart', () => ({ saveRouteStartPoint: fake.saveHome }));
const { SpotScreen } = await import('./SpotScreen');

const address: FoundPlace = { name: 'Bergweg 1', lat: 52, lon: 5, kind: 'address', region: '1234 AB Fopdorp' };
const TAP: RoutePoint = { lat: 52.0008, lon: 5 };

async function mount(over: Partial<Parameters<typeof SpotScreen>[0]> = {}) {
  const box = document.createElement('div');
  document.body.append(box);
  const root = createRoot(box);
  const onStart = vi.fn();
  const onClose = vi.fn();
  await act(async () => root.render(createElement(SpotScreen, { address, places: [], onStart, onClose, ...over })));
  const press = (name: string) => act(async () => {
    const b = [...box.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') ?? x.textContent) === name);
    if (!b) throw new Error(`no button ${name}`);
    b.click();
  });
  return { box, onStart, onClose, press, pin: (p: RoutePoint) => act(async () => fake.map?.pinPick.onPin(p)), done: () => act(async () => root.unmount()) };
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  fake.settings = {};
  fake.streetAt.mockReset().mockResolvedValue({ name: 'Dalstraat', lat: 52, lon: 5, kind: 'street', region: 'Fopdorp' });
  fake.savePlace.mockReset().mockResolvedValue(true);
  fake.removePlace.mockReset().mockResolvedValue(true);
  fake.saveHome.mockReset().mockResolvedValue(true);
});
afterEach(() => vi.useRealTimers());

describe('the name of a tapped spot', () => {
  it('is its street, and the start is the tap, not the address', async () => {
    const x = await mount();
    await x.pin(TAP);
    expect(x.box.querySelector('h2')?.textContent).toBe('Dalstraat');
    await x.press(text.start);
    expect(x.onStart).toHaveBeenCalledWith(expect.objectContaining({ name: 'Dalstraat', ...TAP, exact: true }));
    await x.done();
  });
  it('with Ongeveer, or abroad, no point is sent', async () => {
    fake.settings = { routeStart: 'approx' };
    const x = await mount();
    await x.pin(TAP);
    await x.done();
    fake.settings = {};
    const y = await mount();
    await y.pin({ lat: 51.22, lon: 4.4 });
    expect(fake.streetAt).not.toHaveBeenCalled();
    expect(y.box.querySelector('h2')?.textContent).toBe(text.point);
    await y.done();
  });
  it('an answer after three seconds is stopped and nothing waits for it', async () => {
    vi.useFakeTimers();
    fake.streetAt.mockImplementation(() => new Promise(() => undefined));
    const x = await mount();
    await x.pin(TAP);
    const { signal } = fake.streetAt.mock.calls[0][1] as { signal: AbortSignal };
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(signal.aborted).toBe(true);
    await x.press(text.start);
    expect(x.onStart).toHaveBeenCalled();
    await x.done();
  });
});

describe('keeping the spot', () => {
  it('a failed save says so, and the second try is the same place', async () => {
    fake.savePlace.mockResolvedValueOnce(false);
    const x = await mount();
    await x.press(text.keep);
    await x.press(text.saveAndStart);
    expect(x.box.textContent).toContain(text.failed);
    expect(x.onStart).not.toHaveBeenCalled();
    await x.press(text.saveAndStart);
    const [first, second] = fake.savePlace.mock.calls.map(([p]) => p as { id: string; name: string });
    expect(second).toEqual(first);
    expect(x.onStart).toHaveBeenCalledWith(expect.anything(), { kept: expect.objectContaining({ name: text.work, address: 'Bergweg 1, Fopdorp' }) });
    await x.done();
  });
  it('a save that hangs ends after five seconds', async () => {
    vi.useFakeTimers();
    fake.savePlace.mockImplementation(() => new Promise(() => undefined));
    const x = await mount();
    await x.press(text.keep);
    await x.press(text.saveAndStart);
    expect(x.box.textContent).toContain(text.saving);
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(x.box.textContent).toContain(text.failed);
    await x.done();
  });
  it('Thuis goes through its own way in, with its address', async () => {
    const x = await mount();
    await x.press(text.keep);
    await x.press(text.home);
    await x.press(text.saveAndStart);
    expect(fake.saveHome).toHaveBeenCalledWith({ lat: 52, lon: 5 }, 'map', 'Bergweg 1, Fopdorp');
    expect(fake.savePlace).not.toHaveBeenCalled();
    await x.done();
  });
  it('Thuis after a save of Werk that did not answer leaves no Werk behind', async () => {
    fake.savePlace.mockResolvedValueOnce(false);
    const x = await mount();
    await x.press(text.keep);
    await x.press(text.saveAndStart);
    await x.press(text.home);
    await x.press(text.saveAndStart);
    expect(fake.removePlace).toHaveBeenCalledWith((fake.savePlace.mock.calls[0][0] as { id: string }).id);
    await x.done();
  });
  it('back from the name goes to the spot you tapped, not out of the map', async () => {
    const x = await mount();
    await x.pin(TAP);
    await x.press(text.keep);
    await x.press(routeStartText.back);
    expect(x.onClose).not.toHaveBeenCalled();
    expect(x.box.querySelector('h2')?.textContent).toBe('Dalstraat');
    await x.done();
  });
});

describe('where the map opens without an address', () => {
  const work = { id: 'w', name: 'Werk', lat: 52.12345, lon: 5.12345, source: 'map' as const, createdAt: '2026-11-01' };
  it('around a place you kept, never on its door; else the whole country', async () => {
    const x = await mount({ address: undefined, places: [work] });
    expect(fake.map?.center).toEqual({ lat: 52.123, lon: 5.123 });
    await x.done();
    const y = await mount({ address: undefined });
    expect(fake.map?.center?.zoom).toBeLessThan(8);
    await y.done();
  });
});
