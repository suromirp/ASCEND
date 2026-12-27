// @vitest-environment happy-dom
// The panel over the map as it works in the browser: the handle, the grip and the way to a block.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { briefingText } from '../../text/briefing';
import { MapPanel, type MapPanelHandle } from './MapPanel';

vi.mock('../core/motion', () => ({ useMotionMode: () => 'off' }));

let root: Root | undefined;
// Called at every draw, with the handle the screen has then.
const drawn = vi.fn((panel: MapPanelHandle | null) => panel);
const handle = () => drawn.mock.lastCall?.[0] ?? null;

// As the Briefing does it: the handle is kept in the state of the screen.
function Screen({ fits = false }: { fits?: boolean }) {
  const [panel, setPanel] = useState<MapPanelHandle | null>(null);
  drawn(panel);
  return createElement(MapPanel, { ref: setPanel, behind: 'kaart', fits }, createElement('p', null, 'Je tempo'), createElement('div', { 'data-panel-block': 'stop', tabIndex: -1 }, 'Stopregels'));
}

const mount = (fits = false) => {
  drawn.mockClear();
  const box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
  act(() => root!.render(createElement(Screen, { fits })));
  return box;
};

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

describe('the panel over the map', () => {
  it('gives one handle, so a screen that keeps it does not draw forever', () => {
    mount();
    expect(handle()).not.toBeNull();
    expect(drawn.mock.calls.length).toBeLessThan(5);
  });
  it('is up as soon as it is scrolled, and the grip then says that it goes down', () => {
    const box = mount();
    const scroller = box.querySelector<HTMLElement>('[data-map-panel]')!;
    const grip = box.querySelector<HTMLElement>('button[aria-expanded]')!;
    expect(scroller.dataset.mapPanel).toBe('rest');
    expect(grip.getAttribute('aria-label')).toBe(briefingText.grip);
    act(() => { scroller.scrollTop = 200; scroller.dispatchEvent(new Event('scroll')); });
    expect(scroller.dataset.mapPanel).toBe('up');
    expect(grip.getAttribute('aria-expanded')).toBe('true');
    expect(grip.getAttribute('aria-label')).toBe(briefingText.gripDown);
    act(() => { handle()!.rest(); scroller.dispatchEvent(new Event('scroll')); });
    expect(scroller.dataset.mapPanel).toBe('rest');
  });
  it('never gets shorter than what is in view, so a block that goes away does not pull the page down', () => {
    const box = mount();
    const scroller = box.querySelector<HTMLElement>('[data-map-panel]')!;
    const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(700);
    act(() => { scroller.scrollTop = 220; scroller.dispatchEvent(new Event('scroll')); });
    height.mockRestore();
    expect((scroller.firstElementChild as HTMLElement).style.minHeight).toBe('920px');
  });
  it('brings a block into view with the focus on it', () => {
    const box = mount();
    act(() => handle()!.show('stop'));
    expect(document.activeElement).toBe(box.querySelector('[data-panel-block="stop"]'));
  });
  it('has no grip when there is nothing behind it to pull over', () => {
    expect(mount(true).querySelector('button[aria-expanded]')).toBeNull();
  });
});

describe('the height of the panel', () => {
  // happy-dom lays nothing out: every element with `data-h` is that high, under the ones before it in its box.
  const heightOf = (el: Element): number => (el instanceof HTMLElement && el.dataset.h ? Number(el.dataset.h) : [...el.children].reduce((sum, c) => sum + heightOf(c), 0));
  const topOf = (el: Element): number => {
    let top = 0;
    for (let e = el.previousElementSibling; e; e = e.previousElementSibling) top += heightOf(e);
    return el.parentElement?.closest('section') ? top + topOf(el.parentElement) : 0;
  };
  const blocksOf = (heights: number[]) => heights.map((h, i) => createElement('div', { key: i, 'data-h': h }));
  const draw = (moment: string, heights: number[], lead?: number) => act(() => root!.render(createElement(MapPanel, { behind: 'kaart', moment, ...(lead ? { lead: createElement('div', { 'data-h': lead }) } : {}) }, blocksOf(heights))));
  const map = (box: HTMLElement) => Number.parseInt(box.querySelector<HTMLElement>('.sticky')!.style.height, 10);
  let now = 0;
  const start = () => {
    now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(700);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return new DOMRect(0, topOf(this), 300, heightOf(this)); });
    const box = document.body.appendChild(document.createElement('div'));
    root = createRoot(box);
    return box;
  };
  afterEach(() => vi.restoreAllMocks());

  it('stays while a search brings blocks, and is chosen again after something you did', () => {
    const box = start();
    draw('zoeken', [80, 140, 400]);
    const first = map(box);
    now += 5000;
    draw('zoeken', [80, 140, 60, 60, 400]);
    expect(map(box)).toBe(first);
    draw('andere keuze', [80, 140, 60, 60, 400]);
    expect(map(box)).toBeLessThan(first);
  });
  it('a block that comes above the numbers takes its room from the map', () => {
    const box = start();
    draw('zoeken', [80, 140, 400]);
    const first = map(box);
    now += 5000;
    draw('zoeken', [80, 140, 400], 100);
    expect(map(box)).toBe(first - 112);
    draw('zoeken', [80, 140, 400]);
    expect(map(box)).toBe(first);
  });
});
