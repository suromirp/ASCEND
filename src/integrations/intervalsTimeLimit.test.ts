// The time limit holds until the body is read: an answer whose headers came in and whose body stalls does not hang
// forever.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { IntervalsError, intervalsErrorMessage } from './intervals/connection';
import { createWorkoutEvents } from './intervals/workoutEvents';
import { fetchIntervalsActivities } from './intervals/activities';
import { fetchIntervalsWellness } from './intervals/wellness';
import type { WatchWorkout } from '../engine/integrations/watchWorkout';

const CONNECTION = { athleteId: 'i12345', apiKey: 'geheime-sleutel-0123' };
const RANGE = { from: '2026-10-14', to: '2026-10-22' };
const NETWORK = intervalsErrorMessage(undefined);

const WORKOUT: WatchWorkout = {
  plannedId: 'ps1',
  externalId: 'ascend:ps1',
  date: '2026-10-27',
  name: 'Tempoloop',
  type: 'Run',
  description: 'Warming-up\n- Inlopen 10m Z2 HR',
  movingTimeSec: 2700,
  target: 'HR',
  fingerprint: 'abc',
};

// The headers come at once, the body never. It ignores the signal on purpose: the limit must also hold when aborting
// does not stop the read.
function stalledBody() {
  const signals: AbortSignal[] = [];
  const never = () => new Promise<never>(() => undefined);
  const calls = vi.fn(async (_url: string, init: RequestInit) => {
    if (init.signal) signals.push(init.signal);
    return { ok: true, status: 200, json: never, text: never } as unknown as Response;
  });
  return { fn: calls as unknown as typeof fetch, calls, signals };
}

async function outcomeOf(work: Promise<unknown>): Promise<unknown> {
  return work.then(
    () => 'klaar',
    (err: unknown) => err,
  );
}

describe('intervals.icu: the limit also applies to reading the answer', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reading: a body that never ends gives the time-out notice after 15 seconds', async () => {
    vi.useFakeTimers();
    const { fn, calls, signals } = stalledBody();
    let settled = false;
    const outcome = outcomeOf(fetchIntervalsActivities(CONNECTION, RANGE, { fetchImpl: fn })).finally(() => (settled = true));
    await vi.advanceTimersByTimeAsync(14_999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const err = await outcome;
    expect(err).toBeInstanceOf(IntervalsError);
    expect((err as IntervalsError).kind).toBe('network');
    expect((err as IntervalsError).message).toBe(NETWORK);
    // The request was aborted, and a time-out is not an answer that was not understood: there is no second request
    // without the list of fields.
    expect(signals[0]?.aborted).toBe(true);
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it('reading the morning numbers: the same limit', async () => {
    vi.useFakeTimers();
    const { fn } = stalledBody();
    const outcome = outcomeOf(fetchIntervalsWellness(CONNECTION, RANGE, { fetchImpl: fn }));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(((await outcome) as IntervalsError).kind).toBe('network');
  });

  it('writing: a body that never ends gives the same notice', async () => {
    vi.useFakeTimers();
    const { fn, signals } = stalledBody();
    const outcome = outcomeOf(createWorkoutEvents(CONNECTION, [WORKOUT], { fetchImpl: fn }));
    await vi.advanceTimersByTimeAsync(15_000);
    const err = await outcome;
    expect(err).toBeInstanceOf(IntervalsError);
    expect((err as IntervalsError).message).toBe(NETWORK);
    expect(signals[0]?.aborted).toBe(true);
  });

  it('an answer that arrives in time leaves no clock running', async () => {
    vi.useFakeTimers();
    const fn = vi.fn(async () => new Response('[]', { status: 200 })) as unknown as typeof fetch;
    await expect(fetchIntervalsActivities(CONNECTION, RANGE, { fetchImpl: fn })).resolves.toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a body that is not JSON stays an answer not understood, no time-out', async () => {
    const fn = vi.fn(async () => new Response('<html>', { status: 200 })) as unknown as typeof fetch;
    const err = (await outcomeOf(fetchIntervalsWellness(CONNECTION, RANGE, { fetchImpl: fn }))) as IntervalsError;
    expect(err.kind).toBe('response');
  });
});

// A large answer over a slow line: 15 s for the headers, then up to 15 s per piece of the body, as long as the whole
// stays under 120 s.
describe('intervals.icu: a large answer that comes in slowly', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  // A line that sends the headers after `headMs` and then a piece every `everyMs`, `pieces` times (or endlessly). The
  // answer is "[", spaces and "]": valid JSON (an empty list) that arrives in pieces.
  function slowLine(headMs: number, every: number | ((piece: number) => number), pieces: number) {
    const fn = vi.fn(async () => {
      await wait(headMs);
      let sent = 0;
      const enc = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async pull(controller) {
          await wait(typeof every === 'number' ? every : every(sent));
          if (sent >= pieces) {
            controller.close();
            return;
          }
          controller.enqueue(enc.encode(sent === 0 ? '[' : sent === pieces - 1 ? ']' : ' '.repeat(1000)));
          sent++;
        },
      });
      return new Response(stream, { status: 200 });
    });
    return fn as unknown as typeof fetch;
  }

  it('headers after 14 s and then 8 chunks with 10 s between each (over 90 s): arrives', async () => {
    vi.useFakeTimers();
    let outcome: unknown = 'bezig';
    const work = outcomeOf(fetchIntervalsActivities(CONNECTION, RANGE, { fetchImpl: slowLine(14_000, 10_000, 8) })).then((o) => (outcome = o));
    await vi.advanceTimersByTimeAsync(110_000);
    await work;
    expect(outcome).toBe('klaar');
  });

  it('the headers stay away longer than 15 s: time-out after 15 s', async () => {
    vi.useFakeTimers();
    const work = outcomeOf(fetchIntervalsWellness(CONNECTION, RANGE, { fetchImpl: slowLine(16_000, 1, 2) }));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(((await work) as IntervalsError).kind).toBe('network');
  });

  it('after a chunk the body stalls longer than 15 s: time-out 15 s after the last chunk', async () => {
    vi.useFakeTimers();
    let settled = false;
    // Headers at once, the first piece after 10 s and the next 20 s later: at 25 s the limit is reached.
    const work = outcomeOf(fetchIntervalsWellness(CONNECTION, RANGE, { fetchImpl: slowLine(0, (i) => (i === 0 ? 10_000 : 20_000), 3) })).finally(() => (settled = true));
    await vi.advanceTimersByTimeAsync(24_999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(((await work) as IntervalsError).kind).toBe('network');
  });

  it('a line that drips endlessly: after 120 s it is a time-out, even though something keeps coming', async () => {
    vi.useFakeTimers();
    let settled = false;
    const work = outcomeOf(fetchIntervalsWellness(CONNECTION, RANGE, { fetchImpl: slowLine(0, 5_000, Infinity) })).finally(() => (settled = true));
    await vi.advanceTimersByTimeAsync(119_999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const err = (await work) as IntervalsError;
    expect(err.kind).toBe('network');
    expect(err.message).toBe(NETWORK);
  });

  it('writing follows the same rule: a slow but live body is no time-out', async () => {
    vi.useFakeTimers();
    let outcome: unknown = 'bezig';
    const work = outcomeOf(createWorkoutEvents(CONNECTION, [WORKOUT], { fetchImpl: slowLine(10_000, 10_000, 4) })).then((o) => (outcome = o));
    await vi.advanceTimersByTimeAsync(60_000);
    await work;
    expect(outcome).not.toBe('bezig');
    expect(outcome instanceof IntervalsError ? outcome.kind : 'klaar').not.toBe('network');
  });
});
