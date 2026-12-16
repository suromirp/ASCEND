import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { runBootMigrations } from './bootMigrations';
import { wipeAllData, syncProgramHorizon, PlannedSessionsRepo, SessionTemplatesRepo, SettingsRepo, TrainingGoalsRepo } from './database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';
import { undoPlanChangeNow } from './undoPlanChange';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../engine/firstPlan';
import { validateWeeks } from '../engine/weekValidator';
import { raceBlocks } from '../engine/raceBlock';
import { raceLeadInAdvice, RACE_LEAD_IN_TITLE, RACE_LEAD_IN_EXPLANATION } from '../engine/raceLeadInOffer';
import { migrateRaceLeadIn } from './migrations';
import { primePlanningRegisters } from '../state/planningSync';
import { isoWeekday, mondayOfWeek } from '../utils/dates';
import { SessionLogsRepo } from './database';
import type { RecentPlanChange } from '../models/planChange';

// I-450 stap 3: de aanloop naar het wedstrijdblok. Een nagemaakte 10 km met doeltijd op 13 maart 2027, vandaag
// 16 december 2026, zonder hoofddoel en zonder ladder. Vijf dagen per week geven drie loopjes (rustige loop,
// zaterdag, lange duurloop); vier dagen geven er twee en krijgen het voorstel niet.
const TODAY = '2026-12-16';

async function firstPlan(answers: StartAnswers): Promise<void> {
  const setup = buildFirstPlan(answers, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const input: HorizonChangeInput = {
    title: setup.title, why: 'Test.', explanation: 'Test.', trigger: 'goal_created', program: setup.program, goals: setup.goals,
    settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay },
  };
  expect((await applyHorizonPlanNow(await computeHorizonPlan(input), { prime: primePlanningRegisters })).status).toBe('applied');
  // Een doeltijd erbij, zoals je hem in het doel zet.
  for (const g of await TrainingGoalsRepo.getAll()) {
    if (!g.requirements.some((r) => r.kind === 'targetTime')) await TrainingGoalsRepo.put({ ...g, requirements: [...g.requirements, { id: 'tt', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 50, unit: 'min' }, discipline: 'running' } as never] });
  }
  for (let i = 0; i < 2; i++) { await primePlanningRegisters(); await syncProgramHorizon(); }
}

const weekKinds = async () => {
  const by = new Map<string, string[]>();
  for (const s of (await PlannedSessionsRepo.getAll()).filter((x) => x.status !== 'skipped' && x.scheduledDate >= '2026-12-14' && x.scheduledDate < '2027-01-11')) {
    const w = mondayOfWeek(s.scheduledDate);
    if (['tpl_tempo_run', 'tpl_hill_intervals', 'tpl_hills_descent', 'tpl_intervals', 'tpl_test_run', 'tpl_strides_run'].includes(s.templateId)) by.set(w, [...(by.get(w) ?? []), s.templateId.replace('tpl_', '')]);
  }
  return Object.fromEntries([...by].sort(([a], [b]) => a.localeCompare(b)));
};
const rows = async () => (await PlannedSessionsRepo.getAll()).map((s) => JSON.stringify(s)).sort();

async function offerNow() {
  const goals = await TrainingGoalsRepo.getAll();
  const settings = await SettingsRepo.get();
  return raceLeadInAdvice({
    blocks: raceBlocks(goals, undefined, undefined, TODAY), anchor: undefined, today: TODAY, mode: 'drempel', register: settings.raceLeadIn,
    planned: await PlannedSessionsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(),
  });
}

describe('I-450 stap 3: aanloop naar het wedstrijdblok, met Akkoord', () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
    await wipeAllData();
    await runBootMigrations({ build: 'test-i450' });
    await primePlanningRegisters();
  });
  afterEach(() => vi.useRealTimers());

  it('drie loopjes: zonder Akkoord blijft het plan, met Akkoord drempel, heuvels en de testloop, en Ongedaan maken geeft het oude plan', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 5, beginner: false });
    const before = await rows();
    const kindsBefore = await weekKinds();
    expect(JSON.stringify(kindsBefore)).not.toContain('tempo_run');
    const [offer] = await offerNow();
    expect(offer?.raceLeadIn).toBeDefined();
    // Een voorstel is geen wijziging: het plan staat nog zoals het was.
    for (let i = 0; i < 2; i++) { await primePlanningRegisters(); await syncProgramHorizon(); }
    expect(await rows()).toEqual(before);

    const goalsBefore = JSON.stringify(await TrainingGoalsRepo.getAll());
    const plan = await computeHorizonPlan({ title: RACE_LEAD_IN_TITLE, why: 'Test.', explanation: RACE_LEAD_IN_EXPLANATION, trigger: 'availability_changed', settings: { raceLeadIn: offer.raceLeadIn } });
    const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    if (result.status !== 'applied') throw new Error(`verwacht applied, kreeg ${result.status}`);
    for (let i = 0; i < 2; i++) { await primePlanningRegisters(); await syncProgramHorizon(); }
    const kinds = await weekKinds();
    expect([...kinds['2026-12-21']].sort()).toEqual(['strides_run', 'tempo_run']);
    expect(kinds['2026-12-28']).toContain('hill_intervals');
    expect(kinds['2027-01-04']).toContain('test_run');
    // Wat Akkoord echt schrijft is wat het voorstel liet zien: geen rij erbij die niet in het voorstel stond.
    expect(result.addedIds.length).toBe(plan.proposal.changes.filter((c) => c.action === 'add').length);
    // Een drempelloop landt nooit binnen 48 uur na zware beenkracht en nooit op je rustdag (weekcontrole).
    const settings = await SettingsRepo.get();
    const all = await PlannedSessionsRepo.getAll();
    const findings = validateWeeks({ sessions: all, logs: await SessionLogsRepo.getAll(), templates: await SessionTemplatesRepo.getAll(), today: TODAY, restDay: settings.restDay ?? 1, raceDays: ['2027-03-13'], leave: settings.leavePeriods });
    const tempoIds = new Set(all.filter((x) => x.templateId === 'tpl_tempo_run').map((x) => x.id));
    expect(tempoIds.size).toBeGreaterThan(0);
    expect(findings.filter((f) => ['LEG-SPACING', 'REST-DAY', 'LEAVE-OFF', 'TEST-REST'].includes(f.rule) && f.sessionIds.some((id) => tempoIds.has(id)))).toEqual([]);
    for (const x of all.filter((y) => tempoIds.has(y.id) && y.status !== 'skipped')) expect(isoWeekday(x.scheduledDate)).not.toBe(settings.restDay ?? 1);
    // Het doel en de doeltijd blijven zoals ze waren, en het voorstel komt niet terug.
    expect(JSON.stringify(await TrainingGoalsRepo.getAll())).toBe(goalsBefore);
    expect(await offerNow()).toEqual([]);

    // Pingpong: drie openingen achter elkaar veranderen niets meer.
    const settled = await rows();
    for (let i = 0; i < 3; i++) { await runBootMigrations({ build: 'test-i450' }); await primePlanningRegisters(); await syncProgramHorizon(); }
    expect(await rows()).toEqual(settled);

    // Eén tik terug: het register weg en de rijen zoals ze waren.
    await undoPlanChangeNow({
      id: 'u', trigger: 'availability_changed', title: RACE_LEAD_IN_TITLE, lines: [], why: '', before: result.before, addedIds: result.addedIds,
      settingsBefore: result.restore.settings, createdAt: new Date().toISOString(),
    } as RecentPlanChange);
    expect((await SettingsRepo.get()).raceLeadIn).toBeUndefined();
    for (let i = 0; i < 2; i++) { await primePlanningRegisters(); await syncProgramHorizon(); }
    expect(await weekKinds()).toEqual(kindsBefore);
    expect(await rows()).toEqual(before);
  });

  it('vakantie zonder training: de drempelloop landt er nooit op', async () => {
    await SettingsRepo.set({ leavePeriods: [{ id: 'v1', kind: 'no_training', startDate: '2026-12-21', endDate: '2026-12-24' }] });
    await firstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 5, beginner: false });
    const [offer] = await offerNow();
    if (offer) {
      const plan = await computeHorizonPlan({ title: RACE_LEAD_IN_TITLE, why: 'Test.', explanation: RACE_LEAD_IN_EXPLANATION, trigger: 'availability_changed', settings: { raceLeadIn: offer.raceLeadIn } });
      await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
      for (let i = 0; i < 2; i++) { await primePlanningRegisters(); await syncProgramHorizon(); }
    }
    const onLeave = (await PlannedSessionsRepo.getAll()).filter((x) => x.status !== 'skipped' && x.templateId === 'tpl_tempo_run' && x.scheduledDate >= '2026-12-21' && x.scheduledDate <= '2026-12-24');
    expect(onLeave).toEqual([]);
  });

  it('de regels van het voorstel komen uit hetzelfde verschil als wat Akkoord schrijft', async () => {
    await SettingsRepo.set({ leavePeriods: [{ id: 'v1', kind: 'free_days', startDate: '2026-12-25', endDate: '2026-12-25' }] });
    await firstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 5, beginner: false });
    const held = (await PlannedSessionsRepo.getAll()).find((x) => x.templateId === 'tpl_easy_run' && x.scheduledDate >= '2026-12-21' && x.status === 'planned');
    if (held) await PlannedSessionsRepo.put({ ...held, lock: { by: 'user', at: '' } });
    const [offer] = await offerNow();
    expect(offer).toBeDefined();
    const before = new Map((await PlannedSessionsRepo.getAll()).map((x) => [x.id, x]));
    const plan = await computeHorizonPlan({ title: RACE_LEAD_IN_TITLE, why: 'Test.', explanation: RACE_LEAD_IN_EXPLANATION, trigger: 'availability_changed', settings: { raceLeadIn: offer.raceLeadIn }, leadIn: { entry: offer.raceLeadIn!, blockStart: offer.raceLeadInBlockStart! } });
    const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    if (result.status !== 'applied') throw new Error(result.status);
    const after = await PlannedSessionsRepo.getAll();
    const names = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t.name]));
    const text = plan.notes.join(' ');
    // Elke gewijzigde rij staat in de tekst: de soort en de dag van na Akkoord, of dat hij vervalt of erbij komt.
    const changed = after.filter((x) => { const b = before.get(x.id); return x.status !== 'skipped' && (!b || b.templateId !== x.templateId || b.scheduledDate !== x.scheduledDate); });
    const removed = [...before.values()].filter((b) => { const x = after.find((y) => y.id === b.id); return b.status !== 'skipped' && (!x || x.status === 'skipped'); });
    const dayText = (iso: string) => `${['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'][isoWeekday(iso) - 1]} ${Number(iso.slice(8))} ${['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'][Number(iso.slice(5, 7)) - 1]}`;
    expect(changed.length + removed.length).toBeGreaterThan(0);
    // Met hoogstens drie soorten staat elke rij erin; anders telt "En nog N" de rest.
    const rest = Number(/En nog (\d+)/.exec(text)?.[1] ?? 0);
    const unnamed = changed.filter((x) => !text.includes(`${names.get(x.templateId)}`) || !text.includes(dayText(x.scheduledDate)));
    expect(unnamed.length).toBeLessThanOrEqual(rest);
    for (const b of removed) expect(text).toContain(`${names.get(b.templateId)}`);
    // Elke genoemde dag en soort bestaat echt na Akkoord, en de tekst belooft niet meer dan er komt.
    for (const sentence of plan.notes.filter((n) => !n.startsWith('En nog') && !n.startsWith('Staat vast') && !n.includes('vervalt'))) {
      const name = [...names.values()].find((n) => sentence.startsWith(n));
      expect(name, sentence).toBeDefined();
      for (const m of sentence.matchAll(/(ma|di|wo|do|vr|za|zo) (\d+) (\w+)/g)) {
        expect(after.some((x) => x.status !== 'skipped' && names.get(x.templateId) === name && dayText(x.scheduledDate) === m[0]), `${name} ${m[0]}`).toBe(true);
      }
    }
    expect(result.addedIds.length).toBe(plan.proposal.changes.filter((c) => c.action === 'add').length);
  });

  it('twee loopjes (vier dagen, zoals golden C): geen voorstel', async () => {
    await firstPlan({ ...defaultAnswers('race'), race: '10k', goalDate: '2027-03-13', daysPerWeek: 4, beginner: false });
    expect(await offerNow()).toEqual([]);
  });

  it('een kapot register in een back-up valt weg, een heel register blijft', () => {
    const ok = { goalId: 'g', raceDate: '2027-03-13', from: '2026-12-14', choice: 'drempel' };
    expect(migrateRaceLeadIn(ok)).toEqual({ value: ok, skipped: 0 });
    expect(migrateRaceLeadIn({ ...ok, from: 'ma' })).toEqual({ skipped: 1 });
  });
});
