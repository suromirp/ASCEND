// @vitest-environment happy-dom
import { describe, expect, it, vi, afterEach } from 'vitest';
import { createElement } from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';

afterEach(cleanup);

const state = vi.hoisted(() => ({ updateSettings: vi.fn(), sync: vi.fn() }));
const settings = {
  heartRate: { lthr: 170, maxHr: 194 },
  heartRateHistory: [
    { field: 'maxHr', value: 190, source: 'zelf', changedOn: '2026-12-01', baseline: true },
    { field: 'maxHr', value: 194, source: 'intervals.icu', measuredOn: '2026-12-12', changedOn: '2026-12-13', auto: true },
  ],
};

vi.mock('../../state/AppDataContext', () => ({ useAppData: () => ({ settings, updateSettings: state.updateSettings }) }));
vi.mock('../../storage/integrations/watchWorkouts', () => ({ syncWatchWorkouts: state.sync }));

const { HeartAnchorNotice } = await import('./HeartAnchorNotice');

describe('Notice about a heart rate that adjusted itself: going back', () => {
  it('says on a failed save that nothing changed, keeps the notice and leaves the button free', async () => {
    state.updateSettings.mockRejectedValueOnce(new Error('opslag vol'));
    const { getByText, findByRole, queryByText } = render(createElement(HeartAnchorNotice));
    expect(getByText('Je hartslag bijgesteld')).toBeTruthy();
    fireEvent.click(getByText('Zet terug naar 190'));
    const alert = await findByRole('alert');
    expect(alert.textContent).toBe('Terugzetten lukte niet. Er is niets veranderd.');
    expect(state.updateSettings).toHaveBeenCalledTimes(1);
    // The watch workouts only follow a restore that succeeded.
    expect(state.sync).not.toHaveBeenCalled();
    // The notice is still there and the button works again.
    await waitFor(() => expect(queryByText('Bezig…')).toBeNull());
    expect(getByText('Zet terug naar 190')).toBeTruthy();
  });

  it('after a successful restore the workouts on your watch follow', async () => {
    state.updateSettings.mockResolvedValueOnce({});
    state.sync.mockResolvedValue(undefined);
    const { getByText } = render(createElement(HeartAnchorNotice));
    fireEvent.click(getByText('Zet terug naar 190'));
    await waitFor(() => expect(state.sync).toHaveBeenCalledTimes(1));
  });
});
