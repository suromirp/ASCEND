import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { JOURNEY_TASKS } from '../data/journeyTasks';
import { tasksForShelter } from '../engine/goals/journey';

// The journey planner with a late start: "Nu regelen" on top with tasks that were due earlier, with "was aan de
// beurt tot". Made-up state, clock fixed.
vi.useFakeTimers();
vi.setSystemTime(new Date('2026-11-16T07:30:00+01:00'));
const tasks = tasksForShelter(JOURNEY_TASKS, 'tent');
vi.mock('../components/route/journey/useJourney', () => ({
  useJourney: () => ({
    goalDate: '2027-03-15', state: undefined, derived: {}, pick: undefined, tasks, progress: { done: 0, total: tasks.length },
    tick: () => {}, untick: () => {}, boots: { kind: 'none' }, setBoots: () => {},
  }),
}));
vi.mock('../components/route/journey/usePackList', () => ({ usePackList: () => ({ items: [] }) }));
vi.mock('../components/route/journey/ShelterCheck', () => ({ ShelterCheck: () => null }));
vi.mock('../state/AppDataContext', () => ({ useAppData: () => ({ settings: {} }) }));

const { JourneyPage } = await import('./Journey');
const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(JourneyPage)));

describe('the Reisplanner at a late start', () => {
  it('starts with Nu regelen, not with a past month', () => {
    const first = html.indexOf('Nu regelen');
    expect(first).toBeGreaterThan(-1);
    expect(html).toContain('Deze taken waren eerder aan de beurt.');
    expect(html).toContain('was aan de beurt tot');
    expect(html).not.toContain('nog open');
    expect(html).not.toMatch(/juli 2026/i);
    // The first month group after "Nu regelen" is November or later.
    expect(html.indexOf('Nu regelen')).toBeLessThan(html.search(/november 2026|december 2026/i));
  });
});
