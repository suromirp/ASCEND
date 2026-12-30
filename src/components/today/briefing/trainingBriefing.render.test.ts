// The Briefing of a done training, rendered: what you did, and no planning sentences. Made-up numbers.
import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { ADVICE_TEXT } from '../../../engine/route/placeAdviceUi';
import { todayISO } from '../../../utils/dates';
import { TrainingBriefing } from './TrainingBriefing';
import { routeStartText } from '../../../text/routeStart';

const { templates, program } = buildDefaultProgramData();
const template = templates.find((t) => t.id === 'tpl_intervals')!;
const TODAY = todayISO();
const session: PlannedSession = { id: 'p1', templateId: template.id, scheduledDate: TODAY, weekStartDate: TODAY, status: 'planned', order: 0 };
const log = {
  id: 'l1', plannedSessionId: 'p1', templateId: template.id, completedDate: TODAY, completedAt: `${TODAY}T09:00:00.000Z`,
  type: 'cardio', title: template.name, durationMinutes: 40, variant: 'full', source: 'manual', outdoorData: { source: 'manual', durationMinutes: 40, environment: 'outdoor' },
} as SessionLog;

const data = { logs: [] as SessionLog[] };
vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({ settings: {}, sessionLogs: data.logs, plannedSessions: [session], templates, program, weather: {}, leavePeriods: [], injuryNotes: [], updateSettings: async () => undefined, goals: [], trainingGoals: [], goalMilestones: [], strengthExternal: [] }),
}));
vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'off' }));
vi.mock('../../../storage/route/trainingPlace', () => ({
  // A choice for the treadmill made before the training; the log says outdoors.
  peekTrainingPlaces: () => ({ p1: 'run_treadmill' }),
  getTrainingPlace: async () => 'run_treadmill',
}));

const render = (logs: SessionLog[]) => {
  data.logs = logs;
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(TrainingBriefing, { template, session, date: TODAY, program, onClose: () => undefined, onManual: () => undefined })));
};

describe('the Briefing of a training', () => {
  it('before the training: the card for the chosen treadmill', () => {
    expect(render([])).toContain('Voor de band');
  });
  it('done outdoors: no treadmill card, no row to choose where and no indoor sentence', () => {
    const html = render([log]);
    expect(html).not.toContain('Voor de band');
    expect(html).not.toContain(routeStartText.openWhere);
    expect(html).not.toContain(ADVICE_TEXT.indoorDefault);
    expect(html).toContain('Deze training is al gedaan.');
  });
  it('done, so without a bar: the last line still ends above the buttons of the phone', () => {
    const html = render([log]);
    expect(html).not.toContain('data-briefing-bar');
    expect(html.slice(html.indexOf('Deze training is al gedaan.'))).toContain('height:var(--edge-bottom)');
  });
  it('done on the treadmill: no card with steps to type in afterwards', () => {
    expect(render([{ ...log, outdoorData: { ...log.outdoorData!, environment: 'treadmill' } }])).not.toContain('Voor de band');
  });
});
