import { describe, it, expect } from 'vitest';
import { NO_GOAL_WAVES_ID, mountainStillPlanned, noGoalWavesAdvice, noGoalWavesLines, wavesConsentPatch, wavesHeld, withWavesConsent } from './noGoalWaves';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { planDirection } from './direction';
import type { Phase } from '../models/program';
import type { TrainingGoal } from '../models/goals';

// Een bestaand plan zonder doel gaat pas in golven na Akkoord. Nagemaakte gegevens.

const TODAY = '2026-10-26';
const phase = (id: string): Phase => ({ id, name: id, order: 1, weekCount: 4 } as unknown as Phase);
const oldPlan = { phases: [phase('phase_base'), phase('phase_build')] };
const wavePlan = { phases: [phase('phase_golf')] };

describe('wavesHeld', () => {
  it('houdt een plan dat nog niet in golven loopt vast tot Akkoord', () => {
    expect(wavesHeld({}, oldPlan)).toBe(true);
    expect(wavesHeld({ noGoalWaves: 'agreed' }, oldPlan)).toBe(false);
  });

  it('een plan dat al in golven loopt, of geen plan, houdt niets vast', () => {
    expect(wavesHeld({}, wavePlan)).toBe(false);
    expect(wavesHeld({}, { phases: [phase('phase_golf_start'), phase('phase_golf')] })).toBe(false);
    expect(wavesHeld({}, null)).toBe(false);
    expect(wavesHeld({}, undefined)).toBe(false);
  });

  it('een onbekende waarde telt niet als Akkoord', () => {
    expect(wavesHeld({ noGoalWaves: 'ja' }, oldPlan)).toBe(true);
    expect(wavesHeld({ noGoalWaves: true }, oldPlan)).toBe(true);
  });
});

describe('planDirection met een bestaand plan', () => {
  it('zonder Akkoord blijft het oude plan staan', () => {
    expect(planDirection({}, [], new Set(), TODAY, undefined, oldPlan)).toEqual({ free: false, held: true });
  });

  it('na Akkoord neutrale golven', () => {
    expect(planDirection({ noGoalWaves: 'agreed' }, [], new Set(), TODAY, undefined, oldPlan)).toEqual({ free: true });
  });

  it('met een doel speelt het vasthouden geen rol', () => {
    const goal = { id: 'g1', name: 'Doel', status: 'active', requirements: [], createdAt: '', updatedAt: '', targetDate: '2027-03-13' } as unknown as TrainingGoal;
    expect(planDirection({}, [goal], new Set(), TODAY, undefined, oldPlan)).toEqual({ free: false });
  });
});

type ConsentInput = Parameters<typeof withWavesConsent>[0];

describe('withWavesConsent', () => {
  it('een voorstel over je doelen, je richting of je golf neemt het Akkoord mee', () => {
    expect(withWavesConsent<ConsentInput>({ trigger: 'goal_removed', goals: [] }).settings).toEqual(wavesConsentPatch);
    expect(withWavesConsent({ trigger: 'direction_changed', settings: { direction: 'easy' } }).settings).toEqual({ direction: 'easy', ...wavesConsentPatch });
    expect(withWavesConsent({ trigger: 'wave_review', settings: {} }).settings).toEqual(wavesConsentPatch);
  });

  it('een ander voorstel laat de instellingen zoals ze zijn', () => {
    const input: ConsentInput = { trigger: 'availability_changed', settings: { restDay: 2 } };
    expect(withWavesConsent(input)).toBe(input);
    const bare: ConsentInput = { trigger: 'session_moved' };
    expect(withWavesConsent(bare)).toBe(bare);
  });

  it('een doel afsluiten neemt nooit het Akkoord mee, ook al geeft het een doel mee (Doel afsluiten fase 1)', () => {
    const close: ConsentInput = { trigger: 'goal_closed', goals: [] };
    expect(withWavesConsent(close)).toBe(close);
  });
});

describe('noGoalWavesAdvice', () => {
  const plan = (held: boolean) => planDirection(held ? {} : { noGoalWaves: 'agreed' }, [], new Set(), TODAY, undefined, oldPlan);

  it('alleen een vastgehouden plan zonder doel krijgt het voorstel', () => {
    const [a] = noGoalWavesAdvice(plan(true), { mountain: true });
    expect(a.id).toBe(NO_GOAL_WAVES_ID);
    expect(a.title).toBe('Plannen zonder doel');
    expect(a.noGoalWaves).toBe(true);
    expect(noGoalWavesAdvice(plan(false), { mountain: true })).toEqual([]);
    expect(noGoalWavesAdvice(planDirection({}, [], new Set(), TODAY, undefined, wavePlan), { mountain: true })).toEqual([]);
    expect(noGoalWavesAdvice(planDirection({}, [], new Set(), TODAY, '2027-07-25', oldPlan), { mountain: true })).toEqual([]);
  });

  // Ontwerp Doel afsluiten 5.6: de tekst volgt wat er echt in het plan staat.
  it('een plan met bergtocht of rugzak', () => {
    const [a] = noGoalWavesAdvice({ held: true }, { mountain: true });
    expect(a.brief).toBe('Je hebt nu geen doel. Je plan blijft zoals het is tot je kiest.');
    expect(a.effect).toBe('Je plan bouwt nog op naar een tocht. Voorstel: weken in golven, zonder bergtocht en rugzak.');
    const lines = noGoalWavesLines({ mountain: true });
    expect(lines.join(' ')).toMatch(/bergtocht/i);
    expect(lines.join(' ')).toMatch(/lange loop/);
    expect(lines.join(' ')).toMatch(/rugzak/);
  });

  it('een plan zonder bergtocht noemt geen bergtocht en geen rugzak', () => {
    const [a] = noGoalWavesAdvice({ held: true }, { mountain: false });
    expect(a.effect).toBe('Je plan loopt nog zoals voor je doel. Voorstel: weken in golven, een paar opbouwen en dan een lichtere.');
    const lines = noGoalWavesLines({ mountain: false });
    expect(lines).toEqual(['Je weken gaan in golven van een paar weken, met elke laatste week wat lichter.']);
  });

  it('de uitleg over Liever niet staat achter de i, niet in het effect', () => {
    const [a] = noGoalWavesAdvice({ held: true }, { mountain: true });
    expect(a.effect).not.toMatch(/Liever niet/);
    expect(a.why).toMatch(/Liever niet/);
    for (const text of [a.title, a.effect, a.why, a.brief ?? '', ...noGoalWavesLines({ mountain: true })]) expect(text).not.toMatch(/[\u2013\u2014!]/);
  });

  it('zwijgt zolang een doel op afsluiten wacht of het herstel loopt', () => {
    expect(noGoalWavesAdvice({ held: true }, { mountain: true, quiet: true })).toEqual([]);
  });

  it('na de herstelperiode van een open doel: de eigen tekst, niet "Je hebt nu geen doel" (ontwerp 4.7)', () => {
    const [a] = noGoalWavesAdvice({ held: true }, { mountain: false, openGoal: 'Je 10 km' });
    expect(a.brief).toBe('Je 10 km is voorbij en nog niet afgesloten. Je plan blijft zoals het is tot je kiest.');
    expect(noGoalWavesAdvice({ held: true }, { mountain: false })[0].brief).toBe('Je hebt nu geen doel. Je plan blijft zoals het is tot je kiest.');
  });
});

describe('mountainStillPlanned', () => {
  const { templates } = buildDefaultProgramData();
  const row = (templateId: string, scheduledDate = '2026-10-28', status: 'planned' | 'skipped' = 'planned') => ({ templateId, scheduledDate, status });
  it('leest de rol en de soort, niet het id', () => {
    expect(mountainStillPlanned([row('tpl_mountain_hike')], templates, TODAY)).toBe(true);
    expect(mountainStillPlanned([row('tpl_hike_day_one')], templates, TODAY)).toBe(true);
    expect(mountainStillPlanned([row('tpl_ruck_walk')], templates, TODAY)).toBe(true);
    expect(mountainStillPlanned([row('tpl_long_run'), row('tpl_easy_run'), row('tpl_stairs_down'), row('tpl_ijktocht')], templates, TODAY)).toBe(false);
  });
  it('alleen open trainingen vanaf vandaag', () => {
    expect(mountainStillPlanned([row('tpl_mountain_hike', '2026-10-20')], templates, TODAY)).toBe(false);
    expect(mountainStillPlanned([row('tpl_mountain_hike', '2026-10-28', 'skipped')], templates, TODAY)).toBe(false);
  });
  it('een eigen sjabloon met de rol rugzak telt mee', () => {
    const own = [...templates, { ...templates.find((t) => t.id === 'tpl_easy_run')!, id: 'own_ruck', roles: ['ruck' as const] }];
    expect(mountainStillPlanned([row('own_ruck')], own, TODAY)).toBe(true);
  });
});
