// @vitest-environment happy-dom
// Your choice of a way of training when storing works, fails, or fails twice in a row.
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlannedSession } from '../../../models/training';
import { flatVersionText } from '../../../text/flatVersion';

const answers: ((saved: boolean) => void)[] = [];
vi.mock('../../../storage/route/trainingPlace', () => ({ peekTrainingPlaces: () => ({ p1: 'run_treadmill' }), getTrainingPlace: async () => 'run_treadmill' }));
vi.mock('../../../storage/integrations/watchWorkouts', () => ({
  chooseTrainingPlace: async (_id: string, _date: string, _key: string, o: { onSaved: (saved: boolean) => void }) => { answers.push(o.onSaved); },
  clearTrainingPlaceChoice: async () => ({ cleared: true }),
}));
import { useChosenPlace } from './useChosenPlace';

const session: PlannedSession = { id: 'p1', templateId: 'tpl_hill_intervals', scheduledDate: '2026-11-12', weekStartDate: '2026-11-09', status: 'planned', order: 0 };
let root: Root;
let place: ReturnType<typeof useChosenPlace>;
function Probe() {
  const hook = useChosenPlace(session, session.scheduledDate);
  useEffect(() => { place = hook; });
  return null;
}
const choose = (key: string) => act(async () => place.choose(key));
const answer = (i: number, saved: boolean) => act(async () => answers[i](saved));

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  answers.length = 0;
  root = createRoot(document.createElement('div'));
  await act(async () => root.render(createElement(Probe)));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe('a choice in the Briefing', () => {
  it('shows at once and stays when it is stored', async () => {
    await choose('hill_blocks_flat');
    expect(place.stored).toBe('hill_blocks_flat');
    await answer(0, true);
    expect(place.stored).toBe('hill_blocks_flat');
    expect(place.failLine).toBeUndefined();
  });
  it('goes back to what was stored when that fails, and says so', async () => {
    await choose('hill_blocks_flat');
    await answer(0, false);
    expect(place.stored).toBe('run_treadmill');
    expect(place.failLine).toBe(flatVersionText.chooseFailed);
  });
  it('two quick taps that both fail end at what is really stored', async () => {
    await choose('hill_blocks_flat');
    await choose('stairmaster_intervals');
    await answer(0, false);
    expect(place.stored).toBe('stairmaster_intervals');
    expect(place.failLine).toBeUndefined();
    await answer(1, false);
    expect(place.stored).toBe('run_treadmill');
  });
  it('back to the advice clears the choice', async () => {
    await act(async () => place.back());
    expect(place.stored).toBeUndefined();
  });
});
