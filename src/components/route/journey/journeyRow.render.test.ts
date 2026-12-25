import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

// Today without a trek goal has no "Reis" row and no GR5 sheet, also with a dated main goal such
// as a race.
let trek = false;
vi.mock('./useHasTrekGoal', () => ({ useHasTrekGoal: () => trek }));
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings: { journeyOnToday: 'every-week' }, sessionLogs: [], goalMilestones: [{ goalId: 'g1' }],
    trainingGoals: [{ id: 'g1', name: 'Voorbeeld', status: 'active', priority: 'primary', targetDate: new Date(Date.now() + 20 * 7 * 864e5).toISOString().slice(0, 10), requirements: [] }],
  }),
}));
vi.mock('./usePackList', () => ({ usePackList: () => ({ items: [] }) }));

const { JourneyWeekCard } = await import('../../goals/JourneyWeekCard');
const html = () => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(JourneyWeekCard)));

describe('the Reis line on Vandaag', () => {
  it('without a trek as goal: nothing', () => {
    trek = false;
    expect(html()).toBe('');
  });

  it('with a trek: the line is there', () => {
    trek = true;
    expect(html()).toContain('Reis');
  });
});
