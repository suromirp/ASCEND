import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LongRunWeeks } from './LongRunWeeks';

describe('the long run week by week', () => {
  const html = renderToStaticMarkup(createElement(LongRunWeeks, { weeks: [
    { week: '2027-01-04', was: 60, now: 60 }, { week: '2027-01-11', was: 90, now: 75 }, { week: '2027-01-18', was: 60, race: true }, { week: '2027-01-25', now: 40 }, { week: '2027-02-01' }, { week: '2027-02-08', was: 62, now: 60 },
  ] }));

  it('says in words what the bars show', () => {
    for (const line of ['60 minuten.', '75 minuten, nu 90.', 'geen lange loop, nu 60 minuten. Wedstrijd.', '40 minuten, nu geen lange loop.', 'geen lange loop.']) expect(html).toContain(line);
  });

  it('draws the plan of now and the plan after Akkoord on one scale, with an outline only where they really differ', () => {
    expect([...html.matchAll(/height:(\d+)px;border-color/g)].map((m) => Number(m[1]))).toEqual([72, 48]);
    expect(html).toContain('90 min');
    expect([...html.matchAll(/height:(\d+)px;background/g)].map((m) => Number(m[1]))).toEqual([48, 60, 32, 48]);
  });
});
