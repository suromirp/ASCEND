import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DUCK_MAX_MS, REST_SOUNDS, restCueDuckMs, type RestSound } from '../engine/settings/restSounds';
import { setDeviceShell } from '../integrations/deviceShell';
import { LIMITER, LOAD_LIMIT_MS, playRestBell, setRestBellDeps, VOICES } from './restBell';

// A made-up AudioContext: it counts what is created and remembers every step of every gain.
type Call = [string, ...number[]];
class FakeParam {
  value = 0;
  calls: Call[] = [];
  setValueAtTime(v: number, t: number) { this.calls.push(['set', v, t]); this.value = v; }
  linearRampToValueAtTime(v: number, t: number) { this.calls.push(['lin', v, t]); }
  exponentialRampToValueAtTime(v: number, t: number) { this.calls.push(['exp', v, t]); }
  cancelScheduledValues(t: number) { this.calls.push(['cancel', t]); }
}
class FakeNode {
  kind: string;
  constructor(kind: string) {
    this.kind = kind;
  }
  connected: unknown[] = [];
  connect(n: unknown) { this.connected.push(n); return n; }
}
function fakeContext(state: AudioContextState = 'running', resumes = true) {
  const made: FakeNode[] = [];
  const node = <T extends object>(kind: string, extra: T) => {
    const n = Object.assign(new FakeNode(kind), extra);
    made.push(n);
    return n;
  };
  const ctx = {
    state,
    currentTime: 1,
    sampleRate: 8000,
    destination: new FakeNode('destination'),
    resume: vi.fn(() => {
      if (resumes) ctx.state = 'running';
      return resumes ? Promise.resolve() : new Promise<void>(() => undefined);
    }),
    createGain: () => node('gain', { gain: new FakeParam() }),
    createOscillator: () => node('osc', { type: 'sine', frequency: new FakeParam(), detune: new FakeParam(), start: vi.fn(), stop: vi.fn() }),
    createBiquadFilter: () => node('filter', { type: 'lowpass', frequency: new FakeParam(), Q: new FakeParam() }),
    createBufferSource: () => node('source', { buffer: null as unknown, playbackRate: new FakeParam(), start: vi.fn() }),
    createConvolver: () => node('convolver', { buffer: null as unknown }),
    createDynamicsCompressor: () => node('compressor', { threshold: new FakeParam(), knee: new FakeParam(), ratio: new FakeParam(), attack: new FakeParam(), release: new FakeParam() }),
    createBuffer: (_c: number, length: number) => ({ length, duration: length / 8000, getChannelData: () => new Float32Array(length) }),
    decodeAudioData: vi.fn(async () => ({ duration: 1.5, length: 12000 })),
  };
  return { ctx, made, of: (kind: string) => made.filter((n) => n.kind === kind) as (FakeNode & Record<string, never>)[] };
}

type Fake = ReturnType<typeof fakeContext>;
const use = (f: Fake, extra: Parameters<typeof setRestBellDeps>[0] = {}) =>
  setRestBellDeps({ context: () => f.ctx as unknown as AudioContext, files: {}, ...extra });
const gains = (f: Fake) => f.of('gain').map((g) => (g as unknown as { gain: FakeParam }).gain);

beforeEach(() => setDeviceShell({ vibrate: () => undefined, holdScreen: () => () => undefined }));
afterEach(() => {
  setRestBellDeps(undefined);
  setDeviceShell(undefined);
  vi.useRealTimers();
});

describe('the rest bell: every sound', () => {
  it.each([...REST_SOUNDS])('%s sounds, with a soft attack from zero (no click)', async (sound: RestSound) => {
    const f = fakeContext();
    use(f);
    await expect(playRestBell(sound)).resolves.toBe('played');
    const envelopes = gains(f).filter((g) => g.calls.length > 0 && g.calls[0][0] === 'set');
    expect(envelopes.length).toBeGreaterThan(0);
    for (const g of envelopes) {
      // Starts at zero, and the first step up takes at least 2 ms.
      expect(g.calls[0][1]).toBe(0);
      const up = g.calls.find((c) => c[0] === 'lin');
      if (up) expect(up[2] - g.calls[0][2]).toBeGreaterThanOrEqual(0.002 - 1e-9);
    }
    expect(f.of('osc').length + f.of('source').length).toBeGreaterThan(0);
  });

  it('a next exercise plays the sound twice, the tick beforehand is short and without reverb', async () => {
    const a = fakeContext();
    use(a);
    await playRestBell('templebell', { cue: 'set' });
    const once = a.of('osc').length;
    const b = fakeContext();
    use(b);
    await playRestBell('templebell', { cue: 'exercise' });
    expect(b.of('osc').length).toBeGreaterThan(once);
    const c = fakeContext();
    use(c);
    await playRestBell('templebell', { cue: 'pre' });
    expect(c.of('convolver')).toHaveLength(0);
  });
});

describe('volume and peak limit', () => {
  it('one limiter per AudioContext, also when Luister sounds while a rest is running', async () => {
    const f = fakeContext();
    use(f);
    await playRestBell('clearbell', { cue: 'set' });
    await playRestBell('vikinghorn', { preview: true, volume: 'clear' });
    await playRestBell('lyre', { preview: true });
    const limiters = f.of('compressor');
    expect(limiters).toHaveLength(1);
    const l = limiters[0] as unknown as { threshold: FakeParam; ratio: FakeParam; attack: FakeParam; connected: unknown[] };
    expect(l.threshold.value).toBe(LIMITER.threshold);
    expect(l.ratio.value).toBe(LIMITER.ratio);
    expect(l.connected).toEqual([f.ctx.destination]);
  });

  it('a new Luister softly turns off the previous one, never the bell of the rest', async () => {
    const f = fakeContext();
    use(f);
    await playRestBell('clearbell', { cue: 'set' });
    const restBus = gains(f).find((g) => g.value === 0.6)!;
    await playRestBell('vikinghorn', { preview: true });
    const firstPreview = gains(f).filter((g) => g.value === 0.6)[1];
    await playRestBell('lyre', { preview: true });
    expect(firstPreview.calls.some((c) => c[0] === 'cancel')).toBe(true);
    expect(firstPreview.calls.at(-1)).toEqual(['lin', 0, expect.any(Number)]);
    expect(restBus.calls.some((c) => c[0] === 'cancel')).toBe(false);
  });

  it('Zacht, Normaal and Duidelijk are three steps up', async () => {
    const levels: number[] = [];
    for (const volume of ['soft', 'normal', 'clear'] as const) {
      const f = fakeContext();
      use(f);
      await playRestBell('clearbell', { volume });
      // The bus is the first gain that connects straight to the limiter.
      const limiter = f.of('compressor')[0];
      const bus = f.of('gain').find((g) => g.connected.includes(limiter)) as unknown as { gain: FakeParam };
      levels.push(bus.gain.value);
    }
    expect(levels[0]).toBeLessThan(levels[1]);
    expect(levels[1]).toBeLessThan(levels[2]);
  });
});

describe('if it cannot: never silence without a notice', () => {
  it('no AudioContext: blocked', async () => {
    setRestBellDeps({ context: () => null, files: {} });
    await expect(playRestBell('clearbell')).resolves.toBe('blocked');
  });

  it('an AudioContext that will not start: blocked within the limit, nothing made', async () => {
    vi.useFakeTimers();
    const f = fakeContext('suspended', false);
    use(f);
    const p = playRestBell('clearbell');
    await vi.advanceTimersByTimeAsync(1000);
    await expect(p).resolves.toBe('blocked');
    expect(f.of('osc')).toHaveLength(0);
  });

  it('an AudioContext that starts after a tap: just play', async () => {
    const f = fakeContext('suspended', true);
    use(f);
    await expect(playRestBell('clearbell')).resolves.toBe('played');
    expect(f.ctx.resume).toHaveBeenCalled();
  });

  it('a recording that does not load (offline, first time): the clear bell, and that is reported', async () => {
    const f = fakeContext();
    use(f, { files: { vikinghorn: 'sounds/vikinghoorn.mp3' }, load: () => Promise.reject(new Error('offline')) });
    await expect(playRestBell('vikinghorn')).resolves.toBe('fallback');
    expect(f.of('osc').length).toBeGreaterThan(0);
    expect(f.of('source').filter((s) => (s as unknown as { buffer: { duration?: number } }).buffer?.duration === 1.5)).toHaveLength(0);
  });

  it('a recording that loads too slowly: after the limit the clear bell', async () => {
    vi.useFakeTimers();
    const f = fakeContext();
    use(f, { files: { cornu: 'sounds/cornu.mp3' }, load: () => new Promise<ArrayBuffer>(() => undefined) });
    const p = playRestBell('cornu');
    await vi.advanceTimersByTimeAsync(LOAD_LIMIT_MS + 10);
    await expect(p).resolves.toBe('fallback');
  });

  it('a recording that loads: that one sounds, loaded once', async () => {
    const f = fakeContext();
    const load = vi.fn(async () => new ArrayBuffer(8));
    use(f, { files: { vikinghorn: 'sounds/vikinghoorn.mp3' }, load });
    await expect(playRestBell('vikinghorn')).resolves.toBe('played');
    await playRestBell('vikinghorn', { cue: 'exercise' });
    expect(load).toHaveBeenCalledTimes(1);
    const played = f.of('source').filter((s) => (s as unknown as { buffer: { duration?: number } }).buffer?.duration === 1.5);
    expect(played).toHaveLength(3);
  });
});

describe('other audio softer for a moment (Android)', () => {
  it('asks the layer for ducking as long as the sound, if it can', async () => {
    const duck = vi.fn();
    setDeviceShell({ vibrate: () => undefined, holdScreen: () => () => undefined, duckAudio: duck });
    const f = fakeContext();
    use(f);
    await playRestBell('clearbell', { cue: 'exercise' });
    expect(duck).toHaveBeenCalledWith(restCueDuckMs(VOICES.clearbell, 'exercise'));
  });

  it.each([...REST_SOUNDS])('%s: the music only comes back when the sound has died away, also twice', async (sound: RestSound) => {
    // Measured: the last moment at which a voice still decays, from the start (t = 1.01).
    const f = fakeContext();
    use(f);
    await playRestBell(sound);
    const ends = gains(f).flatMap((g) => g.calls.filter((c) => c[0] === 'exp').map((c) => c[2] - 1.01));
    const measured = Math.max(...ends);
    expect(VOICES[sound].ring).toBeGreaterThanOrEqual(measured - 1e-6);
    expect(restCueDuckMs(VOICES[sound], 'set')).toBeGreaterThanOrEqual(measured * 1000);
    expect(restCueDuckMs(VOICES[sound], 'exercise')).toBeGreaterThanOrEqual((VOICES[sound].length + 0.12 + measured) * 1000);
    expect(restCueDuckMs(VOICES[sound], 'exercise')).toBeLessThanOrEqual(DUCK_MAX_MS);
  });

  it('in the browser it does not exist and nothing goes wrong', async () => {
    const f = fakeContext();
    use(f);
    await expect(playRestBell('clearbell')).resolves.toBe('played');
  });
});
