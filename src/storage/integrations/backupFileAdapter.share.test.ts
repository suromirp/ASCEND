import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// An iPhone has no file picker: the back-up goes through the share sheet, and else through a download.
vi.mock('@capacitor/core', async (original) => ({
  ...(await original<typeof import('@capacitor/core')>()),
  Capacitor: { getPlatform: () => 'web', isNativePlatform: () => false },
}));

import { webBackupFileAdapter } from './backupFileAdapter';
import { storageWrites } from '../core/databaseSchema';
import { SettingsRepo } from '../core/database';
import { forgetManualBackupAttempts, runManualBackup } from './manualBackup';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
const NAME = 'ascend-2026-12-22.ascend-backup.json';

let click: ReturnType<typeof vi.fn>;
let revoke: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  forgetManualBackupAttempts();
  prepare.mockClear();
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

function phone(over: { share?: (data: { files: File[] }) => Promise<void>; canShare?: boolean; userAgent?: string } = {}) {
  vi.stubGlobal('navigator', {
    userAgent: over.userAgent ?? IPHONE,
    ...(over.share ? { share: over.share, canShare: () => over.canShare ?? true } : {}),
  });
}

const prepare = vi.fn(async () => ({ text: '{}', fileName: NAME, logIds: ['log_a'], writes: storageWrites() }));

async function make(limitMs?: number) {
  const markMade = vi.fn(async () => undefined);
  const outcome = runManualBackup({
    prepare,
    adapter: webBackupFileAdapter,
    markMade,
    ...(limitMs ? { limitMs } : {}),
  });
  return { outcome, markMade };
}

describe('Back-up maken on an iPhone', () => {
  it('hands the file to the share sheet and counts it as made', async () => {
    const share = vi.fn<(data: { files: File[] }) => Promise<void>>(async () => undefined);
    phone({ share });
    const { outcome, markMade } = await make();
    expect(await outcome).toEqual({ status: 'shared' });
    expect(share.mock.calls[0][0].files[0].name).toBe(NAME);
    expect(click).not.toHaveBeenCalled();
    expect(markMade).toHaveBeenCalledWith(expect.any(String), { kind: 'file' }, ['log_a']);
  });

  it('closing the share sheet is no back-up', async () => {
    phone({ share: async () => { throw new DOMException('dicht', 'AbortError'); } });
    const { outcome, markMade } = await make();
    expect(await outcome).toEqual({ status: 'cancelled' });
    expect(click).not.toHaveBeenCalled();
    expect(markMade).not.toHaveBeenCalled();
  });

  it('another share error falls back to the download', async () => {
    phone({ share: async () => { throw new DOMException('stuk', 'DataError'); } });
    const { outcome, markMade } = await make();
    expect(await outcome).toEqual({ status: 'downloaded', inFiles: true });
    expect(click).toHaveBeenCalledTimes(1);
    expect(markMade).toHaveBeenCalledWith(expect.any(String), { kind: 'download' }, ['log_a']);
  });

  const tooLate = () => new DOMException('te laat na de tik', 'NotAllowedError');

  it('preparing took too long: the file waits, and the second tap shares it without making it again', async () => {
    const share = vi.fn<(data: { files: File[] }) => Promise<void>>(async () => undefined).mockRejectedValueOnce(tooLate());
    phone({ share });
    const first = await make();
    expect(await first.outcome).toEqual({ status: 'ready' });
    expect(first.markMade).not.toHaveBeenCalled();
    expect(click).not.toHaveBeenCalled();
    const madeAt = new Date().toISOString();
    await vi.advanceTimersByTimeAsync(30_000);
    const second = await make();
    expect(await second.outcome).toEqual({ status: 'shared' });
    expect(prepare).toHaveBeenCalledTimes(1);
    // The time of the data in the file, not that of the tap.
    expect(second.markMade).toHaveBeenCalledWith(madeAt, { kind: 'file' }, ['log_a']);
  });

  it('something was entered between the taps: a new file, and never a third tap', async () => {
    vi.useRealTimers();
    phone({ share: async () => { throw tooLate(); } });
    expect(await (await make()).outcome).toEqual({ status: 'ready' });
    await SettingsRepo.get();
    const before = storageWrites();
    await SettingsRepo.set({ restDay: 3 });
    expect(storageWrites()).toBeGreaterThan(before);
    expect(await (await make()).outcome).toEqual({ status: 'downloaded', inFiles: true });
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  it('refused on the second tap too: the download, so there is always a way', async () => {
    phone({ share: async () => { throw tooLate(); } });
    expect(await (await make()).outcome).toEqual({ status: 'ready' });
    expect(await (await make()).outcome).toEqual({ status: 'downloaded', inFiles: true });
  });

  it('a file that waited too long is made again, because it misses what you entered since', async () => {
    phone({ share: vi.fn(async () => undefined).mockRejectedValueOnce(tooLate()) });
    expect(await (await make()).outcome).toEqual({ status: 'ready' });
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(await (await make()).outcome).toEqual({ status: 'shared' });
    expect(prepare).toHaveBeenCalledTimes(2);
  });

  it('without sharing of files it downloads and keeps the address alive for a while', async () => {
    phone({ share: vi.fn(async () => undefined), canShare: false });
    const { outcome } = await make();
    expect(await outcome).toEqual({ status: 'downloaded', inFiles: true });
    expect(revoke).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });

  it('an open share sheet is not cut off by the limit of the button', async () => {
    let done: () => void = () => undefined;
    phone({ share: () => new Promise<void>((resolve) => { done = resolve; }) });
    const { outcome, markMade } = await make(1000);
    await vi.advanceTimersByTimeAsync(60_000);
    done();
    expect(await outcome).toEqual({ status: 'shared' });
    expect(markMade).toHaveBeenCalledTimes(1);
  });

  it('a share sheet that never answers ends with a visible outcome, without a late download', async () => {
    let fail: (e: Error) => void = () => undefined;
    phone({ share: () => new Promise<void>((_, reject) => { fail = reject; }) });
    const { outcome, markMade } = await make(1000);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(await outcome).toMatchObject({ status: 'failed' });
    fail(new Error('laat'));
    await vi.advanceTimersByTimeAsync(0);
    expect(click).not.toHaveBeenCalled();
    expect(markMade).not.toHaveBeenCalled();
  });

  it('another device that can share keeps the download', async () => {
    const share = vi.fn(async () => undefined);
    phone({ share, userAgent: 'Mozilla/5.0 (Windows NT 10.0) Firefox/140.0' });
    const { outcome } = await make();
    expect(await outcome).toEqual({ status: 'downloaded' });
    expect(share).not.toHaveBeenCalled();
  });
});
