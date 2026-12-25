// A proposal after a heavy sport must leave a trace when the leg day passes without a choice. The finding itself is
// derived again at every start, so it is gone once that day is over.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, SettingsRepo, SessionLogsRepo, PlannedSessionsRepo, SessionTemplatesRepo } from '../core/database';
import { primePlanningRegisters } from '../../state/planningSync';
import { withCountingSports } from '../../engine/history/sportTemplate';
import { weekConcerns } from '../../engine/week/weekConcerns';
import { mondayOfWeek } from '../../utils/dates';
import { lapsedSportRests, liveSportRests, parseSportRestOffers, shownRows } from '../../engine/history/sportRestOffer';
import { appendSportRestOffers } from './sportRestOffers';
import type { PlannedSession, SessionLog } from '../../models/training';

const THU = '2026-11-26';
const FRI = '2026-11-27';
const SAT = '2026-11-28';

const padel: SessionLog = {
  id: 'nep_padel', templateId: 'sport_padel', type: 'cardio', countedSport: 'padel', completedDate: THU, completedAt: `${THU}T20:30:00`,
  variant: 'custom', durationMinutes: 90, rpe: 7, source: 'manual',
};
const legs: PlannedSession = {
  id: 'nep_benen', templateId: 'tpl_lower_b', scheduledDate: FRI, weekStartDate: mondayOfWeek(FRI), status: 'planned', order: 0,
  lock: { by: 'user', at: `${THU}T08:00:00` },
};

// One start of the app.
async function openAt(moment: string) {
  vi.setSystemTime(new Date(moment));
  await runBootMigrations({ build: moment });
  await primePlanningRegisters();
  await syncProgramHorizon();
}

// What Week sees: the finding about the sport, as the app derives it.
async function state(today: string) {
  const settings = await SettingsRepo.get();
  const templates = withCountingSports(await SessionTemplatesRepo.getAll(), settings);
  const sessions = await PlannedSessionsRepo.getAll();
  const logs = await SessionLogsRepo.getAll();
  const concerns = weekConcerns({ sessions, logs, templates, today, restDay: settings.restDay ?? 1 }, mondayOfWeek(today));
  return { settings, templates, sessions, logs, concerns };
}
async function sportConcern(today: string) {
  return (await state(today)).concerns.find((c) => c.rule === 'LEG-SPACING' && c.finding.fromSport && c.finding.sessionIds.includes(legs.id));
}
// Week shows the finding and writes the first line, as useSportRestSeenInWeek does.
async function weekSees(today: string) {
  const { settings, sessions, logs, concerns } = await state(today);
  const list = parseSportRestOffers(settings.sportRestOffers, today).list ?? [];
  await appendSportRestOffers(shownRows(list, liveSportRests(concerns, sessions, logs), today, `${today}T07:31:00Z`), today);
}

describe('a proposal after a heavy sport', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${THU}T08:00:00`));
    await wipeAllData();
    await SettingsRepo.set({ sportHandling: { padel: { role: 'count' } } });
    await runBootMigrations({ seedProgram: true });
    await SessionLogsRepo.put(padel);
    await PlannedSessionsRepo.put(legs);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is there on Thursday evening and Friday, and is gone on Saturday: the day is past', async () => {
    await openAt(`${THU}T21:00:00`);
    expect((await sportConcern(THU))?.headline).toBe('Je speelde vandaag padel. Benen B staat er vlak na.');
    await openAt(`${FRI}T07:30:00`);
    expect((await sportConcern(FRI))?.headline).toBe('Je speelde gisteren padel. Benen B staat er vlak na.');
    await openAt(`${SAT}T08:00:00`);
    expect(await sportConcern(SAT)).toBeUndefined();
    // Lower B is still on Friday without a log: nothing moved it and nobody chose.
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === legs.id)?.scheduledDate).toBe(FRI);
  });

  it('leaves a trace: what Week showed is kept, and on Saturday Vandaag says it lapsed', async () => {
    await openAt(`${FRI}T07:30:00`);
    expect(await sportConcern(FRI)).toBeDefined();
    await weekSees(FRI);
    await openAt(`${SAT}T08:00:00`);
    const { settings, sessions, logs, templates } = await state(SAT);
    const list = parseSportRestOffers(settings.sportRestOffers, SAT).list ?? [];
    expect(list.map((r) => r.state)).toEqual(['shown']);
    expect(lapsedSportRests({ list, sessions, logs, templates, today: SAT }).map((l) => l.line)).toEqual(['Je voorstel na padel is vervallen. Benen B was gisteren.']);
  });
});
