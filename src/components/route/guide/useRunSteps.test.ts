// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { RunStep } from '../../../engine/running/runSteps';

const app = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock('../../../state/useAppData', () => ({ useAppData: () => app.data }));
vi.mock('../useTrainingPlaces', () => ({ useTrainingPlaces: () => undefined }));
const { useRunSteps } = await import('./useRunSteps');

vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-10-21T08:00:00'));
const { templates, program, plannedSessions } = buildDefaultProgramData();
const easy = plannedSessions.filter((s) => s.templateId === 'tpl_easy_run');
const withTest = { answer: 'accepted', date: program.startDate, paceSecKm: 380 };

function stepsFor(templateId?: string, sessionId?: string, kept?: RunStep[]): RunStep[] | undefined {
  const made = vi.fn();
  const Probe = () => {
    made(useRunSteps(templateId, sessionId, kept));
    return null;
  };
  const root = createRoot(document.createElement('div'));
  act(() => root.render(createElement(Probe)));
  act(() => root.unmount());
  return made.mock.lastCall![0];
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  app.data = { settings: { shortTestSeries: withTest, shortTestWatch: false }, plannedSessions, sessionLogs: [], program, templates };
});
afterEach(() => vi.unstubAllGlobals());

it('finds the training you chose on another day, with its short test also when that stays off the watch', () => {
  const all = easy.map((s) => stepsFor(s.templateId, s.id)!);
  expect(all.every((steps) => steps.length > 0)).toBe(true);
  expect(all.some((steps) => steps.some((s) => s.part === 'test'))).toBe(true);
});

it('without a chosen training only the one of today counts, and what the phone counts stays', () => {
  const kept: RunStep[] = [{ part: 'easy', seconds: 60, zone: 2 }];
  expect(stepsFor('tpl_easy_run', 'gone')).toBeUndefined();
  expect(stepsFor()).toBeUndefined();
  expect(stepsFor('tpl_easy_run', easy[0].id, kept)).toBe(kept);
});
