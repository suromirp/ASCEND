import { describe, expect, it } from 'vitest';
import { hideLooseSeparators } from './looseSeparator';

// Elements as far as this reads them: a place on the screen and a style.
function line(tops: { first: number; part: number; also: number }) {
  const sep = () => ({ style: { display: '' } });
  const seps = [sep(), sep()];
  const inner = { offsetTop: tops.part };
  const outerPart = { style: { flexBasis: '' }, offsetTop: tops.part, querySelector: () => seps[0], parentElement: { firstElementChild: { offsetTop: tops.first } } };
  const alsoPart = { style: { flexBasis: '' }, offsetTop: tops.also, querySelector: () => seps[1], parentElement: { firstElementChild: inner } };
  const el = { querySelectorAll: () => [outerPart, alsoPart] } as unknown as HTMLElement;
  hideLooseSeparators(el);
  return { seps: seps.map((s) => s.style.display), lines: [outerPart.style.flexBasis, alsoPart.style.flexBasis] };
}

describe('hideLooseSeparators', () => {
  it('everything on one line: every mark stays', () => {
    expect(line({ first: 0, part: 0, also: 0 })).toEqual({ seps: ['', ''], lines: ['', ''] });
  });

  it('"gemist · aangepast" on the next line together: only the first mark goes, and it keeps its line', () => {
    expect(line({ first: 0, part: 16, also: 16 })).toEqual({ seps: ['none', ''], lines: ['100%', ''] });
  });

  it('the last word wraps by itself: only its own mark goes', () => {
    expect(line({ first: 0, part: 0, also: 16 })).toEqual({ seps: ['', 'none'], lines: ['', '100%'] });
  });
});
