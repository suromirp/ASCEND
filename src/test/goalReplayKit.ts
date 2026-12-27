// A made-up athlete who adds a goal the way the app does it, says Akkoord and opens the app every day until the goal is
// behind them. The kit only replays and records; `goalReplayChecks.ts` judges what it recorded.

import { unwrap } from 'idb';
import { vi } from 'vitest';
import type { RecentPlanChange } from '../models/planChange';
import type { GoalDetails, TrainingGoal } from '../models/goals';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import { buildGoalDraft, suggestPriority, type AddTileId } from '../engine/goals/goalDraft';
import { buildClosing, closingChoices, directionStartAfter, goalEndDay } from '../engine/goals/goalClosing';
import { wavesConsentPatch } from '../engine/goals/noGoalWaves';
import { goalRunway, goalRunwayText, longestFor, noBuildUpText } from '../engine/goals/goalRunway';
import { mainGoal } from '../engine/goals/mainGoal';
import { goalKindOf } from '../engine/goals/goalLabels';
import { beginnerStart, goalNeedsAnswer, hikesJoin } from '../engine/planning/beginnerQuestion';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../engine/planning/firstPlan';
import { listedUntil } from '../engine/planning/changeImpact';
import { laterChanges } from '../engine/planning/laterChanges';
import { planEndDay } from '../engine/planning/programLayout';
import { planUpdateAdvice, planUpdateChange, planUpdateProposal, raceCard } from '../engine/planning/planUpdateOffer';
import { previewProposal, type PreviewMove } from '../engine/planning/proposalPreview';
import { withDurationScope } from '../engine/planning/substitutions';
import { racesAhead } from '../engine/running/raceBuildUpOffer';
import { afterGoalWindows } from '../engine/running/afterGoalWindows';
import { raceBlocks } from '../engine/running/raceBlock';
import { acceptedLeadIn, resolveRaceLeadInMode } from '../engine/running/raceLeadIn';
import { oneRaceQuestion, raceAdviceChange, raceLeadInAdvice } from '../engine/running/raceLeadInOffer';
import { steadyDays } from '../engine/running/steadyRuns';
import { RUN_NOW_MINUTES, shortStartFor } from '../engine/running/ownRunStart';
import { ladderText } from '../text/ladder';
import { hasOwnDay, raceLadderOf } from '../engine/running/ladderRaces';
import { templateSport } from '../engine/history/sports';
import type { Advice } from '../engine/today/adviceShared';
import { knownAtStart, startSettingsPatch } from '../engine/settings/startPlanSettings';
import { primePlanningRegisters } from '../state/planningSync';
import { runBootMigrations } from '../storage/core/bootMigrations';
import { GoalEngineConfigRepo, SessionLogsRepo, TrainingGoalsRepo, syncProgramHorizon, wipeAllData } from '../storage/core/database';
import { getDB } from '../storage/core/databaseSchema';
import { snapshotWritten, undoPlanChangeNow } from '../storage/history/undoPlanChange';
import { applyHorizonPlanNow, computeHorizonPlan, withAcceptedConflicts, withResolvedConflicts, type HorizonChangeInput, type HorizonPlan } from '../storage/planning/horizonPlan';
import { inputAgain } from '../storage/planning/weekendConsent';
import { runWeeklyPrescriptionStep } from '../storage/planning/weeklyPrescriptionStep';
import { addDays, daysBetween } from '../utils/dates';
import { breaksOf, goAway, missesDay, reportIll, silentDay, returnOffer, type Break, type Life } from './goalReplayLife';
import { compareRows, facts, rowsOf, weekRows, type Change, type Facts, type Row } from './goalReplayRows';

export const REPLAY_START = '2027-01-04';
/** The other life of the athlete starts here: eight weeks with the app before the goal. */
const LIFE_START = addDays(REPLAY_START, -56);

export type Level = 'beginner' | 'average' | 'trained';
export interface GoalAsk { tile: AddTileId; details: GoalDetails; date?: string; name?: string }
/** `wizard` is the first plan of an empty app; `form` adds goals to an app that was used for eight weeks. */
export type Route = { kind: 'wizard'; answers: Partial<StartAnswers> & Pick<StartAnswers, 'goal'> } | { kind: 'form'; goals: readonly GoalAsk[]; logs?: 'none' };

const LEVEL_ANSWERS: Record<Level, Partial<StartAnswers>> = {
  beginner: { beginner: true, daysPerWeek: 3, strengthExperience: 'beginner' },
  average: { beginner: false, running: 'short', daysPerWeek: 4, strengthExperience: 'gevorderd' },
  trained: { beginner: false, running: 'long', daysPerWeek: 5, strengthExperience: 'ervaren' },
};

export interface Sheet { notes: string[]; lengths: string[]; near: PreviewMove[]; later: { name: string; lines: string[] }[]; counts: string; issue: string; consequences: string; conflicts: number; explanation: string }
interface Asked { day: string; id: string; title: string; rule: string }
export interface Added { before: Row[]; after: Row[]; sheet: Sheet; status: string; warning?: string; noBuildUp?: string; /** The longest training the log holds, for this kind of goal. */ longest?: number; undone: string[]; cards: Asked[]; goal?: TrainingGoal }
export interface Replay { /** The day of Akkoord. */ day: string; added: Added[]; closed: Added[]; /** Every proposal about a holiday, an illness or the return after it. */ life: Added[]; /** The days on which Vandaag offers a calmer return. */ offered: string[]; breaks: Break[]; changes: Change[]; asked: Asked[]; notices: { day: string; lines: string[] }[]; /** The longest run you named at the start. */ said?: number; /** What was trained before the goal came. */ before: Row[]; done: Row[]; templates: Map<string, SessionTemplate>; goals: TrainingGoal[] }

const at = (day: string, time = '08:00') => vi.setSystemTime(new Date(`${day}T${time}:00`));

type Dump = Record<string, { keys: IDBValidKey[]; values: unknown[]; inline: boolean }>;
async function dump(): Promise<Dump> {
  const db = await getDB();
  const out: Dump = {};
  for (const name of db.objectStoreNames) {
    const store = db.transaction(name).store;
    out[name] = { inline: store.keyPath !== null, keys: await store.getAllKeys(), values: await store.getAll() };
  }
  return out;
}
async function restore(from: Dump): Promise<void> {
  const db = await getDB();
  for (const name of db.objectStoreNames) {
    const store = db.transaction(name, 'readwrite').store;
    await store.clear();
    const { keys, values, inline } = from[name];
    for (const [i, value] of values.entries()) await store.put(value as never, inline ? undefined : keys[i] as never);
  }
}

/** The fake database keeps every finished transaction and looks through them at each new one, so a long replay slows down. */
async function dropFinishedTransactions(): Promise<void> {
  const raw = (unwrap(await getDB()) as unknown as { _rawDatabase?: { transactions: { _state: string }[] } })._rawDatabase;
  if (raw) raw.transactions = raw.transactions.filter((t) => t._state !== 'finished');
}

/** The questions about the plan that stand on Vandaag now. */
async function questions(today: string): Promise<Advice[]> {
  const f = await facts();
  const { settings, goals, milestones, planned, templates } = f;
  const all = { ...f, today, responded: () => false };
  const updates = planUpdateAdvice(all as never);
  const anchor = planEndDay(goals, milestones, today, settings.afterMainGoal, { directionStart: settings.directionStart, goalWithoutDate: settings.goalWithoutDate });
  const mainId = mainGoal(goals, new Set(milestones.map((m) => m.goalId)))?.id;
  const leadIn = updates.some((a) => a.planUpdate === 'run') ? [] : raceLeadInAdvice({
    blocks: raceBlocks(goals, mainId, anchor, today, { raceBuildUp: settings.raceBuildUp, calmGoalDays: settings.calmGoalDays }), anchor, today, mode: resolveRaceLeadInMode(settings.raceLeadInMode),
    register: acceptedLeadIn(settings.raceLeadIn, goals, today), planned, templates, after: afterGoalWindows(goals, mainId, anchor, today, settings),
    days: steadyDays({ settings, logs: f.logs, program: f.program, config: await GoalEngineConfigRepo.get() }),
  });
  const one = oneRaceQuestion({ updates, leadIn, ill: false, races: racesAhead(all as never).length, buildUp: () => raceCard(all as never)[0] });
  return [...one.updates, ...one.leadIn];
}
const askedOf = (day: string, cards: readonly Advice[]): Asked[] => cards.map((a) => ({ day, id: a.id, title: a.title, rule: a.planUpdate ?? a.ruleId }));

/** One opening of the app, in the order of `state/boot.ts`. */
async function open(day: string): Promise<{ changes: Change[]; lines: string[]; asked: Asked[] }> {
  await dropFinishedTransactions();
  const was = await weekRows(day);
  const lines: string[] = [];
  let ask: Asked[] = [];
  lines.push(...((await syncProgramHorizon()).repairs?.lines ?? []));
  const o = await runWeeklyPrescriptionStep(day);
  if (o.kind === 'applied') lines.push(`${o.proposal.issue}: ${o.proposal.consequences}`);
  if (o.kind === 'ask') ask = [{ day, id: 'planner', title: o.realChanges.map((c) => `${c.action} ${c.newSessionDraft?.templateId ?? c.plannedSessionId}`).join(', '), rule: 'planner' }];
  if (o.kind !== 'unchanged') lines.push(...((await syncProgramHorizon()).repairs?.lines ?? []));
  const changes = compareRows(day, was, await weekRows(day));
  return { changes, lines, asked: [...ask, ...askedOf(day, await questions(day))] };
}

export const PACE = { beginner: 8, average: 6.5, trained: 5.5 } satisfies Record<Level, number>;
/** The athlete does the trainings of this day as planned. */
async function train(day: string, level: Level): Promise<Row[]> {
  const f = await facts();
  await primePlanningRegisters();
  const rows = rowsOf(f, day).filter((r) => r.date === day && !r.rest);
  const byId = new Map(f.templates.map((t) => [t.id, t]));
  for (const r of rows) {
    const t = byId.get(r.template)!;
    const sport = templateSport(t);
    const km = Math.round((r.minutes / (sport === 'running' ? PACE[level] : 14)) * 10) / 10;
    await SessionLogsRepo.put({
      id: `log-${r.id}`, plannedSessionId: r.id, templateId: r.template, type: t.type, ...(sport ? { sport } : {}), completedDate: day, completedAt: `${day}T18:00:00.000Z`, variant: 'full', durationMinutes: r.minutes,
      ...(t.type === 'strength' ? {} : sport === 'running' ? { cardioData: { distanceKm: km, durationMinutes: r.minutes } } : { outdoorData: { distanceKm: km } }),
    } as unknown as SessionLog);
  }
  return rows;
}

/** The proposal as `useHorizonChange` shows it: with the suggestion when two goals are too close together. */
async function shownPlan(input: HorizonChangeInput): Promise<HorizonPlan> {
  await primePlanningRegisters();
  const plan = await computeHorizonPlan(input, { prime: primePlanningRegisters });
  const conflicts = plan.conflicts ?? [];
  if (conflicts.length === 0) return plan;
  const messages = conflicts.flatMap((c) => [c.message, c.suggestion]);
  const next = conflicts.some((c) => c.resolution.kind !== 'tell') ? await withResolvedConflicts(inputAgain(plan), conflicts) : undefined;
  if (!next) { await withAcceptedConflicts(inputAgain(plan), conflicts); return plan; }
  const resolved = await computeHorizonPlan(next, { prime: primePlanningRegisters });
  return { ...resolved, conflicts, notes: [...new Set([...messages, ...resolved.notes])] };
}

function sheetOf(plan: HorizonPlan, f: Facts, today: string): Sheet {
  const program = plan.programAfter ?? plan.input.program ?? f.program;
  const { moves } = withDurationScope(plan.registers, () => previewProposal(plan.proposal.changes, f.planned, f.templates, (s) => s, f.settings.leavePeriods, program));
  const until = listedUntil(plan.proposal.changes, today);
  const isNear = (m: PreviewMove) => (m.from ?? m.to ?? '') <= until;
  const later = laterChanges(moves.filter((m) => !isNear(m)), 'Rustdag', true);
  return { notes: plan.notes, lengths: plan.lengths, near: moves.filter(isNear), later: later.named.map(({ name, lines }) => ({ name, lines })), counts: later.counts, issue: plan.proposal.issue, consequences: plan.proposal.consequences, conflicts: plan.conflicts?.length ?? 0, explanation: plan.proposal.explanation };
}

/** Everything of the plan that Akkoord can touch, as one text per part. */
async function planState(): Promise<Record<string, string>> {
  const f = await facts();
  const byId = <T extends { id: string }>(list: readonly T[]) => JSON.stringify([...list].sort((a, b) => a.id.localeCompare(b.id)));
  const settings = Object.entries(f.settings).filter(([, v]) => v !== undefined).map(([k, v]) => [`setting ${k}`, JSON.stringify(v)]);
  return { ...Object.fromEntries(settings), goals: byId(f.goals), milestones: byId(f.milestones), program: JSON.stringify(f.program), planned: byId(f.planned), strategies: byId(f.strategies) };
}

async function undoOf(plan: HorizonPlan, result: Extract<Awaited<ReturnType<typeof applyHorizonPlanNow>>, { before: PlannedSession[] }>): Promise<void> {
  const { before, addedIds, restore: r } = result;
  await undoPlanChangeNow({
    id: plan.proposal.id, trigger: plan.proposal.trigger, title: plan.proposal.issue, lines: [], why: '', before, addedIds, written: await snapshotWritten(before, addedIds),
    settingsBefore: r.settings, goalsBefore: r.goals, goalsAdded: r.newGoalIds, ...(r.program ? { programBefore: r.program, ...(r.programAfter ? { programAfter: r.programAfter } : {}) } : {}),
    ...(r.strategies ? { strategiesBefore: r.strategies } : {}), createdAt: new Date().toISOString(),
  } as RecentPlanChange);
  await primePlanningRegisters();
}

/** Proposal, Akkoord, undo with an opening after it, and Akkoord again. */
async function say(input: HorizonChangeInput, today: string, withUndo: boolean): Promise<Omit<Added, 'warning' | 'noBuildUp' | 'goal' | 'longest'>> {
  const before = await weekRows(today);
  const f = await facts();
  const sheet = sheetOf(await shownPlan(input), f, today);
  const undone: string[] = [];
  if (withUndo) {
    const [saved, was] = [await dump(), await planState()];
    const plan = await shownPlan(input);
    const result = await applyHorizonPlanNow(plan, { prime: primePlanningRegisters });
    if ('before' in result) {
      try {
        await undoOf(plan, result);
        const now = await planState();
        undone.push(...Object.keys({ ...was, ...now }).filter((k) => was[k] !== now[k]));
        const rows = compareRows(today, before, await weekRows(today));
        if (rows.length > 0) undone.push(`${rows.length} rows differ`);
        const opened = (await open(today)).changes;
        if (opened.length > 0) undone.push(`${opened.length} rows change on the opening after undo`);
      } catch (err) { undone.push(`refused: ${(err as Error).message}`); }
    }
    await restore(saved);
    await primePlanningRegisters();
  }
  const { status } = await applyHorizonPlanNow(await shownPlan(input), { prime: primePlanningRegisters });
  await primePlanningRegisters();
  return { before, after: await weekRows(today), sheet, status, undone, cards: askedOf(today, await questions(today)) };
}

async function startPlan(answers: StartAnswers, today: string): Promise<Added> {
  const f = await facts();
  const setup = buildFirstPlan(answers, f.templates, today, new Date().toISOString(), undefined, { figureSource: undefined, ...knownAtStart(f.settings, f.logs) });
  const added = await say({
    title: setup.title, why: 'Volgt je antwoorden.', explanation: 'Test.', trigger: 'goal_created', notes: setup.lines, program: setup.program, goals: setup.goals, settings: startSettingsPatch(setup),
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  }, today, false);
  return { ...added, goal: setup.goals.find((g) => g.targetDate) ?? setup.goals[0], warning: undefined };
}

async function addGoal(ask: GoalAsk, order: number, level: Level, today: string): Promise<Added> {
  const f = await facts();
  const mainId = mainGoal(f.goals, new Set(f.milestones.map((m) => m.goalId)))?.id;
  const goal = buildGoalDraft({ id: `goal-${order}`, now: new Date().toISOString(), tile: ask.tile, details: ask.details, date: ask.date, name: ask.name ?? '', priority: suggestPriority(f.goals, ask.date, mainId, { tile: ask.tile, details: ask.details }), order });
  const kind = goalKindOf(goal)!;
  const plan = { ...f, today };
  const route = { changed: [goal], stored: f.goals, declined: () => false };
  const asksBeginner = goalNeedsAnswer({ ...plan, kind, dated: !!ask.date });
  const calm = asksBeginner && level === 'beginner' ? beginnerStart({ ...plan, route, goals: [...f.goals, goal] }) : hikesJoin({ ...plan, route, goal });
  const ownRun = shortStartFor(goal, { program: f.program, logs: f.logs, today, ladder: !!raceLadderOf({ ...f.settings, ...calm?.settings }, [...f.goals, goal], f.logs, today) });
  const runway = goalRunway({ kind, details: goal.details, date: ask.date, today, longest: longestFor(kind, f.logs, today) });
  const added = await say({
    title: `${goal.name}: zo verandert je planning`, why: 'Volgt je nieuwe doel.', explanation: 'Test.', trigger: 'goal_created', goals: [goal], ...(ownRun && f.program ? { program: { ...f.program, ownRun } } : {}),
    ...(calm ? { settings: calm.settings } : {}), ...(calm || ownRun ? { notes: [...(calm?.lines ?? []), ...(ownRun ? [ladderText.running.unknownRace] : [])] } : {}),
  }, today, true);
  return { ...added, goal, longest: longestFor(kind, f.logs, today)?.minutes, ...(runway ? { warning: goalRunwayText(runway) } : {}), noBuildUp: noBuildUpText(kind, hasOwnDay(kind, { ...f.settings, ...calm?.settings })) };
}

const lives = new Map<string, Dump>();
/** Eight weeks of staying fit before the goal comes, trained as planned. */
async function earlierLife(level: Level, logs: boolean): Promise<void> {
  const key = `${level} ${logs}`;
  const known = lives.get(key);
  if (known) { await restore(known); return; }
  at(LIFE_START);
  await wipeAllData();
  await runBootMigrations({ build: 'test-replay' });
  await primePlanningRegisters();
  await startPlan({ ...defaultAnswers('fit'), ...LEVEL_ANSWERS[level] }, LIFE_START);
  for (let day = LIFE_START; day < REPLAY_START; day = addDays(day, 1)) {
    at(day);
    if (day === LIFE_START || new Date(`${day}T12:00:00`).getDay() === 1) await open(day);
    if (logs) await train(day, level);
  }
  lives.set(key, await dump());
}

async function trainedBefore(today: string): Promise<Row[]> {
  return (await SessionLogsRepo.getAll()).filter((l) => l.completedDate < today).map((l) => ({ id: l.id, date: l.completedDate, template: l.templateId, minutes: l.durationMinutes, rest: false })).sort((a, b) => a.date.localeCompare(b.date));
}

export interface Scenario { name: string; level: Level; route: Route; today?: string; time?: string; /** Days after the last goal that the replay goes on. */ after?: number; /** Says yes to every question about the plan. */ accepts?: boolean; /** Closes every goal on the day after it. */ closes?: boolean; /** What comes in between, in days from the first. */ life?: Life; /** Minutes of the only run before the start, 90 days ago. */ oldRun?: number }

export async function replay(s: Scenario): Promise<Replay> {
  const today = s.today ?? REPLAY_START;
  const added: Added[] = [];
  if (s.route.kind === 'wizard') {
    at(today, s.time);
    await wipeAllData();
    await runBootMigrations({ build: 'test-replay' });
    const long = addDays(today, -90);
    if (s.oldRun) await SessionLogsRepo.put({ id: 'old-run', templateId: 'tpl_easy_run', type: 'cardio', sport: 'running', completedDate: long, completedAt: `${long}T18:00:00.000Z`, variant: 'full', durationMinutes: s.oldRun, source: 'manual' } as SessionLog);
    await primePlanningRegisters();
    added.push(await startPlan({ ...defaultAnswers(s.route.answers.goal), ...LEVEL_ANSWERS[s.level], ...s.route.answers }, today));
  } else {
    await earlierLife(s.level, s.route.logs !== 'none');
    at(today, s.time);
    await primePlanningRegisters();
    await open(today);
    for (const [i, ask] of s.route.goals.entries()) added.push(await addGoal(ask, i + 1, s.level, today));
  }
  const ends = added.flatMap((a) => (a.goal?.targetDate ? [addDays(a.goal.targetDate, (a.goal.details?.days ?? 1) - 1)] : [])).sort();
  const until = ends.length > 0 ? addDays(ends.at(-1)!, s.after ?? 21) : addDays(today, 84);
  const answered = new Set<string>();
  const said = s.route.kind === 'wizard' ? RUN_NOW_MINUTES[{ ...LEVEL_ANSWERS[s.level], ...s.route.answers }.running ?? 'none'] : undefined;
  const out: Replay = { day: today, ...(said ? { said } : {}), life: [], offered: [], breaks: breaksOf(s.life, today), added, closed: [], changes: [], asked: [], notices: [], before: await trainedBefore(today), done: [], templates: new Map((await facts()).templates.map((t) => [t.id, t])), goals: await TrainingGoalsRepo.getAll() };
  for (let day = today; day <= until; day = addDays(day, 1)) {
    at(day, day === today ? s.time : undefined);
    const n = daysBetween(today, day);
    if (silentDay(s.life, n)) continue;
    if (s.closes) {
      const over = (await TrainingGoalsRepo.getAll()).find((g) => g.status === 'active' && g.targetDate && addDays(goalEndDay(g)!, 1) === day);
      if (over) out.closed.push(await closeGoal(over, day));
    }
    // The first day three times, because some steps only settle on a second opening.
    for (let i = 0; i < (day === today ? 3 : 1); i++) {
      const o = await open(day);
      out.changes.push(...o.changes);
      out.asked.push(...o.asked);
      if (o.lines.length > 0) out.notices.push({ day, lines: o.lines });
      if (s.accepts) for (let n = 0; n < 4; n++) if (!(await acceptFirst(day))) break;
    }
    for (const a of s.life?.away ?? []) if (n === (a.said ?? Math.max(0, a.from - 7))) out.life.push(await goAway(a, today));
    for (const i of s.life?.ill ?? []) if (n === i.from || n === i.from + i.days) out.life.push(await reportIll(i, n > i.from));
    if (s.life) {
      const back = await returnOffer(day, answered);
      if (back) {
        out.offered.push(day);
        answered.add(back.id);
        if (s.life.calm) out.life.push(await say(back.input, day, true));
      }
    }
    if (!missesDay(s.life, n)) out.done.push(...await train(day, s.level));
  }
  return out;
}

/** "Gehaald" on the day after: on to the next goal, or staying fit when there is none. */
async function closeGoal(goal: TrainingGoal, day: string): Promise<Added> {
  await open(day);
  const f = await facts();
  const next = closingChoices(f.goals, goal, day).kind === 'onward' ? 'onward' : 'direction';
  const closing = buildClosing({ goal, outcome: 'done', next, today: day, now: new Date().toISOString() });
  const settings = next === 'direction' ? { direction: 'maintain' as const, directionStart: directionStartAfter(closing.recovery, day), ...wavesConsentPatch } : undefined;
  return { ...(await say({ title: `${goal.name} afsluiten`, why: 'Test.', explanation: 'Test.', trigger: 'goal_closed', goals: [{ ...goal, status: 'completed', closing, updatedAt: new Date().toISOString() }], ...(settings ? { settings } : {}) }, day, true)), goal };
}

/** Akkoord on the first question of Vandaag. */
async function acceptFirst(day: string): Promise<boolean> {
  const [advice] = await questions(day);
  if (!advice) return false;
  const f = { ...(await facts()), today: day } as never;
  const input = advice.planUpdate ? { ...planUpdateProposal(advice.planUpdate, f), trigger: 'availability_changed', ...planUpdateChange(advice.planUpdate, f) }
    : { title: advice.title, why: 'Test.', explanation: 'Test.', trigger: 'availability_changed', ...raceAdviceChange(advice, advice.raceLeadIn!) };
  const { status } = await applyHorizonPlanNow(await shownPlan(input as HorizonChangeInput), { prime: primePlanningRegisters });
  await primePlanningRegisters();
  return status === 'applied' || status === 'unchanged';
}
