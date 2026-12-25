// @vitest-environment happy-dom
// Akkoord or Liever niet that fails says so. Before, the sheet closed as if it had worked.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { PLAN_CHANGED_MEANWHILE } from '../../storage/week/planChangeWrite';
import type { Advice } from '../../engine/today/adviceEngine';
import type { PlannedSession } from '../../models/training';
import { buildDefaultProgramData } from '../../data/defaultProgram';

const row: PlannedSession = { id: 'a', templateId: 'tpl_easy_run', scheduledDate: '2027-03-24', weekStartDate: '2027-03-22', status: 'planned', order: 0 };
const { templates } = buildDefaultProgramData();
const app = vi.hoisted(() => ({ respondToAdvice: vi.fn(), commitPlanChange: vi.fn(), showFailure: vi.fn() }));
vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({ ...app, plannedSessions: [row], templates, program: null, planPreviewPass: (s: unknown) => s, sessionLogs: [], settings: {}, trainingGoals: [], injuryNotes: [] }),
}));
vi.mock('../body/useLegFatigueInputs', () => ({ useLegFatigueInputs: () => ({}) }));
vi.mock('../body/useLegMoveNote', () => ({ useLegMoveNotes: () => [] }));

const { ProposalSheet } = await import('./ProposalSheet');
const { MergeProposalSheet } = await import('../history/MergeProposal');
const { AdviceItem } = await import('../today/CoachCard');

const advice: Advice = {
  id: 'test-due:1', trigger: 'plan_update', ruleId: 'TEST-DUE', title: 'Tijd voor een test', effect: 'x', why: 'y', priority: 1,
  proposal: { id: 'p', trigger: 'week_floor', issue: 'x', changes: [{ plannedSessionId: 'a', action: 'remove', fromDate: '2027-03-24', toDate: '2027-03-24' }], alternatives: [], consequences: '', explanation: '', createdAt: '2027-03-22T08:00:00.000Z' },
};

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); Object.values(app).forEach((f) => f.mockReset()); });

describe('a proposal that cannot be answered', () => {
  it.each([
    ['Akkoord', new Error('QuotaExceededError'), 'Er ging iets mis bij het opslaan. Probeer het zo nog eens.'],
    ['Akkoord', new Error(PLAN_CHANGED_MEANWHILE), 'Je week is intussen veranderd. Kijk wat er nu staat.'],
    ['Liever niet', new Error('QuotaExceededError'), 'Je antwoord is niet bewaard. Probeer het zo nog eens.'],
  ])('%s from the sheet in Week', async (button, error, line) => {
    app.respondToAdvice.mockRejectedValueOnce(error);
    const onClose = vi.fn();
    const { getByText } = render(createElement(ProposalSheet, { advice, onClose }));
    fireEvent.click(getByText(button));
    await waitFor(() => expect(app.showFailure).toHaveBeenCalledWith('Dat lukte niet.', line));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('Alleen het belangrijkste, a merge and topping up say that nothing changed', async () => {
    app.commitPlanChange.mockRejectedValueOnce(new Error('QuotaExceededError'));
    const { getByText } = render(createElement(MergeProposalSheet, { advice, onClose: () => undefined, failed: 'Niets veranderd.' }));
    fireEvent.click(getByText('Akkoord'));
    await waitFor(() => expect(app.showFailure).toHaveBeenCalledWith('Niets veranderd.', 'Er ging iets mis bij het opslaan. Probeer het zo nog eens.'));
    expect(app.showFailure).toHaveBeenCalledTimes(1);
  });

  it('the advice on Vandaag says it in its own sheet and can be answered again', async () => {
    app.respondToAdvice.mockRejectedValueOnce(new Error('QuotaExceededError'));
    const { getByText, findByRole } = render(createElement(AdviceItem, { advice, primary: true }));
    fireEvent.click(getByText('Akkoord'));
    expect((await findByRole('alert')).textContent).toBe('Dat lukte niet. Er ging iets mis bij het opslaan. Probeer het zo nog eens.');
    expect((getByText('Akkoord').closest('button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('an advice that disappears because the week changed says so in the notice that stays', async () => {
    let gone = () => undefined as void;
    app.respondToAdvice.mockImplementationOnce(async () => { gone(); throw new Error(PLAN_CHANGED_MEANWHILE); });
    const onOutdated = vi.fn();
    const { getByText, unmount } = render(createElement(AdviceItem, { advice, primary: true, onOutdated }));
    gone = unmount;
    fireEvent.click(getByText('Akkoord'));
    await waitFor(() => expect(app.showFailure).toHaveBeenCalledWith('Dat lukte niet.', 'Je week is intussen veranderd. Kijk wat er nu staat.'));
    // The sheet around it closes, or it would cover that notice.
    expect(onOutdated).toHaveBeenCalledTimes(1);
  });

  it('says nothing when it worked', async () => {
    app.respondToAdvice.mockResolvedValueOnce(undefined);
    const onClose = vi.fn();
    const { getByText } = render(createElement(ProposalSheet, { advice, onClose }));
    fireEvent.click(getByText('Akkoord'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(app.showFailure).not.toHaveBeenCalled();
  });
});
