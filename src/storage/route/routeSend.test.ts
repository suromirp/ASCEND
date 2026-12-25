import { afterEach, describe, expect, it, vi } from 'vitest';
import { AutoBackupError } from '../../engine/integrations/autoBackup';
import { gpxCourseName, routeGpx } from '../../engine/route/gpx';
import { sendLine } from '../../engine/route/routeSend';
import { cacheSender, type CacheShare, type FileSender, type SendResult } from '../../integrations/fileSender';
import { APP_LIMIT_MS, BROWSER_LIMIT_MS, sendRouteGpx } from './routeSend';

function sender(platform: 'app' | 'browser', run: () => Promise<SendResult>) {
  const calls: string[] = [];
  const s: FileSender = { platform, send: (name, text, mimeType, title) => { calls.push(`${name}|${mimeType}|${title}|${text}`); return run(); } };
  return { s, calls };
}

afterEach(() => vi.useRealTimers());

describe('sendRouteGpx', () => {
  it('offers the file with a name without a place, for Heen en weer and the Rondje', async () => {
    const { s, calls } = sender('app', async () => 'offered');
    expect(await sendRouteGpx('<gpx/>', 'simple', '2026-11-10', s)).toEqual({ kind: 'offered' });
    expect(await sendRouteGpx('<gpx/>', 'adventure', '2026-11-10', s)).toEqual({ kind: 'offered' });
    expect(calls).toEqual([
      'ascend-route-heen-en-weer-2026-11-10.gpx|application/gpx+xml|Route openen met|<gpx/>',
      'ascend-route-rondje-2026-11-10.gpx|application/gpx+xml|Route openen met|<gpx/>',
    ]);
  });

  it('a cancelled share is no error', async () => {
    const outcome = await sendRouteGpx('<gpx/>', 'simple', '2026-11-10', sender('browser', async () => 'cancelled').s);
    expect(outcome).toEqual({ kind: 'cancelled' });
    expect(sendLine(outcome)).toEqual({ text: 'Niets gedeeld.', warn: false });
  });

  it('share not available: an outcome that points to the download', async () => {
    const outcome = await sendRouteGpx('<gpx/>', 'simple', '2026-11-10', null);
    expect(outcome).toEqual({ kind: 'unavailable' });
    expect(sendLine(outcome).text).toContain('GPX downloaden');
  });

  it('writing fails: nothing has been offered and it says so', async () => {
    const outcome = await sendRouteGpx('<gpx/>', 'simple', '2026-11-10', sender('app', async () => { throw new AutoBackupError('write'); }).s);
    expect(outcome).toEqual({ kind: 'failed', step: 'file' });
    expect(sendLine(outcome)).toEqual({ text: 'Het bestand klaarzetten lukte niet. Probeer het nog eens.', warn: true });
  });

  it('opening the window fails: does not throw and points to the download', async () => {
    const outcome = await sendRouteGpx('<gpx/>', 'simple', '2026-11-10', sender('app', async () => { throw new Error('geen app'); }).s);
    expect(outcome).toEqual({ kind: 'failed', step: 'open' });
    expect(sendLine(outcome).warn).toBe(true);
  });

  it('in the app an answer that does not come after the limit is an error, not endless waiting', async () => {
    vi.useFakeTimers();
    const pending = sendRouteGpx('<gpx/>', 'simple', '2026-11-10', sender('app', () => new Promise<SendResult>(() => undefined)).s);
    await vi.advanceTimersByTimeAsync(APP_LIMIT_MS + 1);
    expect(await pending).toEqual({ kind: 'failed', step: 'slow' });
  });

  // The whole chain with the real app way (cacheSender) on a fake cache folder.
  function chain(writeFile: CacheShare['fs']['writeFile']) {
    const files = new Map<string, string>();
    const opened: string[] = [];
    const s = cacheSender({
      fs: {
        exists: async (n) => files.has(n),
        writeFile: (n, t) => writeFile(n, t).then(() => { files.set(n, t); }),
        rename: async (from, to) => { files.set(to, files.get(from)!); files.delete(from); },
        remove: async (n) => { files.delete(n); },
      },
      clear: async () => files.clear(),
      open: async (name) => { opened.push(name); },
    });
    return { s, files, opened };
  }

  it('writing fails halfway: no file, no window, and it says so', async () => {
    const { s, files, opened } = chain(async () => { throw new Error('schijf vol'); });
    const outcome = await sendRouteGpx('<gpx/>', 'adventure', '2026-11-10', s);
    expect(outcome).toEqual({ kind: 'failed', step: 'file' });
    expect([...files.keys()]).toEqual([]);
    expect(opened).toEqual([]);
  });

  it('writing that is only done after the limit opens no window anymore', async () => {
    vi.useFakeTimers();
    const { s, opened } = chain(() => new Promise<void>((resolve) => setTimeout(resolve, APP_LIMIT_MS + 5000)));
    const pending = sendRouteGpx('<gpx/>', 'simple', '2026-11-10', s);
    await vi.advanceTimersByTimeAsync(APP_LIMIT_MS + 1);
    expect(await pending).toEqual({ kind: 'failed', step: 'slow' });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(opened).toEqual([]);
  });

  it('the chain succeeds: the file is ready and the choice list opens once', async () => {
    const { s, files, opened } = chain(async () => undefined);
    expect(await sendRouteGpx('<gpx/>', 'simple', '2026-11-10', s)).toEqual({ kind: 'offered' });
    expect([...files.keys()]).toEqual(['ascend-route-heen-en-weer-2026-11-10.gpx']);
    expect(opened).toEqual(['ascend-route-heen-en-weer-2026-11-10.gpx']);
  });

  it('in the browser the button is free again after the limit, without an error', async () => {
    vi.useFakeTimers();
    const pending = sendRouteGpx('<gpx/>', 'simple', '2026-11-10', sender('browser', () => new Promise<SendResult>(() => undefined)).s);
    await vi.advanceTimersByTimeAsync(BROWSER_LIMIT_MS + 1);
    const outcome = await pending;
    expect(outcome).toEqual({ kind: 'waiting' });
    expect(sendLine(outcome).warn).toBe(false);
  });
});

describe('the file with Startpunt Precies and Ongeveer', () => {
  // Made-up points. "Precies" starts at your own point, "Ongeveer" at the rounded place.
  const rest = [{ lat: 52.104, lon: 5.906, ele: 30 }, { lat: 52.108, lon: 5.902, ele: 42 }];
  const approx = [{ lat: 52.1, lon: 5.9, ele: 21 }, ...rest, { lat: 52.1, lon: 5.9, ele: 21 }];
  const exact = [{ lat: 52.10123, lon: 5.90456, ele: 22 }, ...rest, { lat: 52.10123, lon: 5.90456, ele: 22 }];
  const name = gpxCourseName('adventure', 8240);

  it('is equal apart from the points: same name, same build-up, no extra field for the starting point', () => {
    const a = routeGpx(approx, name);
    const e = routeGpx(exact, name);
    const strip = (gpx: string) => gpx.split('\n').filter((l) => !l.includes('<trkpt '));
    expect(strip(e)).toEqual(strip(a));
    expect(e).not.toMatch(/<wpt|<time|<desc|<author>|<link/);
    expect(e).toContain('<trkpt lat="52.101230" lon="5.904560"><ele>22.0</ele></trkpt>');
    expect(a.split('\n').filter((l) => l.includes('<trkpt ')).slice(1, 3)).toEqual(e.split('\n').filter((l) => l.includes('<trkpt ')).slice(1, 3));
  });
});
