import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ruleRecord, type AdviceRule } from '../../data/scheduleRules';
import { loadInEnglish } from '../../test/english';
import { whyText } from '../../text/why';
import { ProposalPoints } from './ProposalPoints';

const RULES: AdviceRule[] = ['lastRun', 'keepHard', 'spread', 'moreBlocks'];

describe('the points of a proposal', () => {
  it('names with every point how sure it is, what research says and its first source', () => {
    for (const rule of RULES) {
      const html = renderToStaticMarkup(createElement(ProposalPoints, { points: [{ rule, text: 'Je laatste loop is later.' }] }));
      expect(html).toContain('Je laatste loop is later.');
      expect(html).toContain(rule === 'lastRun' ? whyText.mark.fits : whyText.mark.choice);
      expect(html).toContain(whyText.advice.said[rule]);
      expect(html).toContain(`href="${ruleRecord(rule).sources[0].url}"`);
      // Nothing here is proven, so the proposal never says so.
      expect(html).not.toContain(whyText.mark.backed);
    }
  });

  it('is Dutch as a whole in the English app, like the proposal around it', async () => {
    const points = RULES.map((rule) => ({ rule, text: 'Punt.' }));
    const dutch = renderToStaticMarkup(createElement(ProposalPoints, { points }));
    const english = await loadInEnglish(() => import('./ProposalPoints'));
    expect(renderToStaticMarkup(createElement(english.ProposalPoints, { points }))).toBe(dutch);
  });
});
