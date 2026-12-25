import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildGoalDraft } from '../../engine/goals/goalDraft';
import { buildFirstPlan, defaultAnswers } from '../../engine/planning/firstPlan';
import type { RunNow } from '../../engine/running/ownRunStart';
import { primePlanningRegisters } from '../../state/planningSync';
import { goAway } from '../../test/goalReplayLife';
import { runBootMigrations } from '../core/bootMigrations';
import { SessionTemplatesRepo, TrainingGoalsRepo, wipeAllData } from '../core/database';
import { applyHorizonPlanNow, computeHorizonPlan, type HorizonChangeInput } from './horizonPlan';

// Every way a proposal can say that the plan does not get you ready. Made-up people.
const TODAY = '2027-01-04';
const NOW = `${TODAY}T08:00:00.000Z`;
const RACE = '2027-05-16';
const SHORT = 'Dat is weinig';
const said = (notes: readonly string[]) => notes.filter((n) => n.includes(SHORT));
const change = (rest: Partial<HorizonChangeInput>) => computeHorizonPlan({ title: 'Test', why: 'Test.', explanation: 'Test.', trigger: 'goal_created', ...rest }, { prime: primePlanningRegisters });

async function marathon(running: RunNow, race = RACE): Promise<string[]> {
  await wipeAllData();
  await runBootMigrations({ build: 'test' });
  const setup = buildFirstPlan({ ...defaultAnswers('race'), race: 'full', goalDate: race, beginner: false, daysPerWeek: 5, running }, await SessionTemplatesRepo.getAll(), TODAY, NOW);
  const { marathonRaceType, marathonTargetDate, ...rest } = setup.settings;
  const plan = await change({
    program: setup.program, goals: setup.goals, settings: { ...rest, ...(marathonRaceType ? { marathonRaceType, marathonTargetDate } : {}) },
    firstPlan: { milestones: setup.milestones, strategy: setup.strategy, allowedDays: setup.allowedDays, restDay: setup.settings.restDay, text: setup.text },
  });
  expect((await applyHorizonPlanNow(plan, { prime: primePlanningRegisters })).status).toBe('applied');
  await primePlanningRegisters();
  return said(plan.notes);
}

describe('a proposal says when the plan does not get you ready', () => {
  beforeAll(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(`${TODAY}T08:00:00`)); });
  afterAll(() => { vi.useRealTimers(); });

  it('for the goal itself, and not again for another order or for only following it', async () => {
    expect(await marathon('short')).toEqual([expect.stringMatching(/^Je langste training voor je wedstrijd is ongeveer \d+ minuten\./)]);
    const [goal] = await TrainingGoalsRepo.getAll();
    expect(said((await change({ goals: [{ ...goal, order: 3 }] })).notes)).toEqual([]);
    expect(said((await change({ goals: [{ ...goal, planRole: 'track' }] })).notes)).toEqual([]);
    // From only following it to building up to it is new.
    await TrainingGoalsRepo.put({ ...goal, planRole: 'track' });
    expect(said((await change({ goals: [goal] })).notes)).toHaveLength(1);
    await TrainingGoalsRepo.put(goal);
    const moved = await change({ goals: [{ ...goal, targetDate: '2027-05-09' } as typeof goal] });
    expect(moved.reach).toEqual(said(moved.notes));
    expect(moved.reach).toHaveLength(1);
    // With a second goal the sentence names the one it is about, once.
    const half = buildGoalDraft({ id: 'half', now: NOW, tile: 'run_race', details: { variant: 'half', distanceKm: 21.1 }, date: '2027-02-28', name: 'Halve', priority: 'top', order: 1 });
    const lines = said((await change({ goals: [half] })).notes);
    expect(lines.every((l) => /^(Halve|Hele marathon|Marathon): /.test(l))).toBe(true);
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('after a break: the calmer return names the goal', async () => {
    await marathon('short');
    const notes = said((await change({ settings: { reentryWeeks: [{ from: TODAY, until: '2027-01-10', factor: 0.75 }] } })).notes);
    expect(notes).toEqual([expect.stringMatching(/marathon: je langste training voor je wedstrijd is ongeveer \d+ minuten\./)]);
  });

  it('a holiday that costs the goal says it, and a short one does not', async () => {
    const near = '2027-04-18';
    const away = async (days: number) => {
      expect(await marathon('long', near)).toEqual([]);
      return said((await goAway({ from: 10, days, kind: 'no_training' }, TODAY)).sheet.notes);
    };
    expect(await away(3)).toEqual([]);
    expect(await away(14)).toEqual([expect.stringMatching(/marathon: je langste training/)]);
    // More than a month without a long run is no reason to say nothing.
    expect(await away(28)).toEqual([expect.stringMatching(/marathon: je langste training/)]);
  });
});
