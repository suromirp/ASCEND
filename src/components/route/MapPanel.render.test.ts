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
  it('brings a block into view with the focus on it', () => {
    const box = mount();
    act(() => handle()!.show('stop'));
    expect(document.activeElement).toBe(box.querySelector('[data-panel-block="stop"]'));
  });
  it('has no grip when there is nothing behind it to pull over', () => {
    expect(mount(true).querySelector('button[aria-expanded]')).toBeNull();
  });
});
