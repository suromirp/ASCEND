// Het voorstel Minder hoogtemeters in het blad Route (I-399): de vraag, de manieren, Akkoord en Niet nu, en na Akkoord Terugzetten.
import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RouteAscentAsk } from './RouteClimbRows';

const fns = { accept: () => undefined, later: () => undefined, undo: () => undefined };

describe('RouteAscentAsk', () => {
  it('toont de vraag, de manieren en twee knoppen in zinsletters', () => {
    const html = renderToStaticMarkup(createElement(RouteAscentAsk, { ascent: { ...fns, view: { kind: 'offer', from: 300, to: 120, question: 'Hier haal je ongeveer 120 m; de training vraagt 300 m. Vraag voor deze training 120 m?', ways: ['Dezelfde helling herhalen: 45 m boven je plek, 7 keer op en neer.'] } } }));
    expect(html).toContain('Minder hoogtemeters');
    expect(html).toContain('Vraag voor deze training 120 m?');
    expect(html).toContain('Of haal ze toch:');
    expect(html).toContain('7 keer op en neer');
    expect(html).toContain('>Akkoord<');
    expect(html).toContain('>Niet nu<');
    expect(html).not.toMatch(/[–—]/);
  });
  it('laat Of haal ze toch weg zonder manieren, en toont na Akkoord Terugzetten', () => {
    const offer = renderToStaticMarkup(createElement(RouteAscentAsk, { ascent: { ...fns, view: { kind: 'offer', from: 300, to: 120, question: 'q', ways: [] } } }));
    expect(offer).not.toContain('Of haal ze toch');
    const done = renderToStaticMarkup(createElement(RouteAscentAsk, { ascent: { ...fns, view: { kind: 'lowered', from: 300, to: 120, line: 'De training vraagt voor nu 120 m in plaats van 300 m.' } } }));
    expect(done).toContain('in plaats van 300 m');
    expect(done).toContain('>Terugzetten<');
    expect(done).not.toContain('>Akkoord<');
  });
});
