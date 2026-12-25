import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from '../core/bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from '../planning/horizonPlan';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { isHeavyBeforeTest, isTestOnly, tooCloseBeforeTest } from '../../engine/planning/scheduler';
import { validateWeeks } from '../../engine/week/weekValidator';
import { addDays, mondayOfWeek } from '../../utils/dates';

// A first race plan never puts a heavy run or leg day within 72 hours before a test run when a day after the
// test fits, and Week never reports TEST-REST about it. Made up start answers, fixed clock.
const TODAY = '2026-10-26';

async function firstPlan(answers: StartAnswers): Promise<void> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const input: HorizonChangeInput = {
    title: setup.title, why: 'Rust.', explanation: 'Rust.', trigger: 'goal_created',
    program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  };
  expect((await applyHorizonPlanNow(await computeHorizonPlan(input))).status).toBe('applied');
}

describe('a first race plan keeps 72 hours of rest before every test run', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
  });
  afterEach(() => vi.useRealTimers());

  for (const race of ['5k', '10k', 'half'] as const) {
    for (const daysPerWeek of [3, 4, 5, 6]) {
      it(`${race}, ${daysPerWeek} days: no hard day too close before a test, no TEST-REST`, async () => {
        await runBootMigrations({ build: 'test-rust' });
        await firstPlan({ ...defaultAnswers('race'), race, goalDate: '2027-03-13', daysPerWeek });
        await syncProgramHorizon();
        const templates = await SessionTemplatesRepo.getAll();
        const byId = new Map(templates.map((t) => [t.id, t]));
        const open = (await PlannedSessionsRepo.getAll()).filter((s) => s.status !== 'skipped' && s.scheduledDate >= TODAY);
        const tests = open.filter((s) => { const t = byId.get(s.templateId); return !!t && isTestOnly(t); });
        const close = tests.flatMap((test) => open
          .filter((o) => { const t = byId.get(o.templateId); return !!t && isHeavyBeforeTest(t) && tooCloseBeforeTest(o.scheduledDate, test.scheduledDate); }));
        // Only where no day after the test fits (a full week with a mountain weekend) the leg day stays close, in its
        // short version. Never anything else than that leg day.
        for (const o of close) {
          expect(o.templateId).toBe('tpl_lower_a');
          expect(o.raceBlock?.short).toBe(true);
          expect(daysPerWeek).toBeGreaterThanOrEqual(5);
        }
        if (daysPerWeek <= 4) expect(close).toEqual([]);
        const settings = await SettingsRepo.get();
        const weeks = new Set(tests.flatMap((t) => [mondayOfWeek(t.scheduledDate), mondayOfWeek(addDays(t.scheduledDate, -7))]));
        const findings = validateWeeks({ sessions: open, logs: [], templates, today: TODAY, restDay: settings.restDay, reportYours: true }, weeks).filter((f) => f.rule === 'TEST-REST');
        expect(findings).toEqual([]);
      }, 30000);
    }
  }
});
