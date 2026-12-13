import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WeightPicker } from './GymProfileSettings';
import { chipValues } from '../engine/gymProfileEdit';

describe('WeightPicker: een eigen gewicht zegt dat je het kunt weghalen (I-377)', () => {
  it('een eigen gewicht heeft de woorden eigen en weghalen, geen kruisje', () => {
    const list = [1, 2.5, 5, 7];
    const custom = chipValues('plates', list).filter((c) => c.custom).map((c) => c.value);
    expect(custom.length).toBeGreaterThan(0);
    const html = renderToStaticMarkup(createElement(WeightPicker, { kind: 'plates', list, onChange: () => {} }));
    expect(html).toContain('eigen, weghalen');
    expect(html).toContain('7 kg, eigen gewicht, weghalen');
    const chip = html.slice(html.indexOf('7 kg, eigen gewicht'), html.indexOf('</button>', html.indexOf('7 kg, eigen gewicht')));
    expect(chip).not.toContain('<svg');
  });
});
