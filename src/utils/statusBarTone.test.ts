import { describe, expect, it } from 'vitest';
import { barLook, stripOf, toneOf } from './statusBarTone';

const BAR = 36;
type Fake = Element & { parent?: Fake };

// Elements as far as this reads them: a band with its place on the screen, and things inside it.
const band = (top: number, height: number, variant = 'low'): Fake => {
  const el = { dataset: { variant }, getBoundingClientRect: () => ({ top, bottom: top + height }) } as unknown as Fake;
  el.closest = (() => el) as Fake['closest'];
  return el;
};
const within = (parent: Fake): Fake => ({ closest: () => parent }) as unknown as Fake;
const loose = (): Fake => ({ closest: () => null }) as unknown as Fake;
const layerOf = (...els: Fake[]): Element => ({ contains: (e: Element) => els.includes(e as Fake) }) as unknown as Element;

describe('toneOf', () => {
  it('the sky at the top of a page: dark icons', () => {
    const b = band(0, 200);
    expect(toneOf([within(b), b], BAR)).toBe('sky');
  });

  it('a dimmed sheet over that same sky: white icons', () => {
    expect(toneOf([loose(), band(0, 200)], BAR)).toBe('page');
  });

  it('turns when the ridge of the band reaches the bar, not only when the band is gone', () => {
    expect(toneOf([band(-116, 200)], BAR)).toBe('sky');
    expect(toneOf([band(-117, 200)], BAR)).toBe('page');
    // The ridge of a tall band is higher.
    expect(toneOf([band(-101, 200, 'tall')], BAR)).toBe('page');
  });

  it('nothing found counts as page', () => {
    expect(toneOf([], BAR)).toBe('page');
  });
});

describe('stripOf', () => {
  it('open at the top, then the sky, then the page', () => {
    const at = (top: number) => {
      const b = band(top, 200);
      return stripOf(layerOf(b), [b], BAR);
    };
    expect([at(0), at(-20), at(-150)]).toEqual(['open', 'sky', 'page']);
  });

  it('a sheet over the page does not darken the sky below it', () => {
    const b = band(0, 200);
    expect(stripOf(layerOf(b), [loose(), b], BAR)).toBe('open');
  });

  it('a screen without a band is page from the start', () => {
    const card = loose();
    expect(stripOf(layerOf(card), [card], BAR)).toBe('page');
  });
});

describe('barLook', () => {
  it('dark icons only on the light sky; before the first look the bar counts as sky', () => {
    expect(barLook({ sky: 'day' })).toEqual({ token: '--color-sky-top', whiteIcons: false });
    expect(barLook({ bar: 'sky', sky: 'day' }).whiteIcons).toBe(false);
    expect(barLook({ bar: 'sky', sky: 'night' }).whiteIcons).toBe(true);
    expect(barLook({ bar: 'page', sky: 'day' })).toEqual({ token: '--color-bg', whiteIcons: true });
  });
});
