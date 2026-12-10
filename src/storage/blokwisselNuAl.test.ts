// Naspeeltest (testrapport planning bij blokwissel, 10 december, I-353): na Akkoord op "Nu al laten ingaan"
// verplaatste de eerstvolgende opening stil een duurloop naar de dag van een gelogde Benen A en zette
// Benen B en Bovenlichaam B op één dag.
//
// Alleen nagemaakte gegevens: het demoprogramma, vandaag woensdag 9 december 2026, Benen A vandaag gelogd.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { runWeeklyPrescriptionStep } from './weeklyPrescriptionStep';
import {
  wipeAllData,
  syncProgramHorizon,
  SessionLogsRepo,
  PlannedSessionsRepo,
  SessionTemplatesRepo,
  GoalEngineConfigRepo,
  ProgramsRepo,
  StrengthProgramStrategiesRepo,
} from './database';
import { primePlanningRegisters } from '../state/planningSync';
import { computeStrengthPlacementPlanForCommittedRange } from '../engine/strengthScheduling';
import { applyPlanChangeItems } from '../engine/proposalEngine';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { StrengthProgramStrategy } from '../models/strengthProgram';

const NOW = '2026-12-09T09:00:00';
const TODAY = '2026-12-09';

async function open() {
  await runBootMigrations({ build: 'naspeel' });
  await primePlanningRegisters();
  const sync = await syncProgramHorizon();
  await runWeeklyPrescriptionStep();
  return sync;
}

const MONDAY = '2026-12-07';
const live = (s: PlannedSession) => s.status !== 'skipped';

describe('blokwissel met Nu al laten ingaan (I-353)', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(NOW));
    await wipeAllData();
    await runBootMigrations({ seedProgram: true });
    await open();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  async function logLowerAToday(): Promise<SessionLog> {
    const lowerA = (await PlannedSessionsRepo.getAll()).find((s) => s.templateId === 'tpl_lower_a' && s.scheduledDate === TODAY);
    expect(lowerA).toBeDefined();
    const log: SessionLog = {
      id: 'log_lower_a', plannedSessionId: lowerA!.id, templateId: 'tpl_lower_a', type: 'strength', completedDate: TODAY,
      completedAt: `${TODAY}T08:00:00`, variant: 'full', durationMinutes: 60, rpe: 7, source: 'manual',
    };
    await SessionLogsRepo.put(log);
    await open();
    return log;
  }

  // Geen tweede zware beendag op de dag van de log, geen twee krachttrainingen op één dag.
  function weekRulesHold(sessions: PlannedSession[], byId: Map<string, SessionTemplate>, loggedId: string) {
    const week0 = sessions.filter((s) => s.weekStartDate === MONDAY && live(s));
    expect(week0.filter((s) => s.scheduledDate === TODAY).map((s) => s.id)).toEqual([loggedId]);
    const strengthDays = week0.filter((s) => byId.get(s.templateId)?.type === 'strength').map((s) => s.scheduledDate);
    expect(new Set(strengthDays).size).toBe(strengthDays.length);
  }

  it('de opening na Akkoord verandert de week niet stil', async () => {
    const templates = await SessionTemplatesRepo.getAll();
    const byId = new Map(templates.map((t) => [t.id, t]));
    const log = await logLowerAToday();

    const planned = await PlannedSessionsRepo.getAll();
    const strategy: StrengthProgramStrategy = {
      id: 'strat_nieuw', source: 'macrofactor_workouts', startDate: TODAY, sessionsPerWeek: 3, splitType: 'upper_lower',
      sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_b', 'tpl_upper_b'], status: 'active',
      createdAt: `${TODAY}T09:00:00.000Z`, updatedAt: `${TODAY}T09:00:00.000Z`,
    };
    await StrengthProgramStrategiesRepo.put(strategy);
    const config = await GoalEngineConfigRepo.get();
    const programs = await ProgramsRepo.getAll();
    const proposal = computeStrengthPlacementPlanForCommittedRange(
      strategy, planned, templates, config.availability, [log], TODAY, [], programs[0] ?? null, config.strategy.sameDayPairingPreference,
    );
    // Wat je Akkoord schrijft (state/strengthAndReplan.ts#applyStrengthPlacementToCommittedRange).
    const { sessions } = applyPlanChangeItems(proposal.changes, planned);
    for (const s of sessions) await PlannedSessionsRepo.put(s);
    const accepted = (await PlannedSessionsRepo.getAll()).map((s) => JSON.stringify(s)).sort();
    weekRulesHold(await PlannedSessionsRepo.getAll(), byId, log.plannedSessionId!);

    // Drie openingen: geen enkele verandert iets.
    for (let i = 0; i < 3; i++) {
      await open();
      expect((await PlannedSessionsRepo.getAll()).map((s) => JSON.stringify(s)).sort()).toEqual(accepted);
    }
  });

  it('een week die al te dicht staat, herstelt de opening nooit naar de logdag of naast andere kracht', async () => {
    const templates = await SessionTemplatesRepo.getAll();
    const byId = new Map(templates.map((t) => [t.id, t]));
    const log = await logLowerAToday();
    // De stand die het oude Akkoord achterliet: do Bovenlichaam A, za Benen B (in plaats van de rustige loop en de heuvels).
    const planned = await PlannedSessionsRepo.getAll();
    const byDay = (d: string) => planned.find((s) => s.scheduledDate === d && live(s) && s.weekStartDate === MONDAY)!;
    await PlannedSessionsRepo.put({ ...byDay('2026-12-10'), templateId: 'tpl_upper_a' });
    await PlannedSessionsRepo.put({ ...byDay('2026-12-12'), templateId: 'tpl_lower_b' });

    await open();
    weekRulesHold(await PlannedSessionsRepo.getAll(), byId, log.plannedSessionId!);
  });
});
