import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, wipeAllData } from '../core/database';
import { buildTemplates } from '../../data/defaultProgram';
import { STRENGTH_START } from '../../data/strengthStart';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { forgeShown } from '../../engine/forge/session/forgeShown';
import { coachLineForToday } from '../../engine/today/coach';
import { buildSessionBrief } from '../../engine/today/sessionBrief';
import { strengthStartText } from '../../text/strengthStart';
import { primePlanningRegisters } from '../../state/planningSync';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { cleanAppSettings } from '../integrations/backupClean/cleanAppSettings';
import { buildBackupEnvelope } from '../integrations/backupExport';
import type { StartGoalKind } from '../../engine/week/weekShape';
import type { SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';

// Somebody who never trained and somebody who did, with the same answers. Made-up profiles.

const TODAY = '2026-12-22';
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));

async function inputFor(goal: StartGoalKind, answers: Partial<StartAnswers>): Promise<HorizonChangeInput> {
  const setup = buildFirstPlan({ ...defaultAnswers(goal), strength: true, ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`, undefined, { logs: await SessionLogsRepo.getAll(), strengthStart: (await SettingsRepo.get()).strengthStart });
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  return {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals, notes: setup.lines,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  };
}

async function start(goal: StartGoalKind, answers: Partial<StartAnswers>) {
  const plan = await computeHorizonPlan(await inputFor(goal, answers), { prime: primePlanningRegisters });
  // 'unchanged' when only the exercises differ: the days are the same then.
  expect(['applied', 'unchanged']).toContain((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status);
  await primePlanningRegisters();
  return plan;
}

const days = async () => (await PlannedSessionsRepo.getAll()).map((s) => `${s.scheduledDate} ${s.templateId}`).sort();

async function fresh(): Promise<void> {
  await wipeAllData();
  await runBootMigrations();
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await fresh();
});
afterEach(() => vi.useRealTimers());

const GOALS: [string, StartGoalKind, Partial<StartAnswers>][] = [
  ['10 km in ten weeks, three days', 'race', { race: '10k', goalDate: '2027-02-28', daysPerWeek: 3 }],
  ['half marathon, four days', 'race', { race: 'half', goalDate: '2027-06-27', daysPerWeek: 4 }],
  ['trek, four days', 'trek', { goalDate: '2027-07-01', daysPerWeek: 4 }],
  ['fit, three days', 'fit', { daysPerWeek: 3 }],
  ['stronger, two sessions', 'stronger', { daysPerWeek: 3, strengthSessions: 2 }],
  ['stronger, four sessions', 'stronger', { daysPerWeek: 5, strengthSessions: 4 }],
];

describe('the first strength trainings of a beginner', () => {
  it.each(GOALS)('%s: light, on the same days as anyone else', async (_name, goal, answers) => {
    const plan = await start(goal, { ...answers, beginner: true, strengthExperience: 'beginner' });
    const light = await days();
    const shown = JSON.stringify([plan.notes, plan.proposal]);
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const program = (await ProgramsRepo.getAll())[0];
    const settings = await SettingsRepo.get();
    const strength = (await PlannedSessionsRepo.getAll()).filter((s) => templates.get(s.templateId)!.type === 'strength').sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    expect(strength.length).toBeGreaterThan(3);
    expect(shown).toContain(strengthStartText.proposal);
    expect(shown).not.toMatch(/\(zwaar\)|zware been/i);
    for (const s of strength.filter((x) => x.scheduledDate < addDays(TODAY, 28))) {
      const t = templates.get(s.templateId)!;
      const say = `${s.scheduledDate} ${t.id}`;
      expect(t.startStage, say).toBe(1);
      expect(plannedMinutesOf(s, t, program), say).toBeLessThanOrEqual(35);
      const forge = forgeShown({ template: t, date: s.scheduledDate, program, settings, logs: [] });
      expect(forge.capped.slots.map((e) => e.exerciseName).join(), say).not.toMatch(/barbell/i);
      expect(forge.capped.setsRemoved + forge.capped.dropped.length, say).toBe(0);
      const said = [coachLineForToday({ template: t, date: s.scheduledDate, program, tomorrow: [], yesterdayLogs: [], templateById: templates }), JSON.stringify(buildSessionBrief(t, s.scheduledDate, program).purpose)];
      expect(said.join(' '), say).not.toMatch(/zwa(ar|re)/i);
    }
    await fresh();
    await start(goal, { ...answers, beginner: true, strengthExperience: 'ervaren' });
    expect(await days()).toEqual(light);
  });

  it('someone with experience keeps the ordinary trainings, whatever else was answered', async () => {
    for (const strengthExperience of ['gevorderd', 'ervaren'] as const) {
      await fresh();
      await start('race', { race: '10k', goalDate: '2027-02-28', daysPerWeek: 3, beginner: true, strengthExperience });
      expect((await SettingsRepo.get()).strengthStart).toBeUndefined();
      expect(await SessionTemplatesRepo.getAll()).toEqual(await SessionTemplatesRepo.stored());
    }
  });

  it('a new start says whether an older light start goes on or ends', async () => {
    await start('fit', { daysPerWeek: 3, strengthExperience: 'beginner' });
    const later = await start('race', { race: '10k', goalDate: '2027-02-28', daysPerWeek: 3, beginner: true });
    expect((await SettingsRepo.get()).strengthStart).toEqual({ from: TODAY });
    expect(JSON.stringify(later.notes)).toContain(strengthStartText.goesOn);
    const ended = await start('fit', { daysPerWeek: 3, strengthExperience: 'ervaren' });
    expect((await SettingsRepo.get()).strengthStart).toBeUndefined();
    expect(JSON.stringify(ended.notes)).toContain(strengthStartText.ends);
    expect(await SessionTemplatesRepo.getAll()).toEqual(await SessionTemplatesRepo.stored());
  });
});

describe('the light start afterwards', () => {
  const log = (templateId: string, date: string): SessionLog => ({ id: `l-${templateId}-${date}`, templateId, completedDate: date, type: 'strength', actualDurationMin: 35, createdAt: `${date}T09:00:00.000Z` }) as unknown as SessionLog;
  const stageOf = async (id: string) => (await SessionTemplatesRepo.getAll()).find((t) => t.id === id)!.startStage;

  it('a plan that already runs stays as it is, also after an update of the app', async () => {
    await start('race', { race: '10k', goalDate: '2027-02-28', daysPerWeek: 3, beginner: true, strengthExperience: 'beginner' });
    await SettingsRepo.set({ strengthStart: undefined });
    const was = await days();
    await runBootMigrations();
    expect(await days()).toEqual(was);
    expect(await stageOf('tpl_lower_a')).toBeUndefined();
  });

  it('follows the trainings, holds before the barbell and goes on after the Akkoord', async () => {
    await start('stronger', { daysPerWeek: 3, strengthSessions: 2, strengthExperience: 'beginner' });
    for (let i = 0; i < 12; i++) {
      expect(await stageOf('tpl_lower_a'), `after ${i}`).toBe(i < 4 ? 1 : 2);
      await SessionLogsRepo.put(log('tpl_lower_a', addDays(TODAY, 7 * i)));
    }
    const heavier = addDays(TODAY, 80);
    await SettingsRepo.set({ strengthStart: { from: TODAY, heavier } });
    for (let i = 0; i < 4; i++) {
      expect(await stageOf('tpl_lower_a')).toBe(3);
      await SessionLogsRepo.put(log('tpl_lower_a', addDays(heavier, 7 * i + 1)));
    }
    expect((await SessionTemplatesRepo.getAll()).find((t) => t.id === 'tpl_lower_a')).toEqual({ ...buildTemplates().find((t) => t.id === 'tpl_lower_a'), stageAfter: addDays(heavier, 22) });
  });

  it('never gets into storage or the backup; the setting does, and only when it is readable', async () => {
    await start('fit', { daysPerWeek: 3, strengthExperience: 'beginner' });
    await runBootMigrations();
    for (const t of await SessionTemplatesRepo.stored()) expect(t.startStage).toBeUndefined();
    const backup = JSON.stringify(await buildBackupEnvelope());
    expect(backup).not.toContain('startStage');
    expect(backup).toContain(`"strengthStart":{"from":"${TODAY}"}`);
    const clean = (strengthStart: unknown) => { const s: Record<string, unknown> = { strengthStart }; const skipped = { n: 0 }; cleanAppSettings(s, skipped); return [s.strengthStart, skipped.n]; };
    expect(clean({ from: TODAY })).toEqual([{ from: TODAY }, 0]);
    expect(clean({ from: TODAY, heavier: 3 })).toEqual([{ from: TODAY }, 1]);
    expect(clean('soon')).toEqual([undefined, 1]);
  });

  it('covers every built-in strength training', () => {
    expect(Object.keys(STRENGTH_START).sort()).toEqual(buildTemplates().filter((t) => t.type === 'strength').map((t) => t.id).sort());
  });

  it('a preview keeps what the program of an import fills, although its settings do not name it', async () => {
    const program = { name: 'Eigen', startMonday: '2026-12-21', cycleCount: 1, importedOn: TODAY, days: [{ name: 'Dag 1', templateId: 'tpl_lower_a', cycles: [[]] }] };
    await SettingsRepo.set({ strengthModel: { program } } as unknown as Parameters<typeof SettingsRepo.set>[0]);
    const preview = await SessionTemplatesRepo.getAll({ strengthStart: { from: TODAY } });
    expect(preview.find((t) => t.id === 'tpl_lower_a')!.startStage).toBeUndefined();
    expect(preview.find((t) => t.id === 'tpl_upper_a')!.startStage).toBe(1);
  });
});
