// @vitest-environment happy-dom
import { createElement } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ settings: {}, sessionLogs: [], plannedSessions: [], templates: [], trainingGoals: [], goalMilestones: [] }) }));
import { GoalFormSheet } from './GoalFormSheet';

const button = (start: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.startsWith(start)) as HTMLButtonElement;
const text = () => document.body.textContent ?? '';
const onScreen = vi.fn();
const onSkill = vi.fn();
const open = () => render(createElement(MemoryRouter, null, createElement(GoalFormSheet, { existing: [], logs: [], onScreen, onSkill, onSubmit: () => undefined, onClose: () => undefined })));
afterEach(() => { cleanup(); onScreen.mockClear(); onSkill.mockClear(); });

describe('choosing a kind of goal', () => {
  it('goes on at the tap, without a button below the tiles', () => {
    open();
    expect(button('Volgende')).toBeUndefined();
    fireEvent.click(button('Hardloop'));
    expect(onScreen).toHaveBeenCalledTimes(1);
    fireEvent.click(button('Calisthenics'));
    expect(onSkill).toHaveBeenCalledTimes(1);
  });
  it('another kind opens its questions, and Terug brings the kinds back', () => {
    open();
    fireEvent.click(button('Trailrun'));
    expect(text()).toContain('stap 2 van 3');
    fireEvent.click(button('Terug'));
    expect(text()).toContain('Wat wil je bereiken?');
  });
});
