// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionLog } from '../../models/training';
import { doneText as text } from '../../text/doneScreen';
import { coreText } from '../../text/core';
import { todayISO } from '../../utils/dates';

// Made-up trainings. The screen, the sheet and the choice between them are real; what calculates and the cards of
// their own are stand-ins that show their name.
const app = vi.hoisted(() => ({ logs: [] as unknown[], settings: {} as Record<string, unknown>, notes: [] as unknown[], feedback: [] as unknown[], deviation: undefined as unknown }));

vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({
    sessionLogs: app.logs, templates: [], program: undefined, settings: app.settings,
    undoLog: async (id: string) => { app.logs = (app.logs as SessionLog[]).filter((l) => l.id !== id); },
    setLogFeedback: async (id: string, patch: unknown) => { app.feedback.push([id, patch]); },
  }),
}));
vi.mock('../../storage/integrations/externalActivities', () => ({ getWatchState: async () => ({ use: { activities: true }, autoLogged: app.notes }), onWatchChange: () => () => undefined }));
vi.mock('../../storage/history/activityDetail', () => ({ ensureRunDetail: async () => 'no-series', ensureBestEffort: async () => 'none', ensureOutcomeText: () => undefined }));
vi.mock('./done/useDoneScreen', () => ({
  useDoneScreen: () => ({ eyebrow: 'di 10 mrt · gedaan', title: 'Training', verdict: { tone: 'good', title: 'Rustig gebleven' }, line: 'none', figures: { main: [], extra: [], fromWatch: false }, nextWaits: false }),
}));
vi.mock('../running/useMeaningCard', () => ({
  useMeaningCard: () => ({
    summary: { title: 'Training', facts: { main: ['cijferregel'], extra: [] } },
    moment: { testLogId: (app.logs as SessionLog[])[0]?.templateId === 'tpl_test_run' ? (app.logs as SessionLog[])[0].id : undefined },
    card: { facts: { main: [], extra: [] }, notCompared: [], rows: [{ kind: 'line', id: 'goal', text: 'Dit bouwt aan iets' }, { kind: 'counted', text: 'Algemene conditie' }, { kind: 'insightNote', text: 'Niet te vergelijken' }] },
    adviceItems: [], insight: undefined, notCompared: [],
  }),
}));
vi.mock('../running/useRunInsight', () => ({ useDetailsOn: () => false }));
vi.mock('../body/useSweatAfter', () => ({ useSweatAfter: () => ({ show: false, save: async () => true }) }));
vi.mock('../planning/influence/useInfluence', () => ({ useDeviation: () => app.deviation }));
vi.mock('../planning/influence/LogInfluenceCard', () => ({ LogInfluenceCard: () => 'INFLUENCE_CARD ' }));
vi.mock('../running/TestVerdictCard', () => ({ TestVerdictCard: () => 'TEST_CARD ' }));
vi.mock('../body/ZoneUpdateCard', () => ({ ZoneUpdateCard: () => 'ZONE_CARD ' }));
vi.mock('../running/ShortTestCard', () => ({ ShortTestCard: () => 'SHORT_CARD ' }));
vi.mock('./sports/SportFeltBlock', () => ({ SportFeltBlock: () => 'SPORT_FELT ' }));
vi.mock('../running/GroundCards', () => ({ GroundRow: () => 'GROUND ' }));
vi.mock('../integrations/WatchRouteRow', () => ({ WatchRouteRow: () => 'WATCH_ROUTE ' }));
vi.mock('../integrations/StravaTextButton', () => ({ StravaTextButton: () => 'STRAVA ' }));
vi.mock('./ValueCorrectionSheet', () => ({ ValueCorrectionRow: () => 'VALUE_ROW ', ValueCorrectionSheet: () => null }));
vi.mock('../../engine/history/trimLog', async (actual) => ({ ...(await actual<object>()), isTrimmable: () => true }));
vi.mock('../../engine/history/logSource', async (actual) => ({ ...(await actual<object>()), keptNumbersLine: () => 'Je eigen getallen zijn bewaard.' }));
vi.mock('../../engine/integrations/sourceCorrection', () => ({ sourceUpdateLine: () => 'De bron veranderde iets.', sourceUpdatePreviousLine: () => undefined, sourceOfferLine: () => 'Er zijn nieuwe cijfers.', canRestoreSourceUpdate: () => true }));
vi.mock('../../engine/body/sweat', async (actual) => ({ ...(await actual<object>()), isSweatLog: () => true }));

const { LogView } = await import('./LogView');

const today = todayISO();
const made = (extra: Partial<SessionLog> = {}): SessionLog => ({ id: 'l1', templateId: 'tpl_long_run', type: 'cardio', completedDate: '2025-03-10', completedAt: '2025-03-10T10:00:00.000Z', variant: 'full', durationMinutes: 60, source: 'manual', ...extra } as SessionLog);
const strength = made({
  templateId: 'tpl_upper_a', type: 'strength', gymProfileId: 'a', notes: 'Een notitie',
  strengthData: [{ exerciseName: 'Bankdrukken', sets: [] }] as unknown as SessionLog['strengthData'],
  forgeLog: [{}] as unknown as SessionLog['forgeLog'],
});
const gyms = { profiles: [{ id: 'a', name: 'Zaal A', gear: [] }, { id: 'b', name: 'Zaal B', gear: [] }] };

let root: Root;
let closed = 0;
const flush = async (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const open = async (log: SessionLog) => {
  app.logs = [log];
  await act(async () => root.render(createElement(MemoryRouter, null, createElement(LogView, { log, templateName: 'Training', onClose: () => { closed += 1; } }))));
  await flush(100);
};
const buttons = () => [...document.querySelectorAll('button')];
const button = (name: string) => buttons().find((b) => b.textContent === name);
const tap = async (name: string) => { await act(async () => button(name)!.click()); await flush(400); };
const page = () => document.body.textContent ?? '';
const screen = () => document.querySelector(`[aria-label="${text.screen}"]`);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  app.settings = { strengthModel: gyms };
  app.notes = [];
  app.feedback = [];
  app.deviation = undefined;
  closed = 0;
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a done training tapped', () => {
  it('opens the screen after the training, with Sluiten and without the sheet', async () => {
    await open(made());
    expect(screen()).not.toBeNull();
    expect(page()).not.toContain('Verwijderen');
    await tap(text.close);
    expect(closed).toBe(1);
  });

  it('keeps the whole sheet for a recovery session', async () => {
    await open(made({ templateId: 'tpl_mobility', type: 'recovery' }));
    expect(screen()).toBeNull();
    expect(page()).toContain('cijferregel');
    expect(page()).toContain('Dit bouwt aan iets');
    expect(page()).toContain('Verwijderen');
  });

  // Everything only the sheet can do, each by what stands for it.
  it('keeps everything you could do behind Aanpassen en meer', async () => {
    await open(strength);
    await tap(text.manage);
    for (const part of ['Bankdrukken', 'In Forge', 'Dit was eigenlijk', 'Verloop van de training', 'Sportschool', 'Zaal A', 'Een notitie', 'Verwijderen']) expect(page(), part).toContain(part);
    for (const part of ['VALUE_ROW', 'GROUND', 'WATCH_ROUTE', 'SPORT_FELT', 'STRAVA', 'Wat speelde er?', 'Zweetverlies', 'Inkorten', 'Vorige getallen terugzetten', 'Cijfers overnemen', 'Mijn getallen terugzetten', 'Bron']) {
      expect(page(), part).toContain(part);
    }
    expect(document.querySelector('[data-testid="log-dag"] button')).not.toBeNull();
  });

  it('keeps Details ophalen, the workout details and the source warning of Garmin', async () => {
    await open(made({ templateId: 'tpl_intervals', source: 'garmin', externalId: 'intervals:i1', cardioData: { durationMinutes: 60, source: 'garmin', garminSuggestedType: 'Base' } as SessionLog['cardioData'] }));
    await tap(text.manage);
    expect(button('Details ophalen')).toBeDefined();
    expect(button('Vul je herhalingen in')).toBeDefined();
    expect(page()).toContain('Garmin stelde voor');
  });

  it('has the highest heart rate in that sheet, only when the log has it', async () => {
    await open(made({ cardioData: { durationMinutes: 60, source: 'garmin', maxHeartRate: 171 } as SessionLog['cardioData'] }));
    await tap(text.manage);
    expect(page()).toContain(`${text.maxHeart}171 bpm`);
    await open(made({ id: 'l2' }));
    await tap(text.manage);
    expect(page()).not.toContain(text.maxHeart);
  });

  it('leaves out of that sheet what the screen already says', async () => {
    await open(made({ subjectiveFeel: 'worse' }));
    await tap(text.manage);
    for (const part of ['cijferregel', 'Dit bouwt aan', 'Algemene conditie', 'Niet te vergelijken', 'Gevoel:']) expect(page(), part).not.toContain(part);
  });

  it('shows the verdicts you have to see on the screen itself', async () => {
    app.deviation = {};
    await open(made({ templateId: 'tpl_test_run' }));
    expect(screen()?.textContent).toContain('TEST_CARD');
    expect(screen()?.textContent).toContain('ZONE_CARD');
    expect(screen()?.textContent).toContain('INFLUENCE_CARD');
    await tap(text.manage);
    expect(page().split('TEST_CARD')).toHaveLength(2);
    expect(page().split('INFLUENCE_CARD')).toHaveLength(2);
  });

  it('shows the short test on the screen of an easy run', async () => {
    await open(made({ templateId: 'tpl_easy_run' }));
    expect(screen()?.textContent).toContain('SHORT_CARD');
  });

  it('says a given answer about how it felt in one line, without asking again', async () => {
    await open(made({ subjectiveFeel: 'worse' }));
    expect(screen()?.textContent).toContain(text.feel.was.worse);
    expect(screen()?.textContent).not.toContain(text.feel.question);
    expect(button(coreText.feel.worse)).toBeUndefined();
  });

  it('asks how it felt while the card still would', async () => {
    app.notes = [{ externalId: 'x1', logId: 'l1', at: new Date().toISOString(), status: 'asking' }];
    await open(made({ completedDate: today, completedAt: `${today}T08:00:00.000Z`, source: 'garmin', externalId: 'x1' }));
    await tap(coreText.feel.normal);
    expect(app.feedback).toEqual([['l1', { subjectiveFeel: 'normal' }]]);
    expect(button(text.feel.more)).toBeDefined();
  });

  it('asks nothing about an old training without an answer', async () => {
    await open(made());
    expect(screen()?.textContent).not.toContain(text.feel.question);
  });

  it('closes without an error when the log is deleted', async () => {
    await open(made());
    await tap(text.manage);
    await tap('Verwijderen');
    await tap('Verwijderen');
    await act(async () => root.render(createElement(MemoryRouter, null, createElement(LogView, { log: made(), templateName: 'Training', onClose: () => { closed += 1; } }))));
    await flush(500);
    expect(screen()).toBeNull();
    expect(closed).toBeGreaterThan(0);
  });
});
