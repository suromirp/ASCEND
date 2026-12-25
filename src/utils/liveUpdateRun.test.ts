import { describe, expect, it, vi } from 'vitest';
import { createLiveUpdateRun, LOOK_AGAIN_MS, RETRY_MS, SETTLE_MS } from './liveUpdateRun';
import { AWAY_THRESHOLD_MS, COLD_START_WINDOW_MS } from './updatePolicy';

type Outcome = Awaited<ReturnType<Parameters<typeof createLiveUpdateRun>[0]['port']['check']>>;

function setup() {
  const s = { now: 1_000_000, enabled: true, busy: false, visible: true, online: true, outcome: 'none' as Outcome };
  const check = vi.fn(async () => s.outcome);
  const switchNow = vi.fn(async () => undefined);
  const onNeedsApp = vi.fn();
  const run = createLiveUpdateRun({
    port: { check, switchNow },
    enabled: () => s.enabled,
    isBusy: () => s.busy,
    isVisible: () => s.visible,
    isOnline: () => s.online,
    now: () => s.now,
    onNeedsApp,
  });
  const away = async (ms: number) => {
    s.visible = false;
    run.hidden();
    s.now += ms;
    s.visible = true;
    run.visible();
    await vi.waitFor(() => undefined);
  };
  const settle = () => {
    s.now += SETTLE_MS;
    run.tick();
  };
  return { s, run, check, switchNow, onNeedsApp, away, settle };
}

describe('when the Android app looks for a newer version', () => {
  it('looks again on a return, at most once an hour', async () => {
    const t = setup();
    await t.run.look();
    await t.away(LOOK_AGAIN_MS / 2);
    expect(t.check).toHaveBeenCalledTimes(1);
    await t.away(LOOK_AGAIN_MS / 2);
    expect(t.check).toHaveBeenCalledTimes(2);
    await t.away(60_000);
    expect(t.check).toHaveBeenCalledTimes(2);
  });

  it('a return without a connection does not use up the hour', async () => {
    const t = setup();
    await t.run.look();
    t.s.online = false;
    await t.away(LOOK_AGAIN_MS);
    expect(t.check).toHaveBeenCalledTimes(1);
    t.s.online = true;
    await t.away(60_000);
    expect(t.check).toHaveBeenCalledTimes(2);
  });

  it('a look that failed may be done again after five minutes', async () => {
    const t = setup();
    t.s.outcome = 'failed';
    await t.run.look();
    await t.away(RETRY_MS - 1);
    expect(t.check).toHaveBeenCalledTimes(1);
    await t.away(1);
    expect(t.check).toHaveBeenCalledTimes(2);
  });

  it('never looks with the setting off', async () => {
    const t = setup();
    t.s.enabled = false;
    await t.run.look();
    await t.away(LOOK_AGAIN_MS);
    expect(t.check).not.toHaveBeenCalled();
  });

  it('a clock that was set back does not hold up the next look', async () => {
    const t = setup();
    await t.run.look();
    await t.away(-500_000);
    expect(t.check).toHaveBeenCalledTimes(2);
  });

  it('says that another app is needed and does not switch', async () => {
    const t = setup();
    t.s.outcome = 'needs-app';
    await t.run.look();
    t.settle();
    expect(t.onNeedsApp).toHaveBeenCalledOnce();
    expect(t.switchNow).not.toHaveBeenCalled();
  });
});

describe('when the Android app switches to it', () => {
  it('after a return from a long time away, once a tap on the widget has had time to arrive', async () => {
    const t = setup();
    await t.run.look();
    t.s.outcome = 'download';
    await t.away(LOOK_AGAIN_MS);
    t.run.tick();
    expect(t.switchNow).not.toHaveBeenCalled();
    t.settle();
    expect(t.switchNow).toHaveBeenCalledOnce();
  });

  it('not during a training or while something is being filled in; after that it does', async () => {
    const t = setup();
    await t.run.look();
    t.s.outcome = 'ready';
    t.s.busy = true;
    await t.away(LOOK_AGAIN_MS);
    t.settle();
    expect(t.switchNow).not.toHaveBeenCalled();
    t.s.busy = false;
    t.run.tick();
    expect(t.switchNow).toHaveBeenCalledOnce();
  });

  it('not after a short break: then it waits for a longer one or the next start', async () => {
    const t = setup();
    t.s.now += COLD_START_WINDOW_MS + 1;
    t.s.outcome = 'download';
    await t.run.look();
    await t.away(5 * 60_000);
    t.settle();
    expect(t.switchNow).not.toHaveBeenCalled();
    await t.away(AWAY_THRESHOLD_MS);
    t.settle();
    expect(t.switchNow).toHaveBeenCalledOnce();
  });

  it('not when the setting was turned off in the meantime', async () => {
    const t = setup();
    t.s.now += COLD_START_WINDOW_MS + 1;
    t.s.outcome = 'download';
    await t.run.look();
    t.s.enabled = false;
    await t.away(AWAY_THRESHOLD_MS);
    t.settle();
    expect(t.switchNow).not.toHaveBeenCalled();
  });

  it('waits for a look that is still running, so there is one switch and not two', async () => {
    const t = setup();
    t.s.outcome = 'download';
    t.s.now += COLD_START_WINDOW_MS + 1;
    await t.run.look();
    let finish: (v: Outcome) => void = () => undefined;
    t.check.mockImplementationOnce(() => new Promise<Outcome>((resolve) => (finish = resolve)));
    await t.away(LOOK_AGAIN_MS);
    t.settle();
    expect(t.switchNow).not.toHaveBeenCalled();
    finish('failed');
    await vi.waitFor(() => {
      t.run.tick();
      expect(t.switchNow).toHaveBeenCalledOnce();
    });
  });
});
