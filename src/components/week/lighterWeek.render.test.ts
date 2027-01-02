// @vitest-environment happy-dom
// The sheet "Voorstel voor je week": Akkoord writes the move or the skip, a failure is said, Liever niet writes
// nothing, and the training under Akkoord stays the one of the tap.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { PlannedSession } from '../../models/training';
import type { LighterWeekPlan } from '../../engine/week/lighterWeek';
import type { MoveSuggestion } from '../../engine/week/moveSuggestions';
import { buildDefaultProgramData } from '../../data/defaultProgram';

const { templates } = buildDefaultProgramData();
const row = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: '2026-11-02', status: 'planned', order: 0 });
const legs = row('legs', 'tpl_lower_a', '2026-11-04');
const easy = row('easy', 'tpl_easy_run', '2026-11-05');
const name = (id: string) => templates.find((t) => t.id === id)!.name;
const proposal = { changes: [{ sessionId: 'legs', templateName: name('tpl_lower_a'), fromDate: '2026-11-04', toDate: '2026-11-06' }], reason: 'x', resolved: true } as unknown as MoveSuggestion['proposal'];
const move: LighterWeekPlan = { weekStart: '2026-11-02', session: legs, today: true, move: { date: '2026-11-06', free: true, note: 'Lege dag', proposal } };
const skip: LighterWeekPlan = { weekStart: '2026-11-02', session: legs, today: true, leave: { why: 'only', kind: 'legs' } };

const app = vi.hoisted(() => ({ refresh: vi.fn(async () => undefined), applyProposal: vi.fn(), commitPlanChange: vi.fn(), showFailure: vi.fn(), respondToAdvice: vi.fn(), now: { plan: undefined as unknown, sessions: [] as unknown[] } }));
vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({
    applyProposal: app.applyProposal, commitPlanChange: app.commitPlanChange, showFailure: app.showFailure, respondToAdvice: app.respondToAdvice, refresh: app.refresh,
    plannedSessions: app.now.sessions, templates, templateById: new Map(templates.map((t) => [t.id, t])), program: {}, settings: {}, lighterWeekNow: () => app.now.plan,
  }),
}));
vi.mock('../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../integrations/useWellness', () => ({ useTodayWatch: () => ({ rule: undefined }) }));

const { LighterWeekSheet, LighterWeekRow } = await import('./LighterWeek');

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined); app.now.plan = move; app.now.sessions = [legs, easy]; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); app.applyProposal.mockReset(); app.commitPlanChange.mockReset(); app.showFailure.mockReset(); app.respondToAdvice.mockReset(); app.refresh.mockClear(); });

describe('Voorstel voor je week', () => {
  it('shows the reason only for a training of today, the later day and both rows of days', () => {
    const { getByText, queryByText, unmount } = render(createElement(LighterWeekSheet, { plan: move, reason: 'tired', onClose: () => undefined }));
    expect(getByText(`Je voelt je moe. ${name('tpl_lower_a')} past ook vrijdag.`)).toBeTruthy();
    expect(getByText('Nu')).toBeTruthy();
    expect(getByText('Daarna')).toBeTruthy();
    expect(queryByText('Zelf aanpassen')).toBeNull();
    unmount();
    const later = render(createElement(LighterWeekSheet, { plan: { ...move, today: false }, reason: 'tired', onClose: () => undefined }));
    expect(later.getByText(`${name('tpl_lower_a')} past ook vrijdag.`)).toBeTruthy();
  });

  it('Akkoord writes the move of Verplaatsen and nothing else', async () => {
    app.applyProposal.mockResolvedValueOnce(undefined);
    const onClose = vi.fn();
    const { getByText } = render(createElement(LighterWeekSheet, { plan: move, onClose }));
    fireEvent.click(getByText('Akkoord'));
    await waitFor(() => expect(app.applyProposal).toHaveBeenCalledWith(proposal));
    expect(app.commitPlanChange).not.toHaveBeenCalled();
    expect(app.showFailure).not.toHaveBeenCalled();
  });

  it('Akkoord on skipping writes one removal, with a title that says what happened', async () => {
    app.commitPlanChange.mockResolvedValueOnce(true);
    app.now.plan = skip;
    const { getByText } = render(createElement(LighterWeekSheet, { plan: skip, onClose: () => undefined }));
    expect(getByText(`${name('tpl_lower_a')} past later deze week niet meer, dus je kunt hem overslaan.`)).toBeTruthy();
    expect(getByText('Het is deze week je enige krachttraining voor je benen. Sla je hem over, dan telt hij niet als gemist.')).toBeTruthy();
    fireEvent.click(getByText('Akkoord'));
    await waitFor(() => expect(app.commitPlanChange).toHaveBeenCalledTimes(1));
    const [written, title] = app.commitPlanChange.mock.calls[0];
    expect(written.trigger).toBe('week_floor');
    expect(written.changes.map((c: { plannedSessionId: string; action: string }) => [c.plannedSessionId, c.action])).toEqual([['legs', 'remove']]);
    expect(title).toBe(`${name('tpl_lower_a')} overgeslagen`);
    expect(app.applyProposal).not.toHaveBeenCalled();
  });

  it.each([
    ['the week changed in the meantime', () => app.commitPlanChange.mockResolvedValueOnce(false), 'Je week is intussen veranderd. Kijk wat er nu staat.'],
    ['the write failed', () => app.commitPlanChange.mockRejectedValueOnce(new Error('QuotaExceededError')), 'Er ging iets mis bij het opslaan. Probeer het zo nog eens.'],
  ])('says that nothing changed when %s', async (_name, arrange, line) => {
    arrange();
    app.now.plan = skip;
    const { getByText } = render(createElement(LighterWeekSheet, { plan: skip, onClose: () => undefined }));
    fireEvent.click(getByText('Akkoord'));
    await waitFor(() => expect(app.showFailure).toHaveBeenCalledWith('Niets veranderd.', line));
    expect(app.showFailure).toHaveBeenCalledTimes(1);
  });

  it('a move that fails says so too', async () => {
    app.applyProposal.mockRejectedValueOnce(new Error('QuotaExceededError'));
    const { getByText } = render(createElement(LighterWeekSheet, { plan: move, onClose: () => undefined }));
    fireEvent.click(getByText('Akkoord'));
    await waitFor(() => expect(app.showFailure).toHaveBeenCalledWith('Niets veranderd.', 'Er ging iets mis bij het opslaan. Probeer het zo nog eens.'));
    // The plan is read again, so a training that is gone does not stay on the screen.
    await waitFor(() => expect(app.refresh).toHaveBeenCalledTimes(1));
  });

  it.each([
    ['the training got its log or another became the subject', { weekStart: '2026-11-02', session: easy, today: false, leave: { why: 'only', kind: 'endurance' } }],
    ['the later day is another one now', { ...move, move: { ...move.move!, date: '2026-11-07' } }],
    ['nothing is open any more', undefined],
  ])('Akkoord writes nothing when %s, and says the week changed', async (_name, now) => {
    app.now.plan = now;
    const { getByText } = render(createElement(LighterWeekSheet, { plan: move, onClose: () => undefined }));
    fireEvent.click(getByText('Akkoord'));
    await waitFor(() => expect(app.showFailure).toHaveBeenCalledWith('Niets veranderd.', 'Je week is intussen veranderd. Kijk wat er nu staat.'));
    expect(app.applyProposal).not.toHaveBeenCalled();
    expect(app.commitPlanChange).not.toHaveBeenCalled();
  });

  it('Liever niet writes nothing', () => {
    const { getByText } = render(createElement(LighterWeekSheet, { plan: move, onClose: () => undefined }));
    fireEvent.click(getByText('Liever niet'));
    expect(app.applyProposal).not.toHaveBeenCalled();
    expect(app.commitPlanChange).not.toHaveBeenCalled();
    expect(app.respondToAdvice).not.toHaveBeenCalled();
  });

  it('the open sheet keeps the training of the tap when the plan below it moves on', async () => {
    const view = render(createElement(LighterWeekRow, {}));
    fireEvent.click(view.getByText('Druk of moe'));
    expect(view.getByText(`${name('tpl_lower_a')} past ook vrijdag.`)).toBeTruthy();
    // The plan refreshes: the next open training would now be the subject.
    app.now.plan = { weekStart: '2026-11-02', session: easy, today: false, leave: { why: 'only', kind: 'endurance' } } satisfies LighterWeekPlan;
    app.now.sessions = [{ ...legs, scheduledDate: '2026-11-06' }, easy];
    view.rerender(createElement(LighterWeekRow, {}));
    expect(view.getByText(`${name('tpl_lower_a')} past ook vrijdag.`)).toBeTruthy();
    // No plan at all any more: the sheet still stands until it closes itself, and Akkoord writes nothing stale.
    app.now.plan = undefined;
    view.rerender(createElement(LighterWeekRow, {}));
    expect(view.queryByText('Voorstel voor je week')).toBeTruthy();
    fireEvent.click(view.getByText('Akkoord'));
    await waitFor(() => expect(app.showFailure).toHaveBeenCalledWith('Niets veranderd.', 'Je week is intussen veranderd. Kijk wat er nu staat.'));
    expect(app.applyProposal).not.toHaveBeenCalled();
  });
});
