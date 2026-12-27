// @vitest-environment happy-dom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { markOf, ruleRecord } from '../../data/scheduleRules';
import type { Advice } from '../../engine/today/adviceEngine';
import { whyText } from '../../text/why';

vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({ respondToAdvice: vi.fn(), showFailure: vi.fn(), plannedSessions: [], templates: [], program: null, planPreviewPass: (s: unknown) => s, sessionLogs: [], settings: {}, trainingGoals: [], injuryNotes: [] }),
}));
vi.mock('../body/useLegFatigueInputs', () => ({ useLegFatigueInputs: () => ({}) }));
vi.mock('../body/useLegMoveNote', () => ({ useLegMoveNotes: () => [] }));

const { AdviceSource } = await import('./AdviceSource');
const { ProposalSheet } = await import('./ProposalSheet');
const { AdviceItem } = await import('../today/CoachCard');

const advice: Advice = { id: 'reentry:1', trigger: 'plan_update', ruleId: 'REENTRY', title: 'Rustiger instap', effect: 'x', why: 'y', priority: 1, rule: 'afterBreak' };

afterEach(cleanup);

describe('where the proposal after a break comes from', () => {
  const html = renderToStaticMarkup(createElement(AdviceSource, { rule: 'afterBreak' }));

  it('calls it our advice, shows the mark of a choice and links the guideline', () => {
    expect(markOf('afterBreak')).toBe('choice');
    expect(html).toContain(whyText.advice.title);
    expect(html).toContain(whyText.advice.said.afterBreak);
    expect(html).toContain('href="https://doi.org/10.1519/SSC.0000000000000477"');
    expect(html).toContain(`${whyText.source.readGuideline}, Caterisano 2019`);
  });

  it('links the first source of the rule, the one its words are about', () => {
    expect(ruleRecord('afterBreak').sources[0].label).toBe('Caterisano 2019');
  });

  it('stands in the proposal, and on the card only behind "Waarom?"', () => {
    const sheet = render(createElement(ProposalSheet, { advice, onClose: () => undefined }));
    expect(sheet.queryByText(whyText.advice.title)).not.toBeNull();
    cleanup();
    const card = render(createElement(AdviceItem, { advice, primary: true }));
    expect(card.queryByText(whyText.advice.title)).toBeNull();
    fireEvent.click(card.getByText('Waarom?'));
    expect(card.queryByText(whyText.advice.title)).not.toBeNull();
  });

  it('an advice without a rule says nothing about a source', () => {
    const sheet = render(createElement(ProposalSheet, { advice: { ...advice, rule: undefined }, onClose: () => undefined }));
    expect(sheet.queryByText(whyText.advice.title)).toBeNull();
  });
});
