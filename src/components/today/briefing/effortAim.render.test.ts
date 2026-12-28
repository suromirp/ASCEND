import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BriefingHeart } from '../../../engine/today/briefing/briefingModel';
import { panelFigures } from '../../../engine/today/briefing/briefingFigures';
import { EffortCard } from './PanelParts';
import { WithoutRouteGround } from './WithoutRoute';

// The same number leads on the card and, without a route, where the map was.
const none = () => undefined;
const heartWith = (pace: string, aim: BriefingHeart['aim']): BriefingHeart => ({ facts: [{ value: '35 min', label: 'totaal' }, { value: pace, label: 'per km' }], zone: 2, steps: false, zones: { rows: [{ zone: 2, bpm: '138 tot 152 bpm', today: true }], source: [], ownHr: true }, ...(aim ? { aim } : {}) });
const both = (heart: BriefingHeart) => {
  const figures = panelFigures(heart.facts);
  return [
    renderToStaticMarkup(createElement(EffortCard, { heart, figures, plan: undefined, onZones: none, onSteps: none })),
    renderToStaticMarkup(createElement(WithoutRouteGround, { heart, figures, plan: undefined, label: 'x', hill: false, onZones: none, onSteps: none, onSearch: none })),
  ];
};
const large = (html: string) => /font-semibold[^>]*>(\d+ tot \d+|[^<]*\d:\d\d[^<]*)</.exec(html)?.[1];

describe('what leads on the card of an easy run', () => {
  it('your heart rate, once, with the estimate under it', () => {
    for (const html of both(heartWith('6:55 tot 7:55', { lead: '138 tot 152', line: 'SOURCE' }))) {
      expect(large(html)).toBe('138 tot 152');
      // In sight; the label for a screen reader names it as well.
      expect(html.match(/>[^<]*138 tot 152/g)?.length).toBe(1);
      expect(html).toContain('SOURCE');
    }
  });
  it('the measured pace, with your heart rate under it', () => {
    for (const html of both(heartWith('rond 7:45', { line: 'SOURCE' }))) {
      expect(large(html)).toBe('rond 7:45');
      expect(html).toContain('138 tot 152 bpm');
      expect(html).toContain('SOURCE');
    }
  });
});
