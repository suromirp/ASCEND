import { beforeEach, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({ cues: null as unknown, check: vi.fn(), logs: vi.fn(), deleteLog: vi.fn(), stop: vi.fn() }));
vi.mock('./routeCues', () => ({ routeCues: () => app.cues }));
const { eraseRunLogs, runLogs } = await import('./runLogs');

const log = (name: string, open = false) => ({ name, startedMs: 1, seconds: 1, open });

beforeEach(() => {
  app.cues = app;
  app.check.mockReset().mockResolvedValue({ testMode: true });
  app.deleteLog.mockReset().mockResolvedValue(undefined);
  app.stop.mockReset().mockResolvedValue(undefined);
  app.logs.mockReset().mockResolvedValue([]);
});

it('has nothing to erase outside the Android app or in one from before the test mode', async () => {
  app.check.mockResolvedValue({});
  for (const cues of [null, 'missing', app]) {
    app.cues = cues;
    expect(await eraseRunLogs()).toBe(true);
  }
  expect(app.logs).not.toHaveBeenCalled();
});

it('stops a run that still goes on and erases that one too', async () => {
  app.logs.mockResolvedValueOnce([log('b', true), log('a')]).mockResolvedValueOnce([log('b')]);
  expect(await eraseRunLogs()).toBe(true);
  expect(app.stop).toHaveBeenCalledOnce();
  expect(app.deleteLog.mock.calls.map(([name]) => (name as { name: string }).name ?? name)).toEqual(['a', 'b']);
});

it('says it when something may be left', async () => {
  app.logs.mockResolvedValue([log('a')]);
  app.deleteLog.mockRejectedValue(new Error('no'));
  expect(await eraseRunLogs()).toBe(false);
  app.logs.mockRejectedValue(new Error('no'));
  expect(await runLogs()).toBeUndefined();
  expect(await eraseRunLogs()).toBe(false);
});
