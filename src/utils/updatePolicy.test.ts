// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { createUpdateController, COLD_START_WINDOW_MS, AWAY_THRESHOLD_MS, RESUME_WINDOW_MS } from './updatePolicy';
import { holdAppBusy, isAppBusy, noteUserInput, RECENT_INPUT_MS, RECENT_TAP_MS, trackUserInput, trackWork, workIsRunning } from './appBusy';

describe('updating automatically: never in the background', () => {
  it('a tap while the app is hidden does not reload; back in view it does', () => {
    let now = 1_000_000;
    let applied = 0;
    const controller = createUpdateController({ now: () => now, isBusy: () => false, applyUpdate: () => void applied++ });
    controller.hidden();
    now += 2_000;
    controller.updateWaiting();
    controller.tick();
    expect(applied).toBe(0);
    now += 1_000;
    controller.visible();
    expect(applied).toBe(1);
  });

  it('a page that starts hidden only reloads when it is in view', () => {
    let now = 1_000_000;
    let visible = false;
    let applied = 0;
    const controller = createUpdateController({ now: () => now, isBusy: () => false, isVisible: () => visible, applyUpdate: () => void applied++ });
    now += 2_000;
    controller.updateWaiting();
    controller.tick();
    expect(applied).toBe(0);
    visible = true;
    controller.tick();
    expect(applied).toBe(1);
  });
});

function setup(startBusy = false) {
  let now = 1_000_000;
  let busy = startBusy;
  let applied = 0;
  const controller = createUpdateController({ now: () => now, isBusy: () => busy, applyUpdate: () => void applied++ });
  return {
    controller,
    advance: (ms: number) => void (now += ms),
    setBusy: (b: boolean) => void (busy = b),
    applied: () => applied,
  };
}

describe('updating automatically: cold start', () => {
  it('applies an update that is ready at once, at once', () => {
    const t = setup();
    t.advance(2_000);
    t.controller.updateWaiting();
    expect(t.applied()).toBe(1);
  });

  it('waits if something is open and tries again after that', () => {
    const t = setup(true);
    t.advance(2_000);
    t.controller.updateWaiting();
    expect(t.applied()).toBe(0);
    t.advance(10_000);
    t.controller.tick();
    expect(t.applied()).toBe(0);
    t.setBusy(false);
    t.advance(5_000);
    t.controller.tick();
    expect(t.applied()).toBe(1);
  });

  it('leaves an update that only comes after the first minute or so to the button', () => {
    const t = setup();
    t.advance(COLD_START_WINDOW_MS + 1);
    t.controller.updateWaiting();
    t.controller.tick();
    expect(t.applied()).toBe(0);
  });

  it('applies only once', () => {
    const t = setup();
    t.controller.updateWaiting();
    t.controller.updateWaiting();
    t.controller.tick();
    expect(t.applied()).toBe(1);
  });
});

describe('updating automatically: back after a while away', () => {
  it('applies after more than 30 minutes in the background', () => {
    const t = setup();
    t.advance(COLD_START_WINDOW_MS + 10_000);
    // Too late for the cold start: it waits.
    t.controller.updateWaiting();
    expect(t.applied()).toBe(0);
    t.controller.hidden();
    t.advance(AWAY_THRESHOLD_MS + 1_000);
    t.controller.visible();
    expect(t.applied()).toBe(1);
  });

  it('applies an update that is only found just after returning', () => {
    const t = setup();
    t.advance(COLD_START_WINDOW_MS + 10_000);
    t.controller.hidden();
    t.advance(AWAY_THRESHOLD_MS + 1_000);
    t.controller.visible();
    t.advance(RESUME_WINDOW_MS - 5_000);
    t.controller.updateWaiting();
    expect(t.applied()).toBe(1);
  });

  it('does nothing after a short break', () => {
    const t = setup();
    t.advance(COLD_START_WINDOW_MS + 10_000);
    t.controller.updateWaiting();
    t.controller.hidden();
    t.advance(5 * 60 * 1000);
    t.controller.visible();
    expect(t.applied()).toBe(0);
  });

  it('does nothing while a form or sheet is open', () => {
    const t = setup();
    t.advance(COLD_START_WINDOW_MS + 10_000);
    t.controller.updateWaiting();
    t.controller.hidden();
    t.advance(AWAY_THRESHOLD_MS + 1_000);
    t.setBusy(true);
    t.controller.visible();
    expect(t.applied()).toBe(0);
    t.setBusy(false);
    t.controller.tick();
    expect(t.applied()).toBe(1);
  });
});

// A minimal fake document: enough for the three signs isAppBusy reads.
function fakeDoc(opts: { overlay?: boolean; active?: { matchesEditable: boolean } }): Document {
  const body = {};
  return {
    body,
    querySelector: (selector: string) => (opts.overlay && selector === '.fixed.inset-0' ? {} : null),
    activeElement: opts.active ? { matches: () => opts.active!.matchesEditable } : body,
  } as unknown as Document;
}

describe('isAppBusy', () => {
  const NOW = 10_000_000;

  it('is calm without a sheet, without an input field and without recent input', () => {
    noteUserInput(NOW - RECENT_INPUT_MS - 1);
    expect(isAppBusy(NOW, fakeDoc({}))).toBe(false);
  });

  it('is busy with a sheet or screen open', () => {
    expect(isAppBusy(NOW, fakeDoc({ overlay: true }))).toBe(true);
  });

  it('is busy with an input field in focus', () => {
    expect(isAppBusy(NOW, fakeDoc({ active: { matchesEditable: true } }))).toBe(true);
  });

  it('is not busy when the focus is on a button', () => {
    noteUserInput(NOW - RECENT_INPUT_MS - 1);
    expect(isAppBusy(NOW, fakeDoc({ active: { matchesEditable: false } }))).toBe(false);
  });

  it('is still busy two minutes after the last typing', () => {
    noteUserInput(NOW - 30_000);
    expect(isAppBusy(NOW, fakeDoc({}))).toBe(true);
    expect(isAppBusy(NOW + RECENT_INPUT_MS, fakeDoc({}))).toBe(false);
  });

  it('is busy during a training behind the pill, until every hold is let go', () => {
    noteUserInput(NOW - RECENT_INPUT_MS - 1);
    const first = holdAppBusy();
    const second = holdAppBusy();
    first();
    first();
    expect(isAppBusy(NOW, fakeDoc({}))).toBe(true);
    second();
    expect(isAppBusy(NOW, fakeDoc({}))).toBe(false);
  });

  it('is busy for half a minute after a tap on a button', () => {
    trackUserInput();
    document.body.appendChild(document.createElement('button')).click();
    const tapped = Date.now();
    noteUserInput(0);
    expect(isAppBusy(tapped, fakeDoc({}))).toBe(true);
    expect(isAppBusy(tapped + RECENT_TAP_MS, fakeDoc({}))).toBe(false);
  });

  it('a hold with an end lets go by itself', () => {
    const release = holdAppBusy(NOW + 1000);
    expect(isAppBusy(NOW, fakeDoc({}))).toBe(true);
    expect(isAppBusy(NOW + 1000, fakeDoc({}))).toBe(false);
    release();
  });

  it('counts work in the background until it is done, also when it fails', async () => {
    let fail: (e: Error) => void = () => undefined;
    const work = trackWork(new Promise<void>((_, reject) => (fail = reject)));
    expect(workIsRunning()).toBe(true);
    fail(new Error('made up'));
    await expect(work).rejects.toThrow('made up');
    expect(workIsRunning()).toBe(false);
  });
});
