import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { markOf, ruleRecord } from '../../data/scheduleRules';
import { whyText } from '../../text/why';
import { AdviceSource } from './AdviceSource';

describe('where the proposal after a break comes from', () => {
  const html = renderToStaticMarkup(createElement(AdviceSource, { rule: 'afterBreak' }));

  it('calls it our advice, shows the mark of a choice and links the guideline', () => {
    expect(markOf('afterBreak')).toBe('choice');
    expect(html).toContain(whyText.advice.title);
    expect(html).toContain(whyText.advice.said.afterBreak);
    expect(html).toContain('href="https://doi.org/10.1519/SSC.0000000000000477"');
    expect(html).toContain('Caterisano 2019');
  });

  it('links the first source of the rule, the one its words are about', () => {
    expect(ruleRecord('afterBreak').sources[0].label).toBe('Caterisano 2019');
  });
});
