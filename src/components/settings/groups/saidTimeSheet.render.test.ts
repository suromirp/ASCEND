// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { AppSettings } from '../../../storage/settings/databaseSettings';

afterEach(cleanup);

const data = vi.hoisted(() => ({ settings: {} as AppSettings, stored: vi.fn(async (_patch: Partial<AppSettings>) => undefined) }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: data.settings, updateSettings: data.stored }) }));

const { SaidTimeSheet } = await import('./GoalSheets');

describe('the time from the start', () => {
  it('can be typed over digit by digit, and only a whole time is stored', () => {
    data.settings = { saidRaceTime: { date: '2027-01-11', km: 10, minutes: 55 } } as AppSettings;
    render(createElement(SaidTimeSheet, { onClose: () => undefined }));
    const field = document.querySelector('input')!;
    expect(field.value).toBe('55:00');
    fireEvent.change(field, { target: { value: '' } });
    expect(field.value).toBe('');
    for (const digit of '4830') fireEvent.change(field, { target: { value: `${field.value}${digit}` } });
    expect(field.value).toBe('48:30');
    expect(data.stored).toHaveBeenLastCalledWith({ saidRaceTime: { date: '2027-01-11', km: 10, minutes: 48.5 } });
    for (const [patch] of data.stored.mock.calls) expect(patch.saidRaceTime).toBeDefined();
  });
});
