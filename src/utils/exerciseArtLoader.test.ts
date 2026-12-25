import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefetchDrawings } from './exerciseArtLoader';

// A valid file: three paths that pass parseDrawing.
const path = `M10 10c5 5 10 10 20 20s${'1 2 3 4 '.repeat(8)}z`;
const good = { v: [10, 10, 300, 400], d: [path, path, path] };

afterEach(() => vi.unstubAllGlobals());

describe('prefetchDrawings', () => {
  it('fetches the drawings one by one', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(good)));
    vi.stubGlobal('fetch', fetchMock);
    await prefetchDrawings(['pre-a', 'pre-b'], () => false, 0, () => true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stops after the first failure, without a series of errors', async () => {
    const fetchMock = vi.fn(async () => { throw new TypeError('offline'); });
    vi.stubGlobal('fetch', fetchMock);
    await prefetchDrawings(['pre-c', 'pre-d', 'pre-e'], () => false, 0, () => true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('looks at the connection every round', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(good)));
    vi.stubGlobal('fetch', fetchMock);
    let calls = 0;
    // Online in the first round, after that the connection is gone.
    await prefetchDrawings(['pre-f', 'pre-g', 'pre-h'], () => false, 0, () => ++calls <= 1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does nothing if the caller wants to stop', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await prefetchDrawings(['pre-i'], () => true, 0, () => true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
