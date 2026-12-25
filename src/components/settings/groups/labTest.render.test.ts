// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import type { AppSettings } from '../../../storage/settings/databaseSettings';

afterEach(cleanup);

const settings = { heartRate: { lthr: 176 } } as AppSettings;
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings }) }));

const { LabTestSheet } = await import('./ThresholdSheets');

function fill(root: HTMLElement) {
  const [second, first] = [...root.querySelectorAll<HTMLInputElement>('input[inputmode="numeric"]')];
  fireEvent.change(root.querySelector('input[type="date"]')!, { target: { value: '2026-10-10' } });
  fireEvent.change(second, { target: { value: '171' } });
  fireEvent.change(first, { target: { value: '148' } });
}

describe('the lab test sheet', () => {
  it('stores nothing before Akkoord, and then both thresholds with the method', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const view = render(createElement(LabTestSheet, { save, onClose: () => undefined }));
    const button = view.getByText('Akkoord') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fill(document.body);
    expect(view.getByText('139 tot 148 bpm')).toBeTruthy();
    fireEvent.click(view.getByText('Modified Dmax'));
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(button);
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const patch = save.mock.calls[0][0](settings);
    expect(patch.heartRate).toEqual({ lthr: 171, lt1Hr: 148 });
    expect(patch.heartRateHistory.at(-2)).toMatchObject({ value: 171, source: 'labtest', method: 'modifiedDmax', measuredOn: '2026-10-10' });
  });

  it('says so when saving failed, and the button works again', async () => {
    const save = vi.fn().mockRejectedValue(new Error('vol'));
    const view = render(createElement(LabTestSheet, { save, onClose: () => undefined }));
    fill(document.body);
    fireEvent.click(view.getByText('Akkoord'));
    expect((await view.findByRole('alert')).textContent).toBe('Bewaren lukte niet. Er is niets veranderd.');
    expect((view.getByText('Akkoord') as HTMLButtonElement).disabled).toBe(false);
  });
});
