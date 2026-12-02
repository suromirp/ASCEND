// I-252 (testpersonen, 1 december): "Weekplanning bijgewerkt, de inhoud van 22 tot 32 trainingen in de komende weken
// bijgesteld" verscheen bijna elke week, zonder Akkoord en zonder te tonen wat. Uitgezocht: die telling kwam alleen
// uit herberekende trainingsvoorschriften (replace en reduce). Die raken de geplande rij nooit (dag, training, lengte
// blijven gelijk, engine/proposalEngine.ts#applyPlanChangeItems) en niets in de app leest ze terug (geen scherm, geen
// planning, geen Forge). Het is dus herberekening, geen inhoudelijke wijziging.
//
// Invariant: een herberekening zonder verandering aan een geplande rij geeft geen melding, geen voorstel en geen regel
// in het wijzigingslogboek; het voorschrift wordt wel bijgewerkt. Een echte wijziging (een training erbij) blijft
// gemeld, zonder herberekende inhoud in de telling. De rekenlaag geeft hier per opening nieuwe voorschriften; de rest
// van de stap is echt. Nagemaakte gegevens.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.stubEnv('TZ', 'Europe/Amsterdam');
import { runBootMigrations } from './bootMigrations';
import { wipeAllData, syncProgramHorizon, PlanChangeProposalsRepo, GoalEngineConfigRepo, SettingsRepo, TrainingGoalsRepo, TrainingPrescriptionsRepo } from './database';
import { runWeeklyPrescriptionStep } from './weeklyPrescriptionStep';
import { primePlanningRegisters } from '../state/planningSync';
import { addDays, mondayOfWeek } from '../utils/dates';
import { resolveHorizonZone } from '../engine/planningHorizon';
import { prescriptionSummary } from '../engine/changeImpact';
import type { TrainingGoal } from '../models/goals';
import type { PlanChangeItem } from '../models/planChange';
import type { TrainingPrescription } from '../models/prescription';
import * as engine from '../engine/weeklyPrescriptionEngine';

// Per opening: een nieuw tempo voor elke geplande loop in de verre weken (zoals na een paar logs), en eventueel een
// training erbij.
const fake = vi.hoisted(() => ({ pace: 0, extra: [] as unknown[] }));
vi.mock('../engine/weeklyPrescriptionEngine', async (original) => {
  const real = await original<typeof engine>();
  return {
    ...real,
    computeWeeklyPrescriptionPlan: (...args: Parameters<typeof real.computeWeeklyPrescriptionPlan>) => {
      const out = real.computeWeeklyPrescriptionPlan(...args);
      const planned = args[4];
      const asOf = args[12];
      const runs = planned.filter((s) => s.status !== 'skipped' && /run/.test(s.templateId) && resolveHorizonZone(s.weekStartDate, asOf) === 'forecast');
      const written = runs.map((s) => ({
        id: `presc_${s.id}_${fake.pace}`, plannedSessionId: s.id, role: 'base_endurance', generatedBy: ['engine/specialists/running.ts'], reason: 'nagemaakt',
        targetPaceRange: { min: { value: 330 + fake.pace, unit: 's/km' }, max: { value: 360 + fake.pace, unit: 's/km' } }, createdAt: new Date().toISOString(),
      }) as unknown as TrainingPrescription);
      const items: PlanChangeItem[] = written.map((p) => ({ plannedSessionId: p.plannedSessionId, action: 'replace', newPrescriptionId: p.id, reason: 'nagemaakt', generatedBy: p.generatedBy }));
      return { ...out, newTrainingPrescriptions: written, proposal: { ...out.proposal, changes: [...items, ...(fake.extra as PlanChangeItem[])] } };
    },
  };
});

const TODAY = '2026-12-02';
const req = (id: string, kind: string, amount: number, unit: string, scope: string, discipline?: string) => ({ id, kind, scope, target: { amount, unit }, ...(discipline ? { discipline } : {}) });

async function open(day: string) {
  vi.setSystemTime(new Date(`${day}T08:00:00`));
  await primePlanningRegisters();
  await syncProgramHorizon();
  const outcome = await runWeeklyPrescriptionStep(day);
  if (outcome.wrote) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  return outcome;
}

const weeklyLog = async () => (await PlanChangeProposalsRepo.getAll()).filter((p) => p.trigger === 'weekly_prescription_computed');

describe('I-252: een herberekening is geen bijgestelde planning', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    fake.pace = 0;
    fake.extra = [];
    await wipeAllData();
    // De stand van storage/weeklyPrescriptionRepeat.test.ts: het demoprogramma, een wedstrijd en een tocht, en op
    // zaterdag ruimte voor een tweede training.
    await SettingsRepo.set({ marathonRaceType: 'half', marathonTargetDate: '2027-03-27' });
    await runBootMigrations({ seedProgram: true });
    const gr5 = (await TrainingGoalsRepo.getAll()).find((g) => g.id === 'obj_gr5')!;
    await TrainingGoalsRepo.put({
      ...gr5, status: 'active', targetDate: '2027-08-01', execution: 'stages',
      requirements: [req('q1', 'distance', 600, 'km', 'TOTAL_EVENT', 'hiking'), req('q2', 'elevationGain', 30000, 'm', 'TOTAL_EVENT'), req('q4', 'packWeight', 12, 'kg', 'SINGLE_EVENT')] as TrainingGoal['requirements'],
    });
    const config = await GoalEngineConfigRepo.get();
    await GoalEngineConfigRepo.set({ ...config, availability: { ...config.availability, dailyTimeBudget: { sat: { preferredMinutes: 240, softFlexMinutes: 30 } } } });
    await primePlanningRegisters();
    await syncProgramHorizon();
    await open(TODAY);
  });
  afterEach(() => vi.useRealTimers());

  it('elke week nieuwe tempo’s voor 20 of meer lopen: geen melding, geen logboekregel, wel een bijgewerkt voorschrift', async () => {
    const log = (await weeklyLog()).length;
    for (let week = 1; week <= 3; week++) {
      fake.pace = week * 5;
      const day = addDays(TODAY, 7 * week);
      const outcome = await open(day);
      const stored = (await TrainingPrescriptionsRepo.getAll()).filter((p) => p.id.endsWith(`_${fake.pace}`));
      expect(stored.length, day).toBeGreaterThanOrEqual(20);
      expect(outcome.kind, day).toBe('unchanged');
      expect(outcome.wrote, day).toBe(true);
    }
    expect((await weeklyLog()).length).toBe(log);
  });

  it('een echte wijziging blijft gemeld, en de melding telt geen herberekende inhoud', async () => {
    fake.pace = 5;
    const day = addDays(TODAY, 7);
    // Zaterdag 6 maart 2027: met ruimte voor een tweede training laat de ronde daar een herstelloop staan.
    const saturday = '2027-03-06';
    fake.extra = [{ action: 'add', newSessionDraft: { templateId: 'tpl_recovery_run', scheduledDate: saturday, weekStartDate: mondayOfWeek(saturday) }, reason: 'nagemaakt', generatedBy: ['engine/weeklyPrescriptionEngine.ts'] }];
    const outcome = await open(day);
    if (outcome.kind === 'unchanged') throw new Error('de toevoeging verdween (de ronde haalde hem weg)');
    expect(outcome.realChanges.map((c) => c.action)).toEqual(['add']);
    expect(prescriptionSummary(outcome.realChanges)).not.toMatch(/bijgesteld/);
  });
});
