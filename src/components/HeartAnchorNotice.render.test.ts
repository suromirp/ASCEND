// @vitest-environment happy-dom
// De melding over een bijgesteld maximum: een mislukte opslag bij Terugzetten zegt dat er niets veranderd is, laat de
// melding staan en geeft de knop weer vrij (I-424). Nagemaakte getallen.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { afterEach } from 'vitest';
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

vi.mock('../state/AppDataContext', () => ({ useAppData: () => ({ settings, updateSettings: state.updateSettings }) }));
vi.mock('../storage/watchWorkouts', () => ({ syncWatchWorkouts: state.sync }));

const { HeartAnchorNotice } = await import('./HeartAnchorNotice');

describe('Melding over je maximum: Terugzetten', () => {
  it('zegt bij een mislukte opslag dat er niets veranderd is, houdt de melding en de knop vrij', async () => {
    state.updateSettings.mockRejectedValueOnce(new Error('opslag vol'));
    const { getByText, findByRole, queryByText } = render(createElement(HeartAnchorNotice));
    expect(getByText('Maximale hartslag bijgesteld')).toBeTruthy();
    fireEvent.click(getByText('Terugzetten'));
    const alert = await findByRole('alert');
    expect(alert.textContent).toBe('Terugzetten lukte niet. Er is niets veranderd.');
    expect(state.updateSettings).toHaveBeenCalledTimes(1);
    // De horlogeworkouts volgen alleen een terugzetting die gelukt is.
    expect(state.sync).not.toHaveBeenCalled();
    // De melding staat er nog en de knop werkt weer.
    await waitFor(() => expect(queryByText('Bezig…')).toBeNull());
    expect(getByText('Terugzetten')).toBeTruthy();
  });

  it('bij een gelukte terugzetting volgen de workouts op je horloge', async () => {
    state.updateSettings.mockResolvedValueOnce({});
    state.sync.mockResolvedValue(undefined);
    const { getByText } = render(createElement(HeartAnchorNotice));
    fireEvent.click(getByText('Terugzetten'));
    await waitFor(() => expect(state.sync).toHaveBeenCalledTimes(1));
  });
});
