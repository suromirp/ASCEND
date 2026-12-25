import { describe, it, expect } from 'vitest';
import { NO_GOAL_WAVES_ID, mountainStillPlanned, noGoalWavesAdvice, noGoalWavesLines, wavesConsentPatch, wavesHeld, withWavesConsent } from './noGoalWaves';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { planDirection } from './direction';
import type { Phase } from '../../models/program';
import type { TrainingGoal } from '../../models/goals';

const TODAY = '2026-10-26';
const phase = (id: string): Phase => ({ id, name: id, order: 1, weekCount: 4 } as unknown as Phase);
const oldPlan = { phases: [phase('phase_base'), phase('phase_build')] };
const wavePlan = { phases: [phase('phase_golf')] };

describe('wavesHeld', () => {
  it('holds a plan that does not run in waves yet until Akkoord', () => {
    expect(wavesHeld({}, oldPlan)).toBe(true);
    expect(wavesHeld({ noGoalWaves: 'agreed' }, oldPlan)).toBe(false);
  });

  it('a plan that already runs in waves, or no plan, holds nothing', () => {
    expect(wavesHeld({}, wavePlan)).toBe(false);
    expect(wavesHeld({}, { phases: [phase('phase_golf_start'), phase('phase_golf')] })).toBe(false);
    expect(wavesHeld({}, null)).toBe(false);
    expect(wavesHeld({}, undefined)).toBe(false);
  });

  it('an unknown value does not count as Akkoord', () => {
    expect(wavesHeld({ noGoalWaves: 'ja' }, oldPlan)).toBe(true);
    expect(wavesHeld({ noGoalWaves: true }, oldPlan)).toBe(true);
  });
});

describe('planDirection with an existing plan', () => {
  it('without Akkoord the old plan stays', () => {
    expect(planDirection({}, [], new Set(), TODAY, undefined, oldPlan)).toEqual({ free: false, held: true });
  });

  it('after Akkoord neutral waves', () => {
    expect(planDirection({ noGoalWaves: 'agreed' }, [], new Set(), TODAY, undefined, oldPlan)).toEqual({ free: true });
  });

  it('with a goal the holding plays no part', () => {
    const goal = { id: 'g1', name: 'Doel', status: 'active', requirements: [], createdAt: '', updatedAt: '', targetDate: '2027-03-13' } as unknown as TrainingGoal;
    expect(planDirection({}, [goal], new Set(), TODAY, undefined, oldPlan)).toEqual({ free: false });
  });
});

type ConsentInput = Parameters<typeof withWavesConsent>[0];

describe('withWavesConsent', () => {
  it('a proposal about your goals, your direction or your wave takes the Akkoord along', () => {
    expect(withWavesConsent<ConsentInput>({ trigger: 'goal_removed', goals: [] }).settings).toEqual(wavesConsentPatch);
    expect(withWavesConsent({ trigger: 'direction_changed', settings: { direction: 'easy' } }).settings).toEqual({ direction: 'easy', ...wavesConsentPatch });
    expect(withWavesConsent({ trigger: 'wave_review', settings: {} }).settings).toEqual(wavesConsentPatch);
  });

  it('another proposal leaves the settings as they are', () => {
    const input: ConsentInput = { trigger: 'availability_changed', settings: { restDay: 2 } };
    expect(withWavesConsent(input)).toBe(input);
    const bare: ConsentInput = { trigger: 'session_moved' };
    expect(withWavesConsent(bare)).toBe(bare);
  });

  it('closing a goal never takes the Akkoord along, even though it passes a goal along', () => {
    const close: ConsentInput = { trigger: 'goal_closed', goals: [] };
    expect(withWavesConsent(close)).toBe(close);
  });
});

describe('noGoalWavesAdvice', () => {
  const plan = (held: boolean) => planDirection(held ? {} : { noGoalWaves: 'agreed' }, [], new Set(), TODAY, undefined, oldPlan);

  it('only a held plan without goal gets the proposal', () => {
    const [a] = noGoalWavesAdvice(plan(true), { mountain: true });
    expect(a.id).toBe(NO_GOAL_WAVES_ID);
    expect(a.title).toBe('Plannen zonder doel');
    expect(a.noGoalWaves).toBe(true);
    expect(noGoalWavesAdvice(plan(false), { mountain: true })).toEqual([]);
    expect(noGoalWavesAdvice(planDirection({}, [], new Set(), TODAY, undefined, wavePlan), { mountain: true })).toEqual([]);
    expect(noGoalWavesAdvice(planDirection({}, [], new Set(), TODAY, '2027-07-25', oldPlan), { mountain: true })).toEqual([]);
  });

  // The text follows what is really in the plan.
  it('a plan with mountain hike or backpack', () => {
    const [a] = noGoalWavesAdvice({ held: true }, { mountain: true });
    expect(a.brief).toBe('Je hebt nu geen doel. Je plan blijft zoals het is tot je kiest.');
    expect(a.effect).toBe('Je plan bouwt nog op naar een tocht. Voorstel: weken in golven, zonder bergtocht en rugzak.');
    const lines = noGoalWavesLines({ mountain: true });
    expect(lines.join(' ')).toMatch(/bergtocht/i);
    expect(lines.join(' ')).toMatch(/lange loop/);
    expect(lines.join(' ')).toMatch(/rugzak/);
  });

  it('a plan without mountain hike names no mountain hike and no backpack', () => {
    const [a] = noGoalWavesAdvice({ held: true }, { mountain: false });
    expect(a.effect).toBe('Je plan loopt nog zoals voor je doel. Voorstel: weken in golven, een paar opbouwen en dan een lichtere.');
    const lines = noGoalWavesLines({ mountain: false });
    expect(lines).toEqual(['Je weken gaan in golven van een paar weken, met elke laatste week wat lichter.']);
  });

  it('the help about Liever niet is behind the i, not in the effect', () => {
    const [a] = noGoalWavesAdvice({ held: true }, { mountain: true });
    expect(a.effect).not.toMatch(/Liever niet/);
    expect(a.why).toMatch(/Liever niet/);
    for (const text of [a.title, a.effect, a.why, a.brief ?? '', ...noGoalWavesLines({ mountain: true })]) expect(text).not.toMatch(/[\u2013\u2014!]/);
  });

  it('is silent while a goal waits for closing or the recovery runs', () => {
    expect(noGoalWavesAdvice({ held: true }, { mountain: true, quiet: true })).toEqual([]);
  });

  it('after the recovery period of an open goal: its own text, not "Je hebt nu geen doel"', () => {
    const [a] = noGoalWavesAdvice({ held: true }, { mountain: false, openGoal: 'Je 10 km' });
    expect(a.brief).toBe('Je 10 km is voorbij en nog niet afgesloten. Je plan blijft zoals het is tot je kiest.');
    expect(noGoalWavesAdvice({ held: true }, { mountain: false })[0].brief).toBe('Je hebt nu geen doel. Je plan blijft zoals het is tot je kiest.');
  });
});

describe('mountainStillPlanned', () => {
  const { templates } = buildDefaultProgramData();
  const row = (templateId: string, scheduledDate = '2026-10-28', status: 'planned' | 'skipped' = 'planned') => ({ templateId, scheduledDate, status });
  it('reads the role and the kind, not the id', () => {
    expect(mountainStillPlanned([row('tpl_mountain_hike')], templates, TODAY)).toBe(true);
    expect(mountainStillPlanned([row('tpl_hike_day_one')], templates, TODAY)).toBe(true);
    expect(mountainStillPlanned([row('tpl_ruck_walk')], templates, TODAY)).toBe(true);
    expect(mountainStillPlanned([row('tpl_long_run'), row('tpl_easy_run'), row('tpl_stairs_down'), row('tpl_ijktocht')], templates, TODAY)).toBe(false);
  });
  it('only open trainings from today', () => {
    expect(mountainStillPlanned([row('tpl_mountain_hike', '2026-10-20')], templates, TODAY)).toBe(false);
    expect(mountainStillPlanned([row('tpl_mountain_hike', '2026-10-28', 'skipped')], templates, TODAY)).toBe(false);
  });
  it('an own template with the role backpack counts', () => {
    const own = [...templates, { ...templates.find((t) => t.id === 'tpl_easy_run')!, id: 'own_ruck', roles: ['ruck' as const] }];
    expect(mountainStillPlanned([row('own_ruck')], own, TODAY)).toBe(true);
  });
});
