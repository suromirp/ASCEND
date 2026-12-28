import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const start = vi.fn();
const stop = vi.fn();
const room = vi.fn();
let shell: { roomForSound?: () => Promise<boolean> };
let context: { state: string };
let clock = 0;
let visibility = 'visible';
let leave: (() => void) | undefined;
let stored: Record<string, string>;

vi.mock('../integrations/deviceShell', () => ({ deviceShell: () => shell }));
vi.mock('./sound', () => ({ getAudioContext: () => context }));

const node = () => ({ connect: vi.fn(), gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() }, start, stop });

// A fresh module per test: it remembers that it has sounded.
const open = async () => (await import('./openingSound')).playOpeningSound();

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  clock = 0;
  visibility = 'visible';
  leave = undefined;
  stored = { 'ascend.openingSound': 'on' };
  room.mockResolvedValue(true);
  shell = { roomForSound: room };
  context = { state: 'running', currentTime: 0, destination: {}, createBufferSource: node, createGain: node, decodeAudioData: async () => ({}), resume: async () => undefined } as never;
  vi.stubGlobal('performance', { now: () => clock });
  vi.stubGlobal('localStorage', { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => void (stored[k] = v) });
  vi.stubGlobal('document', { get visibilityState() { return visibility; }, addEventListener: (_: string, fn: () => void) => { leave = fn; }, removeEventListener: vi.fn() });
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
});
afterEach(() => vi.unstubAllGlobals());

describe('the sound of the opening screen', () => {
  it('sounds with the logo in the Android app, once per page load', async () => {
    const { playOpeningSound } = await import('./openingSound');
    expect(await playOpeningSound()).toBe('played');
    expect(await playOpeningSound()).toBe('silent');
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('never sounds in a browser, and downloads nothing there', async () => {
    shell = {};
    expect(await open()).toBe('silent');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks before it opens the sound, so ASCEND never takes itself for music', async () => {
    const order: string[] = [];
    room.mockImplementation(async () => (order.push('asked'), true));
    const real = context;
    context = new Proxy(real, { get: (t, k) => (order.push('sound'), Reflect.get(t, k)) });
    await open();
    expect(order[0]).toBe('asked');
  });

  it('skips what the logo has already done', async () => {
    room.mockImplementation(async () => ((clock = 250), true));
    expect(await open()).toBe('played');
    expect(start).toHaveBeenCalledWith(0, 0.25);
  });

  it.each([
    ['the start takes too long', () => room.mockImplementation(async () => ((clock = 1001), true))],
    ['the phone is silent or plays music', () => room.mockResolvedValue(false)],
    ['the app is no longer in view', () => { visibility = 'hidden'; }],
    ['the sound may not start', () => { context.state = 'suspended'; }],
    ['the setting is off', () => { stored['ascend.openingSound'] = 'off'; }],
    ['the setting is not known yet', () => { stored = {}; }],
    ['the file is missing', () => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })))],
  ])('stays silent when %s', async (_, prepare) => {
    prepare();
    expect(await open()).toBe('silent');
    expect(start).not.toHaveBeenCalled();
  });

  it('stops when you leave the app', async () => {
    await open();
    visibility = 'hidden';
    leave?.();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('keeps the setting for the next opening', async () => {
    const { rememberOpeningSound } = await import('./openingSound');
    rememberOpeningSound(false);
    expect(stored['ascend.openingSound']).toBe('off');
  });
});
