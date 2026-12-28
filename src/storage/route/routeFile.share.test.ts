import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A download link can hang in a home screen app on an iPhone, so the GPX file goes through the share sheet there.
vi.mock('@capacitor/core', async (original) => ({
  ...(await original<typeof import('@capacitor/core')>()),
  Capacitor: { getPlatform: () => 'web', isNativePlatform: () => false },
}));

import { saveRouteGpx } from './routeFile';
import { BROWSER_LIMIT_MS } from './routeSend';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15)';
const NAME = 'ascend-route-heen-en-weer-2026-11-09.gpx';

let click: ReturnType<typeof vi.fn>;
let revoke: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  URL.createObjectURL = vi.fn(() => 'blob:x');
  revoke = vi.fn();
  URL.revokeObjectURL = revoke as unknown as typeof URL.revokeObjectURL;
  click = vi.fn();
  vi.stubGlobal('document', { createElement: () => ({ click, remove: () => undefined }), body: { appendChild: () => undefined } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type Share = (data: { files: File[] }) => Promise<void>;
function phone(userAgent: string, share?: Share, canShare = true) {
  vi.stubGlobal('navigator', { userAgent, ...(share ? { share, canShare: () => canShare } : {}) });
}
const refuses = (name: string): Share => async () => { throw new DOMException('no', name); };
const save = () => saveRouteGpx('<gpx/>', 'simple', '2026-11-09');

describe('the GPX file on an iPhone', () => {
  it('opens the share sheet within the tap, with the file, and downloads nothing', async () => {
    const share = vi.fn<Share>(async () => undefined);
    phone(IPHONE, share);
    const out = save();
    // Safari only opens the sheet straight from the tap, so it is asked before anything is awaited.
    expect(share).toHaveBeenCalledTimes(1);
    expect(await out).toEqual({ ok: true, where: 'shared', name: NAME });
    const file = share.mock.calls[0][0].files[0];
    expect(share.mock.calls[0][0]).not.toHaveProperty('title');
    expect([file.name, file.type, await file.text()]).toEqual([NAME, 'application/gpx+xml', '<gpx/>']);
    expect(click).not.toHaveBeenCalled();
  });

  it('a closed sheet is no error and no download', async () => {
    phone(IPHONE, refuses('AbortError'));
    expect(await save()).toEqual({ ok: false, sheet: 'closed' });
    expect(click).not.toHaveBeenCalled();
  });

  it('a tap that was too long ago asks for a new one', async () => {
    phone(IPHONE, refuses('NotAllowedError'));
    expect(await save()).toEqual({ ok: false });
    expect(click).not.toHaveBeenCalled();
  });

  it('a sheet that stays open frees the button after the limit', async () => {
    phone(IPHONE, () => new Promise(() => undefined));
    const out = save();
    await vi.advanceTimersByTimeAsync(BROWSER_LIMIT_MS);
    expect(await out).toEqual({ ok: false, sheet: 'open' });
    // A second tap while that sheet is still pending.
    phone(IPHONE, refuses('InvalidStateError'));
    expect(await save()).toEqual({ ok: false, sheet: 'open' });
    expect(click).not.toHaveBeenCalled();
  });

  it('downloads when sharing does not exist, is refused or breaks', async () => {
    for (const set of [() => phone(IPHONE), () => phone(IPHONE, async () => undefined, false), () => phone(IPHONE, refuses('DataError'))]) {
      set();
      expect(await save()).toEqual({ ok: true, where: 'files', name: NAME });
    }
    expect(click).toHaveBeenCalledTimes(3);
  });
});

describe('the GPX file in another browser', () => {
  it('stays a download, also when the browser can share', async () => {
    const share = vi.fn<Share>(async () => undefined);
    phone(ANDROID, share);
    expect(await save()).toEqual({ ok: true, where: 'download', name: NAME });
    expect(share).not.toHaveBeenCalled();
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('keeps the address of the file until the browser has read it', async () => {
    phone(ANDROID);
    await save();
    await vi.advanceTimersByTimeAsync(59_000);
    expect(revoke).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });
});
