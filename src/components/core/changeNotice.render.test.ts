// @vitest-environment happy-dom
// A change made while a sheet is open: Ongedaan maken stands above that sheet, and again at the bottom afterwards.
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { layerOpened } from '../../utils/openLayers';

const undo = vi.fn(async () => undefined);
const data: { recentChange: object | null; undoRecentChange: typeof undo; dismissRecentChange: () => void } = { recentChange: { id: 'c1', title: 'Je krachtblok geldt vanaf nu', lines: ['Upper A erbij'] }, undoRecentChange: undo, dismissRecentChange: vi.fn() };
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => data }));
vi.mock('../forge/session/useForgeSession', () => ({ useSessionPill: () => null }));

const { ChangeNotice } = await import('./ChangeNotice');
const host = document.createElement('div');
let root: Root;
let close: () => void = () => undefined;
const bar = () => host.firstElementChild as HTMLElement | null;
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.useFakeTimers();
  root = createRoot(host);
});
afterEach(() => {
  act(() => { root.unmount(); close(); });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the notice while a sheet is open', () => {
  it('stands at the top above the sheet with its undo, for six seconds', async () => {
    close = layerOpened();
    act(() => root.render(createElement(ChangeNotice)));
    wait(700);
    expect(bar()!.className).toContain('z-[90]');
    expect(bar()!.style.bottom).toBe('');
    const button = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Ongedaan maken')!;
    await act(async () => button.click());
    expect(undo).toHaveBeenCalledTimes(1);
    wait(6_000);
    expect(bar()!.className).toContain('z-40');
  });

  it('does not flash at the top when the sheet closes right after its change', () => {
    close = layerOpened();
    act(() => root.render(createElement(ChangeNotice)));
    wait(300);
    expect(bar()!.className).toContain('z-40');
    act(() => close());
    wait(700);
    expect(bar()!.className).toContain('z-40');
  });

  it('stays below a sheet you open after the change', () => {
    act(() => root.render(createElement(ChangeNotice)));
    act(() => { close = layerOpened(); });
    wait(2_000);
    expect(bar()!.className).toContain('z-40');
  });

  it('stands above the page that follows on the screen with Akkoord, also when that takes a while', () => {
    for (const ms of [100, 2_000]) {
      close = layerOpened();
      data.recentChange = { ...data.recentChange, id: `after-${ms}` };
      act(() => root.render(createElement(ChangeNotice)));
      wait(ms);
      const first = close;
      act(() => { first(); close = layerOpened(true); });
      wait(700);
      expect(bar()!.className, `${ms}`).toContain('z-[90]');
      act(() => close());
    }
  });

  it('goes below a second sheet, also when it takes the place of the first or the notice is folded open', () => {
    close = layerOpened();
    act(() => root.render(createElement(ChangeNotice)));
    wait(700);
    act(() => host.querySelector<HTMLElement>('[aria-expanded]')!.click());
    expect(bar()!.className).toContain('z-[90]');
    const first = close;
    act(() => { first(); close = layerOpened(); });
    expect(bar()!.className).toContain('z-40');
    wait(2_000);
    expect(bar()!.className).toContain('z-40');
  });

  it('comes back at the bottom when the sheet closes, with its own six seconds', () => {
    close = layerOpened();
    act(() => root.render(createElement(ChangeNotice)));
    wait(700);
    wait(60_000);
    expect(bar()!.className).toContain('z-40');
    act(() => close());
    expect(bar()!.className).toContain('z-40');
    expect(host.textContent).toContain('Ongedaan maken');
    wait(6_000);
    expect(host.textContent).not.toContain('Ongedaan maken');
    expect(host.querySelector('button')).not.toBeNull();
    // The round button stays below the next sheet.
    act(() => { close = layerOpened(); });
    expect(bar()!.className).toContain('z-40');
  });
});

describe('a quick double tap', () => {
  it.each(['Ongedaan maken', 'Melding sluiten'])('on %s never opens the row under the notice', async (label) => {
    document.body.append(host);
    const row = document.createElement('button');
    const opened = vi.fn();
    row.addEventListener('click', opened);
    document.body.append(row);
    act(() => root.render(createElement(ChangeNotice)));
    const card = host.querySelector('[role="status"]')!;
    vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ left: 16, right: 396, top: 640, bottom: 700 } as DOMRect);
    const tap = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: 300, clientY: 670, detail: 1 }));
    // As in the app: the notice goes first, and reading everything again takes a while after that.
    const shown = data.recentChange;
    const gone = () => { data.recentChange = null; act(() => root.render(createElement(ChangeNotice))); };
    let finish: () => void = () => undefined;
    undo.mockImplementationOnce(() => new Promise<undefined>((done) => { finish = () => done(undefined); }));
    await act(async () => { tap([...host.querySelectorAll('button')].find((b) => b.textContent === label || b.getAttribute('aria-label') === label)!); });
    wait(1000);
    tap(row);
    gone();
    wait(100);
    tap(row);
    expect(opened).not.toHaveBeenCalled();
    wait(400);
    tap(row);
    expect(opened).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    data.recentChange = shown;
    host.remove();
    row.remove();
  });
});
