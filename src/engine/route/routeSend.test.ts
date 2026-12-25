import { describe, expect, it } from 'vitest';
import { watchText } from '../../text/watch';
import { SAVE_HINT, SEND_HINT, WATCH_STEPS, routeActionLine, sendLine, watchSteps, type RouteSendOutcome } from './routeSend';

describe('the texts at Route delen', () => {
  const all: RouteSendOutcome[] = [{ kind: 'offered' }, { kind: 'shared' }, { kind: 'cancelled' }, { kind: 'waiting' }, { kind: 'unavailable' }, { kind: 'failed', step: 'file' }, { kind: 'failed', step: 'open' }, { kind: 'failed', step: 'slow' }];

  it('every outcome has a visible line, without an em dash', () => {
    for (const o of all) {
      const line = sendLine(o);
      expect(line.text.length).toBeGreaterThan(0);
      expect(line.text).not.toMatch(/[–—]/);
    }
  });

  it('only a real error or no way is amber; tapping away and waiting are not', () => {
    expect(all.filter((o) => sendLine(o).warn).map((o) => o.kind)).toEqual(['unavailable', 'failed', 'failed', 'failed']);
  });

  it('the fixed lines and the three steps to the watch', () => {
    // The hint names the button as it stands on the screen.
    expect(SEND_HINT).toContain(`Tik op ${watchText.route.label},`);
    expect(SEND_HINT).toContain('lijst met apps');
    expect(SAVE_HINT).toContain('Garmin Connect');
    expect(WATCH_STEPS).toHaveLength(3);
    expect(WATCH_STEPS[2]).toContain('Navigatie, Koersen');
  });
});

describe('the one line under the buttons', () => {
  it('before a tap: what you do, with or without a way to share', () => {
    expect(routeActionLine(true)).toEqual({ text: SEND_HINT, warn: false });
    expect(routeActionLine(false)).toEqual({ text: SAVE_HINT, warn: false });
  });

  it('after a tap the outcome is in the same place', () => {
    expect(routeActionLine(true, { send: { kind: 'shared' } })).toEqual(sendLine({ kind: 'shared' }));
    expect(routeActionLine(true, { file: { ok: false } })).toEqual({ text: 'Opslaan lukte niet. Probeer het nog eens.', warn: true });
  });

  it('after saving or downloading the step to Garmin Connect follows in the same line', () => {
    expect(routeActionLine(true, { file: { ok: true, where: 'download', name: 'ascend-route-simpel-2026-11-15.gpx' } }).text).toBe(`Gedownload als ascend-route-simpel-2026-11-15.gpx. ${SAVE_HINT}`);
    expect(routeActionLine(false, { file: { ok: true, where: 'folder', name: 'a.gpx', label: 'Documenten/ASCEND' } }).text).toBe(`Opgeslagen als a.gpx in Documenten/ASCEND. ${SAVE_HINT}`);
  });
});

describe('with an Apple Watch', () => {
  it('names no Garmin after sharing; a failure stays the same', () => {
    for (const kind of ['offered', 'waiting', 'shared'] as const) expect(sendLine({ kind }, 'apple').text).not.toContain('Garmin');
    expect(sendLine({ kind: 'cancelled' }, 'apple')).toEqual(sendLine({ kind: 'cancelled' }));
  });
});

describe('watchSteps (sheet behind the i)', () => {
  it('step 1 says how the file gets into Garmin Connect, once', () => {
    expect(watchSteps(false)[0]).toBe(`${SAVE_HINT} Dat vraagt internet.`);
    expect(watchSteps(true)[0]).toBe(`${SEND_HINT} Dat vraagt internet.`);
    expect(watchSteps(true).slice(1)).toEqual(WATCH_STEPS.slice(1));
    expect(watchSteps(false)).toHaveLength(WATCH_STEPS.length);
  });
});
