// The language changes what you read, never what the app decides. Made-up data.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PainReport } from '../../models/checkIn';
import type { InjuryNote } from '../../models/injury';
import type { PlannedSession, SessionLog } from '../../models/training';
import { loadInDutch, loadInEnglish } from '../../test/english';

const load = async () => ({
  ...(await import('../../data/defaultProgram')),
  ...(await import('../../data/exercises')),
  ...(await import('../../data/bodyAreas')),
  ...(await import('../body/painComplaint')),
  ...(await import('../body/painForge')),
  ...(await import('../integrations/watchWorkout')),
  ...(await import('../route/placeRoutes')),
  ...(await import('../running/racePaces')),
  ...(await import('../today/adviceEngine')),
  ...(await import('../planning/adaptiveReplanner')),
  ...(await import('../../utils/dates')),
});
type App = Awaited<ReturnType<typeof load>>;

/** Ids are random; both halves draw the same numbers. */
function sameNumbers(): void {
  let seed = 1;
  vi.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
}

async function inBoth<T>(look: (app: App) => T): Promise<[dutch: T, english: T]> {
  const nl = await loadInDutch(load);
  sameNumbers();
  const dutch = look(nl);
  const app = await loadInEnglish(load);
  // Proves that this half really ran in English.
  expect(app.formatDayMonthNL('2026-10-24')).toBe('24 Oct');
  sameNumbers();
  return [dutch, look(app)];
}

const TODAY = '2026-10-21';
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const log = (app: App, planned: PlannedSession, painReports: PainReport[]): SessionLog => {
  const template = app.buildDefaultProgramData().templates.find((t) => t.id === planned.templateId);
  return { id: 'log-1', plannedSessionId: planned.id, templateId: planned.templateId, type: template?.type ?? 'cardio', completedDate: planned.scheduledDate, completedAt: `${planned.scheduledDate}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual', painReports };
};

describe('Dutch and English give the same', () => {
  it('names of routes, because they are stored', async () => {
    const [dutch, english] = await inBoth((app) => [app.watchRouteName(false, 8240), app.routeNameOf({ style: 'simple', distanceM: 8240 })]);
    expect(dutch[0]).toBe('Loop 8,2 km');
    expect(english).toEqual(dutch);
  });

  it('workouts for the watch, word for word, so that nothing is sent again after a switch', async () => {
    const [dutch, english] = await inBoth((app) => {
      const { templates, program, plannedSessions } = app.buildDefaultProgramData();
      const paces = app.racePaces([{ date: '2026-10-19', km: 5, minutes: 29.5 }]);
      const all = templates.map((t, i) => app.buildWatchWorkout({ id: `s${i}`, templateId: t.id, scheduledDate: app.addDays(TODAY, i % 7), weekStartDate: app.mondayOfWeek(TODAY), status: 'planned', order: 0 }, t, program, paces));
      const week = app.selectWatchWorkouts({ sessions: plannedSessions, logs: [], templates, program, paces, today: TODAY });
      return { all, week };
    });
    expect(dutch.all.filter(Boolean).length).toBeGreaterThan(5);
    expect(dutch.week.length).toBeGreaterThan(2);
    expect(new Set(dutch.all.map((w) => w?.type)).size).toBeGreaterThan(2);
    expect(english).toEqual(dutch);
  });

  it('pain: the complaint, the hint per exercise and the advice for every spot', async () => {
    const [dutch, english] = await inBoth((app) => {
      const { templates, program, plannedSessions } = app.buildDefaultProgramData();
      const first = plannedSessions.filter((s) => s.scheduledDate >= TODAY).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))[0];
      return app.PAIN_AREA_OPTIONS.flatMap((area) => [2, 4, 8].map((score) => {
        const done = log(app, first, [{ area, score }]);
        const injuries: InjuryNote[] = app.complaintsFromLog(done, []).add;
        const advice = app.computeAdvice({ logs: [done], plannedSessions, templates, injuries, program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: first.scheduledDate });
        const hints = app.EXERCISES.map((e) => app.forgeComplaintHint(e, injuries, first.scheduledDate));
        return { area, score, injuries, hints, muscles: app.complaintMuscles(app.complaintPart(area)), advice };
      }));
    });
    expect(dutch.some((d) => d.hints.some((h) => h?.serious))).toBe(true);
    expect(dutch.some((d) => d.advice.some((a) => a.proposal))).toBe(true);
    expect(english).toEqual(dutch);
  });

  it('the planner: the same plan and the same moves when days close', async () => {
    const [dutch, english] = await inBoth((app) => {
      const { templates, program, plannedSessions } = app.buildDefaultProgramData();
      const { proposal } = app.computeForecastReplan({ plannedSessions, templates, availability: { allowedDays: ['mon', 'tue', 'thu', 'fri', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] }, asOf: TODAY });
      return { program, plannedSessions, changes: proposal.changes };
    });
    expect(dutch.plannedSessions.length).toBeGreaterThan(50);
    expect(dutch.changes.length).toBeGreaterThan(5);
    expect(english).toEqual(dutch);
  });
});
