// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdTapSpot } from './tapSpot';

const spot = { left: 10, right: 300, top: 600, bottom: 660 };
const row = vi.fn();
let release: () => void = () => undefined;
const tap = (clientX: number, clientY: number, detail = 1) =>
  document.getElementById('row')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX, clientY, detail }));

describe('holdTapSpot', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    row.mockReset();
    document.body.innerHTML = '<button id="row"></button>';
    document.getElementById('row')!.addEventListener('click', row);
  });
  afterEach(() => {
    release();
    vi.runAllTimers();
    vi.useRealTimers();
  });

  it('the second tap of a double tap does not reach the row under the notice', () => {
    release = holdTapSpot(spot);
    tap(250, 630);
    expect(row).not.toHaveBeenCalled();
  });

  it('a tap beside it, and the keyboard, work at once', () => {
    release = holdTapSpot(spot);
    tap(250, 500);
    tap(0, 0, 0);
    expect(row).toHaveBeenCalledTimes(2);
  });

  it('a moment after the notice is gone the place answers again, however long that took', () => {
    const letGo = holdTapSpot(spot);
    vi.advanceTimersByTime(5000);
    tap(250, 630);
    letGo();
    vi.advanceTimersByTime(399);
    tap(250, 630);
    expect(row).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    tap(250, 630);
    expect(row).toHaveBeenCalledTimes(1);
  });
});
