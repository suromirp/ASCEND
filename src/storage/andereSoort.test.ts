// Scenario (I-451 stap 1, Andere soort): zaterdag van heuvels naar tempoloop. Als golden A (tocht als hoofddoel, 10 km
// als tussendoel op 13 maart 2027), een eigen test en geen wijziging van A: de golden snapshots bewegen niet.
// De rij met jouw keuze overleeft twee planningsrondes en drie openingen achter elkaar, het wedstrijdblok zet er geen
// tweede stevige loop naast, en Terug naar het plan geeft precies de planning van ervoor.
// Alleen nagemaakte gegevens.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { runWeeklyPrescriptionStep } from './weeklyPrescriptionStep';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, TrainingGoalsRepo, SettingsRepo } from './database';
import { primePlanningRegisters } from '../state/planningSync';
import { buildFirstPlan, defaultAnswers } from '../engine/firstPlan';
import { writeKindChange, undoKindChange, KIND_STALE } from './kindChange';
import { kindAsks, KIND_RACE_NEAR } from '../engine/kindAsks';
import { addDays, mondayOfWeek } from '../utils/dates';
import type { PlannedSession } from '../models/training';
import type { TrainingGoal } from '../models/goals';

const TODAY = '2026-10-26';

async function open(build: string) {
  await runBootMigrations({ build });
  await primePlanningRegisters();
  await syncProgramHorizon();
  await runWeeklyPrescriptionStep();
}

const plan = async () => (await PlannedSessionsRepo.getAll()).map((s) => JSON.stringify(s)).sort();

async function setupA(): Promise<void> {
  await seedIfEmpty();
  await runBootMigrations({ build: 'test-andere-soort', seedProgram: true });
  const main = (await TrainingGoalsRepo.getAll())[0];
  await TrainingGoalsRepo.put({ ...main, status: 'active', targetDate: '2027-07-25' } as TrainingGoal);
  const race = buildFirstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13' }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`).goals[0];
  await TrainingGoalsRepo.put({ ...race, id: 'goal-andere-soort-10k' });
  await SettingsRepo.set({ restDay: 1 });
  await syncProgramHorizon();
  await syncProgramHorizon();
}

// De eerste zaterdag met heuvels die nog komt, buiten het blok.
async function saturdayHills(): Promise<PlannedSession> {
  const rows = (await PlannedSessionsRepo.getAll())
    .filter((s) => s.templateId === 'tpl_hill_intervals' && s.status === 'planned' && s.scheduledDate > addDays(TODAY, 7))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  expect(rows.length).toBeGreaterThan(0);
  return rows[0];
}

describe('Andere soort: zaterdag van heuvels naar tempoloop', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
  });
  afterEach(() => vi.useRealTimers());

  it('blijft staan na twee rondes en drie openingen, zonder tweede stevige loop, en terug geeft het plan van ervoor', async () => {
    await setupA();
    const before = await plan();
    const sat = await saturdayHills();
    const lock = { by: 'user' as const, at: `${TODAY}T09:00:00.000Z` };
    const { after } = await writeKindChange({ id: sat.id, fromTemplateId: sat.templateId, date: sat.scheduledDate, to: 'tpl_tempo_run' }, lock);
    expect(after).toMatchObject({ templateId: 'tpl_tempo_run', lock, kindFrom: { templateId: 'tpl_hill_intervals' } });

    await syncProgramHorizon();
    await syncProgramHorizon();
    for (const build of ['o1', 'o2', 'o3']) await open(build);
    const kept = (await PlannedSessionsRepo.getAll()).find((s) => s.id === sat.id)!;
    expect(kept).toMatchObject({ templateId: 'tpl_tempo_run', scheduledDate: sat.scheduledDate, status: 'planned', lock, kindFrom: { templateId: 'tpl_hill_intervals' } });

    // Geen tweede tempoloop in die week naast jouw keuze.
    const week = (await PlannedSessionsRepo.getAll()).filter((s) => mondayOfWeek(s.scheduledDate) === mondayOfWeek(sat.scheduledDate) && s.status !== 'skipped');
    expect(week.filter((s) => s.templateId === 'tpl_tempo_run').map((s) => s.id)).toEqual([sat.id]);

    // Opening na opening verandert niets meer.
    const settled = await plan();
    await open('o4');
    expect(await plan()).toEqual(settled);

    // Terug naar het plan: de rij zoals hij was, en na de ronde precies de planning van ervoor.
    await writeKindChange({ id: sat.id, fromTemplateId: 'tpl_tempo_run', date: sat.scheduledDate, to: 'plan' }, lock);
    await syncProgramHorizon();
    expect(await plan()).toEqual(before);
  });

  it('Ongedaan maken alleen zolang de rij is wat de keuze schreef; een rij die intussen veranderde schrijft niets', async () => {
    await setupA();
    const sat = await saturdayHills();
    const lock = { by: 'user' as const, at: `${TODAY}T09:00:00.000Z` };
    const written = await writeKindChange({ id: sat.id, fromTemplateId: sat.templateId, date: sat.scheduledDate, to: 'tpl_fartlek' }, lock);
    await undoKindChange(written.before, written.after);
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === sat.id)).toEqual(sat);
    // Verwacht nog heuvels op die dag, maar er staat iets anders: niets geschreven.
    await PlannedSessionsRepo.put({ ...sat, templateId: 'tpl_easy_run' });
    await expect(writeKindChange({ id: sat.id, fromTemplateId: 'tpl_hill_intervals', date: sat.scheduledDate, to: 'tpl_tempo_run' }, lock)).rejects.toThrow(KIND_STALE);
    expect((await PlannedSessionsRepo.getAll()).find((s) => s.id === sat.id)?.templateId).toBe('tpl_easy_run');
  });

  it('een stevige keuze in de week voor de wedstrijd vraagt eerst; een rustige niet', async () => {
    await setupA();
    const all = await PlannedSessionsRepo.getAll();
    const templates = await SessionTemplatesRepo.getAll();
    const raceDay = '2027-03-13';
    const easy = all.filter((s) => s.status === 'planned' && s.scheduledDate < raceDay && s.scheduledDate >= addDays(raceDay, -6) && ['tpl_easy_run', 'tpl_strides_run', 'tpl_tempo_run'].includes(s.templateId))[0];
    expect(easy).toBeTruthy();
    const input = { sessions: all, logs: [], templates, today: TODAY, raceDays: [raceDay] };
    expect(kindAsks(input, easy.id, 'tpl_intervals')).toContain(KIND_RACE_NEAR);
    expect(kindAsks(input, easy.id, 'tpl_recovery_run')).not.toContain(KIND_RACE_NEAR);
  });
});
