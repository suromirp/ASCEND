import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { buildFirstPlan, defaultAnswers, type StartAnswers } from '../../engine/planning/firstPlan';
import { isPlainWalk } from '../../engine/history/sports';
import { entryMinutes, previewProposal } from '../../engine/planning/proposalPreview';
import { withDurationScope } from '../../engine/planning/substitutions';
import { weekRowMinutes } from '../../engine/week/weekRow';
import { primePlanningRegisters } from '../../state/planningSync';
import { addDays } from '../../utils/dates';
import { runBootMigrations } from '../core/bootMigrations';
import { PlannedSessionsRepo, ProgramsRepo, SessionTemplatesRepo, syncProgramHorizon, wipeAllData } from '../core/database';
import { weekLoadInput } from '../week/weekLoadPlan';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput, type HorizonPlan } from './horizonPlan';

// What the sheet of a proposal says against what Week shows after Akkoord. Made-up people and dates.
const TODAY = '2027-01-04';
const sunday = (week: number) => addDays(TODAY, 7 * week - 1);
const tenK = (week: number, over: Partial<TrainingGoal> = {}): TrainingGoal => ({
  id: 'race', name: 'Wedstrijd', kind: 'run_race', status: 'active', priority: 'top', priorityChosen: true, targetDate: sunday(week), createdAt: TODAY, updatedAt: TODAY,
  details: { variant: '10k', distanceKm: 10 }, requirements: [{ id: 'd', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }], ...over,
}) as TrainingGoal;

async function open(): Promise<void> {
  for (let i = 0; i < 2; i++) {
    await primePlanningRegisters();
    await syncProgramHorizon();
  }
  await primePlanningRegisters();
}
const propose = (input: Partial<HorizonChangeInput>) => computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_changed', ...input } as HorizonChangeInput, { prime: primePlanningRegisters });
async function accept(plan: HorizonPlan): Promise<void> {
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toMatch(/^(applied|unchanged)$/);
  await open();
}
async function start(more: Partial<StartAnswers>): Promise<void> {
  const setup = buildFirstPlan({ ...defaultAnswers('improve'), daysPerWeek: 4, beginner: false, ...more }, await SessionTemplatesRepo.getAll(), TODAY, `${TODAY}T08:00:00.000Z`);
  const { marathonRaceType: _type, marathonTargetDate: _date, ...settings } = setup.settings;
  void _type; void _date;
  await accept(await propose({ program: setup.program, goals: setup.goals, settings, firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay } }));
}
async function week(): Promise<Map<string, { date: string; name: string; minutes?: number }>> {
  const templates = new Map((await SessionTemplatesRepo.getAll()).map((t) => [t.id, t]));
  const program = (await ProgramsRepo.getAll())[0];
  return new Map((await PlannedSessionsRepo.getAll()).flatMap((s) => {
    const t = templates.get(s.templateId)!;
    return s.status === 'skipped' || (t.type === 'recovery' && !isPlainWalk(t)) ? [] : [[s.id, { date: s.scheduledDate, name: t.id, minutes: weekRowMinutes(s, t, program, undefined) }]];
  }));
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T08:00:00`));
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  await primePlanningRegisters();
});
afterEach(() => vi.useRealTimers());

// As HorizonSheet draws it.
async function sheetAgainstWeek(plan: HorizonPlan) {
  const [rows, templates, programs, was] = await Promise.all([PlannedSessionsRepo.getAll(), SessionTemplatesRepo.getAll(), ProgramsRepo.getAll(), week()]);
  const program = plan.programAfter ?? programs[0];
  const data = withDurationScope(plan.registers, () => previewProposal(plan.proposal.changes, rows, templates, (s) => s, undefined, program));
  const days = data.weeks.flatMap((w) => w.days.flatMap((d) => d.entries.filter((e) => e.type !== 'recovery' || e.templateId === 'tpl_walk').map((e) => ({
    gone: e.change === 'weg' || e.change === 'vervalt', text: `${d.date} ${e.templateId} ${entryMinutes(data, e, d.date, { templates, program, programNow: programs[0], scope: plan.registers })}`,
  }))));
  await accept(plan);
  const now = await week();
  const text = (m: typeof now) => [...m.values()].map((r) => `${r.date} ${r.name} ${r.minutes}`);
  return { stays: days.filter((d) => !d.gone).map((d) => d.text), goes: days.filter((d) => d.gone).map((d) => d.text), was: text(was), now: text(now), changed: [...now].filter(([id, r]) => { const w = was.get(id); return !w || w.date !== r.date || w.name !== r.name || w.minutes !== r.minutes; }).length + [...was.keys()].filter((id) => !now.has(id)).length };
}

describe('the sheet of a proposal', () => {
  it.each([14, 3])('names the minutes of Week when a race moves to week %i', async (to) => {
    await start({});
    await accept(await propose({ goals: [tenK(2)], trigger: 'goal_created' }));
    const { stays, goes, was, now } = await sheetAgainstWeek(await propose({ goals: [tenK(to)] }));
    expect(stays.length).toBeGreaterThan(4);
    expect(stays.filter((e) => !now.includes(e))).toEqual([]);
    expect(goes.filter((e) => !was.includes(e))).toEqual([]);
  });

  it('counts every training that only gets another length', async () => {
    await start({});
    await accept(await propose({ goals: [tenK(8)], trigger: 'goal_created' }));
    const plan = await propose({ goals: [tenK(12)] });
    const said = [...plan.proposal.consequences.matchAll(/(\d+) training/g)].reduce((n, m) => n + Number(m[1]), 0);
    const { changed } = await sheetAgainstWeek(plan);
    expect(plan.lengthRows?.length).toBeGreaterThan(0);
    expect(said).toBe(changed);
  });

  it.each([['repeat', 1], ['rest', 3]] as const)('counts and names the weeks after it too when you %s a week', async (kind, ahead) => {
    await start({});
    const program = (await ProgramsRepo.getAll())[0];
    const monday = addDays(program.startDate, 7 * ahead);
    const plan = await propose(await weekLoadInput(kind, monday, true));
    const said = [...plan.proposal.consequences.matchAll(/(\d+) training/g)].reduce((n, m) => n + Number(m[1]), 0);
    expect(said).toBe((await sheetAgainstWeek(plan)).changed);
  });
});
