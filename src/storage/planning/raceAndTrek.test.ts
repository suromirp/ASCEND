import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionLog } from '../../models/training';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { firstHikeStep } from '../../engine/planning/firstHikeStep';
import { dayHasRoomFor } from '../../engine/planning/scheduleProposals';
import { isLegHeavyTemplate } from '../../engine/planning/scheduler';
import { plannedMinutesOf } from '../../engine/planning/substitutions';
import { easedLongMinutes } from '../../engine/running/easedLong';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays, daysBetween, mondayOfWeek } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, syncProgramHorizon, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan } from './horizonPlan';

// A race with a trek beside it, played week by week as somebody opens the app every Monday. Made-up profiles.

const TODAY = '2026-12-22';
const START = '2026-12-21';
const dayOf = (week: number, weekday: number) => addDays(START, 7 * (week - 1) + weekday);
const at = (day: string) => vi.setSystemTime(new Date(`${day}T08:00:00`));
const LONG = new Set(['tpl_mountain_hike', 'tpl_long_run', 'tpl_walk_jog_long']);

async function open(): Promise<void> {
  await primePlanningRegisters();
  await syncProgramHorizon();
  await primePlanningRegisters();
}

async function start(answers: Partial<StartAnswers>): Promise<void> {
  const s = buildFirstPlan({ ...defaultAnswers('race'), ...answers }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  await applyHorizonPlanNow(await computeHorizonPlan({
    title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', program: s.program, goals: s.goals, settings: s.settings,
    firstPlan: { milestones: s.milestones, strategy: s.strategy, allowedDays: s.allowedDays, restDay: s.settings.restDay, text: s.text },
  }), { prime: primePlanningRegisters });
  await open();
}

const trekOn = (date: string, days: number) => buildGoalDraft({ id: 'trek', now: '', tile: 'trek', details: { shelter: 'hut', days }, date, name: '', priority: 'top', order: 1 });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  at(TODAY);
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

interface Case { beginner: boolean; race: StartAnswers['race']; raceDay: string; trek: string; days: number; perWeek: number; added: number; logs: boolean }
const CASES: Case[] = [
  { beginner: true, race: 'half', raceDay: dayOf(33, 4), trek: dayOf(39, 2), days: 9, perWeek: 4, added: 3, logs: false },
  { beginner: true, race: 'half', raceDay: dayOf(28, 0), trek: dayOf(32, 5), days: 3, perWeek: 4, added: 1, logs: false },
  { beginner: true, race: '10k', raceDay: dayOf(14, 3), trek: dayOf(8, 2), days: 4, perWeek: 4, added: 1, logs: false },
  { beginner: true, race: '10k', raceDay: dayOf(14, 5), trek: dayOf(20, 1), days: 4, perWeek: 5, added: 5, logs: true },
  { beginner: true, race: '10k', raceDay: dayOf(30, 2), trek: dayOf(9, 6), days: 9, perWeek: 3, added: 5, logs: true },
  { beginner: true, race: 'full', raceDay: dayOf(30, 0), trek: dayOf(23, 0), days: 9, perWeek: 5, added: 1, logs: false },
  { beginner: true, race: 'full', raceDay: dayOf(32, 6), trek: dayOf(40, 4), days: 6, perWeek: 5, added: 1, logs: false },
  // Months after the trek nothing may grow by itself.
  { beginner: true, race: 'half', raceDay: '2027-07-18', trek: '2027-03-31', days: 2, perWeek: 5, added: 2, logs: false },
  { beginner: true, race: 'half', raceDay: '2027-03-26', trek: '2027-06-07', days: 14, perWeek: 3, added: 1, logs: false },
  { beginner: true, race: 'full', raceDay: '2027-07-04', trek: '2027-04-24', days: 2, perWeek: 3, added: 3, logs: false },
  { beginner: false, race: '10k', raceDay: dayOf(14, 6), trek: dayOf(7, 5), days: 4, perWeek: 5, added: 2, logs: true },
  { beginner: false, race: 'half', raceDay: dayOf(24, 6), trek: dayOf(10, 5), days: 3, perWeek: 4, added: 6, logs: true },
];

describe('a race with a trek beside it, week by week', () => {
  for (const c of CASES) {
    it(`${c.beginner ? 'beginner' : 'trains already'}, ${c.race} on ${c.raceDay}, trek of ${c.days} on ${c.trek}, ${c.perWeek} a week, ${c.logs ? 'logged' : 'nothing logged'}`, async () => {
      await start({ beginner: c.beginner, race: c.race, goalDate: c.raceDay, daysPerWeek: c.perWeek });
      const byId = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
      const last = addDays(c.trek, c.days - 1);
      const end = (c.trek > c.raceDay ? c.trek : c.raceDay);
      const long: { date: string; minutes: number }[] = [];
      // What the week before said about this week.
      let promised = new Map<string, number>();
      for (let week = 1; dayOf(week, 0) <= addDays(end, 28 + (c.beginner ? 49 : 0)); week++) {
        at(week === 1 ? TODAY : dayOf(week, 0));
        await open();
        if (week === c.added) {
          const plan = await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', goals: [trekOn(c.trek, c.days)] });
          // Who already trains gets the ordinary hikes, and the proposal names the step.
          expect(/Je langste training gaat van [\d urmin]+ naar [\d urmin]+, een bergtocht/.test(plan.notes.join(' '))).toBe(!c.beginner);
          expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
          await open();
          const rows = await PlannedSessionsRepo.getAll();
          for (const i of plan.proposal.changes) {
            const d = i.action === 'add' ? i.newSessionDraft : undefined;
            if (d) expect(rows.some((r) => r.scheduledDate === d.scheduledDate && r.templateId === d.templateId), `${d.scheduledDate} ${d.templateId}`).toBe(true);
          }
        }
        const program = (await ProgramsRepo.getAll())[0];
        const rows = (await PlannedSessionsRepo.getAll()).filter((r) => r.scheduledDate >= dayOf(week, 0) && r.scheduledDate <= dayOf(week, 6) && r.status !== 'skipped');
        const known = week >= c.added;
        const home = [0, 1, 2, 3, 4, 5, 6].filter((d) => !known || dayOf(week, d) < c.trek || dayOf(week, d) > last).length;
        if (home >= 5) expect(rows.filter((r) => r.templateId !== 'tpl_race').length, `week ${week}`).toBeGreaterThanOrEqual(2);
        for (const r of rows.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))) {
          const t = byId.get(r.templateId)!;
          const minutes = plannedMinutesOf(r, t, program);
          const say = `${r.scheduledDate} ${t.id} ${minutes}`;
          if (known && t.id !== 'tpl_race') expect(r.scheduledDate >= c.trek && r.scheduledDate <= last, say).toBe(false);
          if (known && t.type === 'strength' && isLegHeavyTemplate(t)) expect([1, 2].includes(daysBetween(last, r.scheduledDate)), say).toBe(false);
          if (LONG.has(t.id)) long.push({ date: r.scheduledDate, minutes });
          // Without a log no length changes by itself: what stood there a week ago still stands there.
          const was = promised.get(`${r.id} ${t.id}`);
          if (c.beginner && !c.logs && week !== c.added && was !== undefined && LONG.has(t.id)) expect(minutes, `${say}, promised ${was}`).toBeLessThanOrEqual(was);
          if (c.logs) await SessionLogsRepo.put({ id: `log-${r.id}`, templateId: t.id, plannedSessionId: r.id, type: t.type, completedDate: r.scheduledDate, completedAt: `${r.scheduledDate}T10:00:00.000Z`, variant: 'full', durationMinutes: minutes, source: 'manual' } as unknown as SessionLog);
        }
        promised = new Map((await PlannedSessionsRepo.getAll()).filter((r) => r.scheduledDate > dayOf(week, 6)).map((r) => [`${r.id} ${r.templateId}`, plannedMinutesOf(r, byId.get(r.templateId)!, program)]));
      }
      if (!c.beginner) return;
      long.forEach(({ date, minutes }, i) => {
        const before = Math.max(40, ...long.slice(0, i).filter((l) => daysBetween(l.date, date) <= 31).map((l) => l.minutes));
        expect(minutes, `${date}: ${long.map((l) => l.minutes).join(' ')}`).toBeLessThanOrEqual(Math.max(Math.round((before * 1.1) / 5) * 5, before + 5) + 1);
      });
    }, 30000);
  }
});

describe('a race far away', () => {
  it('does not leave its week empty once the plan gets there', async () => {
    await start({ goal: 'fit', beginner: true, daysPerWeek: 4 });
    const day = dayOf(24, 5);
    const trail = buildGoalDraft({ id: 'trail', now: '', tile: 'trail', details: { distanceKm: 20, gainM: 500 }, date: day, name: '', priority: 'top', order: 1 });
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', goals: [trail], settings: { calmStart: START, calmLadder: 'steady' } }), { prime: primePlanningRegisters });
    await open();
    for (const week of [9, 16, 22]) {
      at(dayOf(week, 0));
      await open();
    }
    const rows = (await PlannedSessionsRepo.getAll()).filter((r) => r.scheduledDate >= dayOf(24, 0) && r.scheduledDate <= dayOf(24, 6));
    expect(rows.filter((r) => r.templateId !== 'tpl_race').length).toBeGreaterThanOrEqual(3);
    expect(rows.filter((r) => r.scheduledDate === day).map((r) => r.templateId)).toEqual(['tpl_race']);
  });
});

describe('a trek that is cancelled', () => {
  const cancelled: [string, number, StartAnswers['race'], string, number][] = [
    // The easy run beside eased hills, heavy legs the day before, and hills two days after.
    ['2027-03-09', 4, 'half', '2027-06-20', 5], ['2027-04-01', 9, 'half', '2027-06-20', 5], ['2027-03-10', 2, 'half', '2027-06-20', 5],
    ['2027-04-07', 2, 'half', '2027-06-20', 5], ['2027-04-08', 9, 'full', '2027-07-04', 6], ['2027-03-13', 3, '10k', '2027-05-30', 4],
  ];
  for (const [date, days, race, goalDate, daysPerWeek] of cancelled) {
    it(`gives every training back: ${days} days on ${date}, ${race}, ${daysPerWeek} a week`, async () => {
      await start({ race, goalDate, daysPerWeek });
      const rows = async () => (await PlannedSessionsRepo.getAll()).filter((r) => r.status !== 'skipped').map((r) => `${r.scheduledDate} ${r.templateId}`).sort();
      const before = await rows();
      await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', goals: [trekOn(date, days)] }), { prime: primePlanningRegisters });
      await open();
      expect((await rows()).some((r) => r >= date && r < addDays(date, days))).toBe(false);
      await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_removed', goals: [{ ...trekOn(date, days), status: 'archived' }] }), { prime: primePlanningRegisters });
      await open();
      // The week check may leave a training on another day of its week, but none may be gone or double.
      const byWeek = (list: string[]) => list.map((r) => `${mondayOfWeek(r.slice(0, 10))}${r.slice(10)}`).sort();
      expect(byWeek(await rows())).toEqual(byWeek(before));
    });
  }

  it('brings no second copy of what you moved or changed yourself', async () => {
    const cases = [
      { race: 'half' as const, goalDate: '2027-06-20', daysPerWeek: 5 as const, trek: trekOn('2027-03-11', 2), id: 'tpl_upper_a', from: '2027-03-09', to: '2027-03-16', as: 'tpl_upper_a' },
      // The day before the trek it is a walk, and you move that one.
      { race: 'half' as const, goalDate: '2027-06-20', daysPerWeek: 5 as const, trek: trekOn('2027-03-10', 2), id: 'tpl_upper_a', from: '2027-03-09', to: '2027-03-16', as: 'tpl_upper_a' },
      { race: '10k' as const, goalDate: '2027-05-30', daysPerWeek: 4 as const, trek: trekOn('2027-03-13', 3), id: 'tpl_easy_run', from: '2027-03-11', to: '2027-03-10', as: 'tpl_herstel' },
    ];
    for (const c of cases) {
      at(TODAY);
      await wipeAllData();
      await runBootMigrations({ build: 'test' });
      await start({ race: c.race, goalDate: c.goalDate, daysPerWeek: c.daysPerWeek });
      const put = async (goal: typeof c.trek | (Omit<typeof c.trek, 'status'> & { status: 'archived' })) => {
        await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [goal as typeof c.trek] }), { prime: primePlanningRegisters });
        await open();
      };
      await put(c.trek);
      const row = (await PlannedSessionsRepo.getAll()).find((r) => r.scheduledDate === c.from && (r.raceEase?.templateId ?? r.templateId) === c.id)!;
      await PlannedSessionsRepo.put({
        ...row, templateId: c.as === c.id ? row.templateId : c.as, scheduledDate: c.to, status: 'moved', movedFromDate: c.from, lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` },
        ...(c.as === c.id ? {} : { kindFrom: { templateId: c.id, at: `${TODAY}T08:00:00.000Z` } }),
      });
      await put({ ...c.trek, status: 'archived' });
      const rows = await PlannedSessionsRepo.getAll();
      // The week check may put another training on that day, but not this one, and nothing stands twice.
      const week = rows.filter((r) => mondayOfWeek(r.scheduledDate) === mondayOfWeek(c.from) && r.templateId !== 'tpl_herstel').map((r) => r.templateId);
      expect(week.filter((id) => id === c.id), week.join(' ')).toEqual([]);
      expect(new Set(week).size, week.join(' ')).toBe(week.length);
      expect(rows.find((r) => r.id === row.id)?.scheduledDate).toBe(c.to);
    }
  });

  it('gives a training back in a week where you moved the one of another week to', async () => {
    await start({ race: 'half', goalDate: '2027-06-20', daysPerWeek: 5 });
    const put = async (goals: ReturnType<typeof trekOn>[]) => {
      await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals }), { prime: primePlanningRegisters });
      await open();
    };
    await put([trekOn('2027-03-09', 2)]);
    const row = (await PlannedSessionsRepo.getAll()).find((r) => r.scheduledDate === '2027-03-02' && r.templateId === 'tpl_upper_a')!;
    await PlannedSessionsRepo.put({ ...row, scheduledDate: '2027-03-13', status: 'moved', movedFromDate: '2027-03-02', lock: { by: 'user', at: `${TODAY}T08:00:00.000Z` } });
    await put([{ ...trekOn('2027-03-09', 2), status: 'archived' }]);
    const upper = (await PlannedSessionsRepo.getAll()).filter((r) => r.templateId === 'tpl_upper_a' && mondayOfWeek(r.scheduledDate) === '2027-03-08' && r.id !== row.id);
    expect(upper).toHaveLength(1);
  });

  it('leaves no half week where the plan ended without the trek', async () => {
    const weekOf = async (cancel: boolean) => {
      at(TODAY);
      await wipeAllData();
      await runBootMigrations({ build: 'test' });
      await start({ race: 'half', goalDate: '2027-06-20', daysPerWeek: 5 });
      const trek = trekOn('2027-04-14', 9);
      for (const goal of cancel ? [trek, { ...trek, status: 'archived' as const }] : []) {
        await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_changed', goals: [goal] }), { prime: primePlanningRegisters });
        await open();
      }
      for (const week of [8, 16]) {
        at(dayOf(week, 0));
        await open();
      }
      return (await PlannedSessionsRepo.getAll()).filter((r) => r.scheduledDate >= '2027-04-05' && r.scheduledDate <= '2027-04-25').map((r) => `${r.scheduledDate} ${r.templateId}`).sort();
    };
    const never = await weekOf(false);
    expect(never.length).toBeGreaterThan(12);
    expect(await weekOf(true)).toEqual(never);
  });
});

describe('the pieces', () => {
  it('opens with a program whose trek days are damaged', async () => {
    await start({ beginner: true, race: '10k', goalDate: dayOf(20, 6), daysPerWeek: 4 });
    const program = (await ProgramsRepo.getAll())[0];
    for (const damaged of ['2027-01-01', { a: 1 }, [null, 3], ['soon']]) {
      await ProgramsRepo.put({ ...program, trekDays: damaged as unknown as string[] });
      await open();
      expect((await ProgramsRepo.getAll())[0].trekDays).toBeUndefined();
    }
  });

  it('says of a proposal with a trek that its notes are not only about what stays', async () => {
    await start({ race: '10k', goalDate: dayOf(30, 6), daysPerWeek: 4 });
    const plan = await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', goals: [trekOn(dayOf(9, 2), 4)] });
    expect(plan.trekNotes).toBe(true);
    const moved = await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'availability_changed', settings: { sessionCap: 60 } });
    expect(moved.trekNotes).toBeUndefined();
  });

  it('counts only the last trek for the days after it', () => {
    const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
    expect(easedLongMinutes('2027-06-23', [], [...days('2027-02-01', 20), ...days('2027-06-13', 2)], 90)).toBe(Infinity);
    expect(easedLongMinutes('2027-06-13', [], days('2027-05-14', 20), 90)).toBe(Infinity);
    expect(easedLongMinutes('2027-06-11', [], days('2027-05-14', 20), 90)).toBe(90);
  });

  it('no training can be placed on a day of a trek', async () => {
    await start({ race: '10k', goalDate: dayOf(30, 6), daysPerWeek: 4 });
    await applyHorizonPlanNow(await computeHorizonPlan({ title: 'x', why: 'x', explanation: 'x', trigger: 'goal_created', goals: [trekOn(dayOf(9, 2), 4)] }), { prime: primePlanningRegisters });
    const program = (await ProgramsRepo.getAll())[0];
    const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
    const room = (d: string) => dayHasRoomFor(d, templates.get('tpl_easy_run')!, [], templates, program, undefined);
    expect([1, 2, 3, 4, 5, 6].map((d) => room(dayOf(9, d)))).toEqual([true, false, false, false, false, true]);
  });

  it('knows what the days around a race or a trek leave of a long training', () => {
    const race = [{ date: '2027-06-13', minutes: 150, taper: true }];
    const left = (date: string, races = race, trek: string[] = []) => easedLongMinutes(date, races, trek, 90);
    expect([left('2027-06-05'), left('2027-06-06'), left('2027-06-11'), left('2027-06-13'), left('2027-06-15'), left('2027-06-20'), left('2027-06-27'), left('2027-06-28')])
      .toEqual([Infinity, 90, 0, 0, 0, 45, 45, Infinity]);
    const trek = ['2027-06-13', '2027-06-14'];
    expect(['2027-05-29', '2027-05-30', '2027-06-12', '2027-06-14', '2027-06-20', '2027-06-22'].map((d) => left(d, [], trek))).toEqual([Infinity, Infinity, 0, 0, 90, Infinity]);
  });

  it('names the first hike only when it is a big step that this change brings', () => {
    const run = (date: string, minutes: number) => ({ date, minutes, hike: false });
    const hike = (date: string, minutes: number) => ({ date, minutes, hike: true });
    expect(firstHikeStep([], [run('2027-01-03', 65), hike('2027-01-10', 270)], TODAY)).toMatchObject({ date: '2027-01-10', was: 65, minutes: 270, line: expect.stringContaining('van 1 uur 5 min naar 4 uur 30 min') });
    expect(firstHikeStep([], [run('2027-01-03', 100), hike('2027-01-10', 120)], TODAY)).toBeUndefined();
    expect(firstHikeStep([hike('2027-01-10', 270)], [run('2027-01-03', 65), hike('2027-01-10', 270)], TODAY)).toBeUndefined();
    expect(firstHikeStep([], [hike('2027-01-10', 270)], TODAY)).toBeUndefined();
  });
});
