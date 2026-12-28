import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RouteSearchModel } from './search/routeSearchModel';
import { OtherLoop, OtherLoopRows } from './OtherLoop';
import { RouteMap } from './RouteMap';

vi.mock('../core/motion', () => ({ useMotionMode: () => 'full' }));

// The button "Andere route" under the loop, without DOM. Only the part of the model it reads.
const other = (over: Partial<RouteSearchModel['other']> = {}): RouteSearchModel => ({ other: { available: true, busy: false, failLine: '', note: '', pick: () => undefined, retry: undefined, ...over } }) as RouteSearchModel;
const html = (m: RouteSearchModel) => renderToStaticMarkup(createElement(OtherLoop, { model: m }));

describe('the button Andere route', () => {
  it('is there under a loop over paths, in sentence case and 44 px high', () => {
    const out = html(other());
    expect(out).toContain('Andere route');
    expect(out).toContain('min-h-[44px]');
    expect(out).not.toContain('uppercase');
  });

  it('is not there for a loop that goes there and back', () => {
    expect(html(other({ available: false }))).toBe('');
  });

  it('says while searching how long it takes at most and then cannot again', () => {
    const out = html(other({ busy: true }));
    expect(out).toContain('Een andere route zoeken. Dat duurt hoogstens 30 seconden.');
    expect(out).toContain('disabled');
  });

  it('shows on failure the line with Opnieuw', () => {
    const out = html(other({ failLine: 'De routeplanner antwoordde niet op tijd. De route blijft zoals hij was.', retry: () => undefined }));
    expect(out).toContain('De route blijft zoals hij was.');
    expect(out).toContain('Opnieuw');
  });

  it('shows what is different about the loop when there was nothing in that direction', () => {
    expect(html(other({ note: 'Naar het oosten liggen binnen 3 km geen paden of hellingen.' }))).toContain('Naar het oosten liggen binnen 3 km geen paden of hellingen.');
  });

  it('Zonder punt is only there if the loop goes past a point', () => {
    expect(html(other())).not.toContain('Zonder punt');
    expect(html(other({ viaActive: true }))).toContain('Zonder punt');
  });
});

describe('the sheet Andere route: Soort and Via een punt', () => {
  const rows = renderToStaticMarkup(createElement(OtherLoopRows, { pick: () => undefined }));

  it('has the group Soort with three rows and the row Via een punt, each with a line of help', () => {
    for (const word of ['Soort', 'Langs water', 'Door bos of groen', 'Meer onverhard', 'Via een punt', 'Je tikt op de kaart']) expect(rows).toContain(word);
    expect(rows).toContain('Een nieuwe route langs rivieren, kanalen en plassen.');
    expect(rows).not.toMatch(/Simpel|Avontuurlijk/);
    expect(rows.match(/min-h-\[56px\]/g)!.length).toBeGreaterThanOrEqual(6);
  });
});

describe('the map in choosing mode', () => {
  const props = { routes: [], chosen: undefined, base: 'dark' as never, onChoose: () => undefined, onStart: async () => ({ ok: false as const, line: '' }) };
  const map = (viaPick?: { onApply: () => void; onCancel: () => void }) => renderToStaticMarkup(createElement(RouteMap, { ...props, full: true, ...(viaPick ? { viaPick } : {}) }));

  it('says Tik where the loop must pass and offers Annuleren, without Start hier', () => {
    const out = map({ onApply: () => undefined, onCancel: () => undefined });
    expect(out).toContain('Tik waar de route langs moet');
    expect(out).toContain('Annuleren');
    expect(out).not.toContain('Start hier');
  });

  it('outside choosing mode there is no line and no Annuleren', () => {
    const out = map();
    expect(out).not.toContain('Tik waar de route langs moet');
    expect(out).not.toContain('Annuleren');
  });
});
