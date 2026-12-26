// Writes a proposal after "Akkoord": computes it again, stops when the plan changed in between, and puts everything back
// when a step fails. The caller runs it in the queue of the planning sync.

import type { PlanChangeItem } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import type { Program } from '../../models/program';
import type { TrainingGoal, GoalMilestone } from '../../models/goals';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import {
  GoalEngineConfigRepo, GoalMilestonesRepo, MetaRepo, PlannedSessionsRepo, ProgramsRepo, SettingsRepo, StrengthProgramStrategiesRepo, TrainingGoalsRepo, syncProgramHorizon, type AppSettings,
} from '../core/database';
import { applyPlanChangeItems } from '../../engine/planning/proposalEngine';
import { storeKeptRaces } from './fixedRaces';
import { diffFor, ROUNDS, scopeFor, withPins } from './horizonDiff';
import type { HorizonApplyResult, HorizonChangeInput, HorizonDeps, HorizonPlan, HorizonRestore } from './horizonTypes';

const comparable = (items: PlanChangeItem[]) => JSON.stringify(items);

/** Whether the change log gets a line: when rows, the program or only lengths changed. */
export function horizonLogWorthy(plan: Pick<HorizonPlan, 'lengths'>, result: { status: string; restore: { program?: unknown } }): boolean {
  return result.status !== 'unchanged' || !!result.restore.program || plan.lengths.length > 0;
}

// Everything "Akkoord" may write, read right before it writes.
interface Snapshot {
  sessions: PlannedSession[];
  settingsRaw: unknown;
  configRaw: unknown;
  restore: HorizonRestore;
  programs: Program[];
  milestones: GoalMilestone[];
  appliedRestDay: unknown;
  // Only for a first plan or a change of the strength block.
  extras?: { strategies: StrengthProgramStrategy[]; strategyFlag: unknown };
}

async function takeSnapshot(input: HorizonChangeInput, sessions: PlannedSession[]): Promise<Snapshot> {
  const [settingsRaw, configRaw, config, settings, goals, programs, milestones, appliedRestDay] = await Promise.all([
    MetaRepo.get('settings'), MetaRepo.get('goalEngineConfig'), GoalEngineConfigRepo.get(), SettingsRepo.get(), TrainingGoalsRepo.getAll(), ProgramsRepo.getAll(), GoalMilestonesRepo.getAll(), MetaRepo.get('appliedRestDay'),
  ]);
  const storedGoals = new Map(goals.map((g) => [g.id, g]));
  const restore: HorizonRestore = {
    ...(input.settings ? { settings: Object.fromEntries(Object.keys(input.settings).map((k) => [k, settings[k as keyof AppSettings]])) as Partial<AppSettings> } : {}),
    ...(input.engineConfig ? { config: { ...(input.engineConfig.availability ? { availability: config.availability } : {}), ...(input.engineConfig.strategy ? { strategy: config.strategy } : {}) } } : {}),
    goals: (input.goals ?? []).map((g) => storedGoals.get(g.id)).filter((g): g is TrainingGoal => !!g),
    newGoalIds: (input.goals ?? []).filter((g) => !storedGoals.has(g.id)).map((g) => g.id),
    ...(input.program && programs[0] ? { program: programs[0] } : {}),
  };
  if (input.strengthBlock) restore.strategies = (await StrengthProgramStrategiesRepo.getAll()).filter((st) => st.status === 'active' || st.status === 'ending');
  const extras = input.firstPlan || input.strengthBlock
    ? { strategies: await StrengthProgramStrategiesRepo.getAll(), strategyFlag: await MetaRepo.get('strengthProgramDefaultSeeded') }
    : undefined;
  return { sessions, settingsRaw, configRaw, restore, programs, milestones, appliedRestDay, ...(extras ? { extras } : {}) };
}

async function rollback(snap: Snapshot): Promise<void> {
  const now = await PlannedSessionsRepo.getAll();
  const was = new Map(snap.sessions.map((s) => [s.id, s]));
  for (const s of now) if (!was.has(s.id)) await PlannedSessionsRepo.delete(s.id);
  const nowById = new Map(now.map((s) => [s.id, s]));
  for (const s of snap.sessions) if (JSON.stringify(nowById.get(s.id)) !== JSON.stringify(s)) await PlannedSessionsRepo.put(s);
  await MetaRepo.set('settings', snap.settingsRaw);
  await MetaRepo.set('goalEngineConfig', snap.configRaw);
  for (const g of snap.restore.goals) await TrainingGoalsRepo.put(g);
  for (const id of snap.restore.newGoalIds) await TrainingGoalsRepo.delete(id);
  // A program that was not there before goes away again.
  const programsNow = await ProgramsRepo.getAll();
  for (const p of programsNow) if (!snap.programs.some((o) => o.id === p.id)) await ProgramsRepo.delete(p.id);
  for (const p of snap.programs) await ProgramsRepo.put(p);
  const milestonesNow = await GoalMilestonesRepo.getAll();
  for (const m of milestonesNow) if (!snap.milestones.some((o) => o.id === m.id)) await GoalMilestonesRepo.delete(m.id);
  for (const m of snap.milestones) await GoalMilestonesRepo.put(m);
  await MetaRepo.set('appliedRestDay', snap.appliedRestDay);
  if (snap.extras) {
    const strategiesNow = await StrengthProgramStrategiesRepo.getAll();
    for (const st of strategiesNow) if (!snap.extras.strategies.some((o) => o.id === st.id)) await StrengthProgramStrategiesRepo.delete(st.id);
    for (const st of snap.extras.strategies) await StrengthProgramStrategiesRepo.put(st);
    await MetaRepo.set('strengthProgramDefaultSeeded', snap.extras.strategyFlag);
  }
}

async function changedSince(stored: PlannedSession[]): Promise<{ before: PlannedSession[]; addedIds: string[] }> {
  const after = await PlannedSessionsRepo.getAll();
  const afterById = new Map(after.map((s) => [s.id, s]));
  const storedIds = new Set(stored.map((s) => s.id));
  const before = stored.filter((s) => { const a = afterById.get(s.id); return !a || JSON.stringify(a) !== JSON.stringify(s); });
  const addedIds = after.filter((s) => !storedIds.has(s.id)).map((s) => s.id);
  return { before, addedIds };
}

export async function applyHorizonPlanNow(plan: HorizonPlan, deps: HorizonDeps = {}): Promise<HorizonApplyResult> {
  const { input } = plan;
  const sync = deps.sync ?? syncProgramHorizon;
  if (deps.prime) await deps.prime();
  // The plan may have changed since the proposal was shown.
  if (input.program && JSON.stringify((await ProgramsRepo.getAll())[0] ?? null) !== plan.programWas) return { status: 'stale' };
  const { diff, stored } = await diffFor(input, await scopeFor(input));
  if (comparable(diff.items) !== comparable(plan.proposal.changes)) return { status: 'stale' };

  const snap = await takeSnapshot(input, stored);
  try {
    if (input.startItems?.length) {
      const lock = { by: 'proposal' as const, proposalId: plan.proposal.id, at: new Date().toISOString() };
      const { sessions } = applyPlanChangeItems(input.startItems, stored, undefined, lock);
      const was = new Map(stored.map((s) => [s.id, s]));
      for (const s of sessions) if (!was.has(s.id) || JSON.stringify(was.get(s.id)) !== JSON.stringify(s)) await PlannedSessionsRepo.put(s);
      const kept = new Set(sessions.map((s) => s.id));
      for (const s of stored) if (!kept.has(s.id)) await PlannedSessionsRepo.delete(s.id);
    }
    if (input.pinMinutes?.length) {
      const was = new Map(stored.map((s) => [s.id, s]));
      for (const s of withPins(await PlannedSessionsRepo.getAll(), input.pinMinutes)) {
        if (JSON.stringify(was.get(s.id)) !== JSON.stringify(s)) await PlannedSessionsRepo.put(s);
      }
    }
    await storeKeptRaces(input.keepRaces);
    if (input.program) await ProgramsRepo.put(input.program);
    if (input.settings) await SettingsRepo.set(input.settings);
    if (input.engineConfig) await GoalEngineConfigRepo.set(input.engineConfig);
    const first = input.firstPlan;
    if (first) {
      for (const m of first.milestones) await GoalMilestonesRepo.put(m);
      const config = await GoalEngineConfigRepo.get();
      await GoalEngineConfigRepo.set({ availability: { ...config.availability, allowedDays: first.allowedDays } });
      // The flag keeps the older default strength block from turning up at the next start.
      await MetaRepo.set('strengthProgramDefaultSeeded', true);
      await MetaRepo.set('appliedRestDay', first.restDay);
    }
    for (const g of input.goals ?? []) await TrainingGoalsRepo.put(g);
    // Written after the goal and the availability. Otherwise the review of the block sees those as changed since it
    // began and gives advice straight away.
    if (first?.strategy) {
      const at = new Date().toISOString();
      await StrengthProgramStrategiesRepo.put({ ...first.strategy, createdAt: at, updatedAt: at });
    }
    if (input.strengthBlock) {
      const at = new Date().toISOString();
      for (const st of await StrengthProgramStrategiesRepo.getAll()) {
        if (st.status !== 'active' && st.status !== 'ending') continue;
        const { keepFirst, ids, sessionsPerWeek } = input.strengthBlock;
        // The block of one whole body training takes what comes beside it; any other keeps its own trainings.
        const whole = st.sessionTemplateIds.includes('tpl_full_body');
        const first = keepFirst.filter((id) => whole || st.sessionTemplateIds.includes(id));
        await StrengthProgramStrategiesRepo.put({
          ...st, sessionsPerWeek, updatedAt: at,
          ...(ids ? { sessionTemplateIds: ids.templateIds, splitType: ids.splitType } : { sessionTemplateIds: [...first, ...st.sessionTemplateIds.filter((id) => !first.includes(id))], ...(whole && sessionsPerWeek > 1 ? { splitType: 'auto' } : {}) }),
        });
      }
    }
    // The registers follow the stored settings again, now with the change.
    if (deps.prime) await deps.prime();
    // A direction, and a setting that only changes lengths through the phases, change the program even when no row
    // moves, and so does a route that only changes the climb or the pack of a hike. The preview saw the new phases, so the run must lay them out now and not at the next opening.
    if (diff.items.length > 0 || plan.lengths.length > 0 || input.startItems?.length || input.program || plan.alwaysAsk || input.trigger === 'direction_changed' || input.trigger === 'wave_review') {
      for (let i = 0; i < ROUNDS; i++) {
        const r = await sync({ releaseAnchors: true, dropRaces: input.dropRaces });
        if (r.added + r.swapped + r.removed === 0) break;
      }
    }
  } catch (err) {
    console.error('Voorstel toepassen mislukt, alles gaat terug:', err);
    try {
      await rollback(snap);
      if (deps.prime) await deps.prime();
      return { status: 'failed' };
    } catch (rollbackErr) {
      // Putting it back failed too, so say what did change and offer undo.
      console.error('Terugzetten mislukt:', rollbackErr);
      const changed = await changedSince(stored).catch(() => ({ before: stored, addedIds: [] as string[] }));
      return { status: 'partial', ...changed, restore: snap.restore };
    }
  }

  const { before, addedIds } = await changedSince(stored);
  // When the run changed the program itself, undo must put that back too.
  const programNow = (await ProgramsRepo.getAll())[0];
  const programWas = snap.programs[0];
  const base = !snap.restore.program && programWas && programNow && JSON.stringify(programNow) !== JSON.stringify(programWas)
    ? { ...snap.restore, program: programWas }
    : snap.restore;
  const restore = base.program && programNow ? { ...base, programAfter: programNow } : base;
  return { status: before.length + addedIds.length > 0 ? 'applied' : 'unchanged', before, addedIds, restore };
}
