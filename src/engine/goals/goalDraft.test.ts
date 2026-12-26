import { describe, it, expect } from 'vitest';
import type { GoalDetails, TrainingGoal } from '../../models/goals';
import { ADD_TILES, applyGoalEdit, buildGoalDraft, defaultDetails, detailsFromGoal, draftProblems, limitText, paceText, questionsFor, suggestPriority, tileOfGoal } from './goalDraft';
import { RACE_KM } from '../../data/goalKinds';
import { isRaceGoal } from './goalLabels';

const NOW = '2026-10-12T10:00:00.000Z';
const existing = (id: string, date: string, priority: TrainingGoal['priority']): TrainingGoal => ({ id, name: id, status: 'active', targetDate: date, priority, requirements: [], createdAt: NOW, updatedAt: NOW }) as TrainingGoal;

describe('time limit and cutoff in the form', () => {
  it('a day hike asks for a time limit, a trail a cutoff only for an ultra', () => {
    expect(questionsFor('day_hike').map((q) => q.key)).toContain('timeLimitMinutes');
    const cutoff = questionsFor('trail').find((q) => q.key === 'cutoffMinutes')!;
    expect(cutoff.required).toBe(false);
    expect(cutoff.showIf?.({ variant: 'ultra' })).toBe(true);
    expect(cutoff.showIf?.({ variant: 'kort' })).toBe(false);
    expect(questionsFor('day_hike').length).toBeLessThanOrEqual(6);
    expect(questionsFor('trail').length).toBeLessThanOrEqual(6);
  });

  it('a short trail keeps no cutoff', () => {
    const g = buildGoalDraft({ id: 'x', now: '2026-10-14T10:00:00Z', tile: 'trail', details: { variant: 'kort', distanceKm: 20, gainM: 800, expectedMinutes: 200, cutoffMinutes: 300 }, date: '2027-04-17', name: '', priority: 'top', order: 0 });
    expect(g.details?.cutoffMinutes).toBeUndefined();
    const u = buildGoalDraft({ id: 'y', now: '2026-10-14T10:00:00Z', tile: 'trail', details: { variant: 'ultra', distanceKm: 50, gainM: 2500, expectedMinutes: 600, cutoffMinutes: 660 }, date: '2027-04-17', name: '', priority: 'top', order: 0 });
    expect(u.details?.cutoffMinutes).toBe(660);
  });

  it('an ultra going to short drops the cutoff, also when the form still had it', () => {
    const ultra = buildGoalDraft({ id: 'y', now: '2026-10-14T10:00:00Z', tile: 'trail', details: { variant: 'ultra', distanceKm: 50, gainM: 2500, expectedMinutes: 600, cutoffMinutes: 660 }, date: '2027-04-17', name: '', priority: 'top', order: 0 });
    expect(ultra.details?.cutoffMinutes).toBe(660);
    const short = applyGoalEdit(ultra, { details: { ...detailsFromGoal(ultra), variant: 'kort' }, date: '2027-04-17', name: '', now: '2026-10-15T10:00:00Z' });
    expect(short.details?.variant).toBe('kort');
    expect(short.details?.cutoffMinutes).toBeUndefined();
    // The ultra keeps it.
    const still = applyGoalEdit(ultra, { details: { ...detailsFromGoal(ultra), cutoffMinutes: 700 }, date: '2027-04-17', name: '', now: '2026-10-15T10:00:00Z' });
    expect(still.details?.cutoffMinutes).toBe(700);
  });

  it('says the limit in hours', () => {
    expect(limitText(660)).toBe('Dat is 11:00 uur.');
    expect(limitText(undefined)).toBeUndefined();
  });
});

describe('strength goals per exercise in the form of Sterker worden', () => {
  const targets = [{ exercise: 'Barbell Back Squat', kg: 100, reps: 5 }];
  it('are saved with a new goal, edited and removed again', () => {
    const g = buildGoalDraft({ id: 's', now: '2026-10-14T10:00:00Z', tile: 'stronger', details: { strengthTargets: targets }, date: undefined, name: '', priority: 'verkenning', order: 0 });
    expect(g.details?.strengthTargets).toEqual(targets);
    const more = [...targets, { exercise: 'Front Squat', kg: 80, reps: 5 }];
    const edited = applyGoalEdit(g, { details: { ...detailsFromGoal(g), strengthTargets: more }, date: undefined, name: '', now: '2026-10-15T10:00:00Z' });
    expect(edited.details?.strengthTargets).toEqual(more);
    const none = applyGoalEdit(edited, { details: { ...detailsFromGoal(edited), strengthTargets: undefined }, date: undefined, name: '', now: '2026-10-16T10:00:00Z' });
    expect(none.details?.strengthTargets).toBeUndefined();
  });
  it('a goal without strength goals can proceed, the field is optional', () => {
    expect(draftProblems('stronger', {}, undefined, '2026-10-14')).toEqual([]);
  });
});

describe('the kinds in the add sheet', () => {
  it('an empty field with a question as label reads as a normal sentence', () => {
    expect(draftProblems('trek', { distanceKm: 100, gainM: 5000, lossM: 5000, shelter: 'hut' }, '2027-06-26', '2026-10-12')).toContain('Vul het aantal dagen in.');
    expect(draftProblems('trek', { days: 0, distanceKm: 100, gainM: 5000, lossM: 5000, shelter: 'hut', packKg: 0 }, '2027-06-26', '2026-10-12')).toEqual(['Een 0 kan hier niet. Vul een hoger getal in.']);
    // An answer you may leave open may be 0 too: a flat ride.
    expect(draftProblems('bike', { distanceKm: 100, gainM: 0 }, '2027-06-26', '2026-10-12')).toEqual(draftProblems('bike', { distanceKm: 100, gainM: 20 }, '2027-06-26', '2026-10-12'));
    expect(draftProblems('trek', {}, '2027-06-26', '2026-10-12').some((p) => p.includes('?'))).toBe(false);
  });

  it('has a tile per kind, the trek with hut or tent as one', () => {
    expect(ADD_TILES.map((t) => t.id)).toEqual(['trek', 'day_hike', 'mountaineering', 'run_race', 'trail', 'bike', 'triathlon', 'stronger', 'fit']);
    expect(ADD_TILES.every((t) => t.label && t.summary && t.picto)).toBe(true);
  });

  it('asks per kind only what is needed, with an upper limit', () => {
    const trek = questionsFor('trek');
    expect(trek.map((q) => q.key)).toEqual(['days', 'distanceKm', 'gainM', 'lossM', 'packKg', 'shelter']);
    expect(trek.length).toBeLessThanOrEqual(6);
    expect(questionsFor('run_race').map((q) => q.key)).toEqual(['variant', 'distanceKm', 'targetMinutes']);
    // The distance of your own is only asked with "Eigen".
    const own = questionsFor('run_race')[1];
    expect(own.showIf?.({ variant: '10k' })).toBe(false);
    expect(own.showIf?.({ variant: 'eigen' })).toBe(true);
    expect(questionsFor('run_race')[0].choices?.map((c) => c.value)).toEqual(['5k', '10k', 'half', 'marathon', 'eigen']);
    expect(questionsFor('fit').map((q) => q.key)).toEqual(['weeklyMinutes', 'strengthDays']);
    expect(questionsFor('stronger').map((q) => [q.key, q.required])).toEqual([['strengthTargets', false]]);
  });
});

describe('the label that is proposed', () => {
  const race = { tile: 'run_race' as const, details: { variant: 'half', distanceKm: 21.1 } as GoalDetails };
  const trek = { tile: 'trek' as const, details: { shelter: 'hut', days: 4, distanceKm: 15, gainM: 700, lossM: 700 } as GoalDetails };
  const goal = (date: string, kind: TrainingGoal['kind'], priority: TrainingGoal['priority'] = 'top') => ({ ...existing('top', date, priority), kind, details: kind === 'run_race' ? { variant: '10k', distanceKm: 10 } : trek.details });

  it('the first goal is Top', () => {
    expect(suggestPriority([], '2027-02-28', undefined, race)).toBe('top');
  });
  it('a next goal is Voortop when it is before your Top', () => {
    expect(suggestPriority([goal('2027-06-26', 'run_race')], '2027-02-28', undefined, race)).toBe('voortop');
    expect(suggestPriority([goal('2027-06-26', 'trek_hut', undefined)], '2027-02-28', 'top', race)).toBe('voortop');
  });
  it('after your Top it gets the highest label that leaves enough days', () => {
    const later = (date: string, next: typeof race | typeof trek = race) => suggestPriority([goal('2027-06-26', 'run_race')], date, undefined, next);
    expect(later('2027-09-04')).toBe('top');
    expect(later('2027-09-04', trek)).toBe('top');
    expect(later('2027-07-20')).toBe('voortop');
    expect(later('2027-06-28')).toBe('verkenning');
    // A race after a trek counts too.
    expect(suggestPriority([goal('2027-06-26', 'trek_hut')], '2027-09-04', undefined, race)).toBe('top');
  });
  it('a trek beside another planned trek stays Verkenning, also after the goal with the milestones', () => {
    // The first trek is Voortop here, and would lose its build-up to a Top trek after it.
    expect(suggestPriority([goal('2027-06-26', 'run_race'), { ...goal('2027-05-01', 'trek_hut', 'voortop'), id: 'first' }], '2027-09-04', undefined, trek)).toBe('verkenning');
    expect(suggestPriority([goal('2027-06-26', 'run_race'), { ...goal('2027-05-01', 'trek_hut', 'verkenning'), id: 'first' }], '2027-09-04', undefined, trek)).toBe('top');
    expect(suggestPriority([goal('2027-06-26', 'trek_hut')], '2027-09-04', undefined, trek)).toBe('verkenning');
    expect(suggestPriority([existing('gr5', '2027-06-26', undefined)], '2027-09-04', 'gr5', trek)).toBe('verkenning');
  });
  it('without date it is Verkenning', () => {
    expect(suggestPriority([goal('2027-06-26', 'run_race')], undefined, undefined, race)).toBe('verkenning');
  });
});

describe('from answers to a goal', () => {
  const base = { id: 'goal_x', now: NOW, order: 3 };

  it('a running race is a running goal with distance and goal time', () => {
    const g = buildGoalDraft({ ...base, tile: 'run_race', details: { variant: '10k', targetMinutes: 55 }, date: '2027-02-28', name: '', priority: 'voortop' });
    expect(g).toMatchObject({ id: 'goal_x', kind: 'run_race', status: 'active', targetDate: '2027-02-28', priority: 'voortop', priorityChosen: true, planRole: 'secondary', order: 3, name: '10 km wedstrijd' });
    expect(g.details).toMatchObject({ variant: '10k', distanceKm: RACE_KM['10k'], targetMinutes: 55 });
    expect(isRaceGoal(g)).toBe(true);
    expect(g.requirements.find((r) => r.kind === 'targetTime')?.target?.amount).toBe(55);
  });

  it('a trek with tent becomes trek_tent, with days and a stage execution', () => {
    const g = buildGoalDraft({ ...base, tile: 'trek', details: { shelter: 'tent', days: 9, distanceKm: 120, gainM: 3000, lossM: 2800, packKg: 14 }, date: '2027-06-26', name: 'Kungsleden', priority: 'top' });
    expect(g.kind).toBe('trek_tent');
    expect(g.execution).toBe('stages');
    expect(g.planRole).toBe('secondary');
    expect(g.requirements.find((r) => r.kind === 'eventDays')?.target?.amount).toBe(9);
    expect(isRaceGoal(g)).toBe(false);
  });

  // Without a choice the advice counts: a tent.
  it('a trek without choice is a trek with tent, the advice', () => {
    expect(buildGoalDraft({ ...base, tile: 'trek', details: { days: 5 }, date: '2027-06-26', name: 'Tocht', priority: 'top' }).kind).toBe('trek_tent');
  });

  it('a trail run is no race block: the demands are not running', () => {
    const g = buildGoalDraft({ ...base, tile: 'trail', details: { variant: 'kort', distanceKm: 30, gainM: 1500, expectedMinutes: 270 }, date: '2027-09-04', name: 'Trailrun 30 km', priority: 'verkenning' });
    expect(g.kind).toBe('trail');
    expect(isRaceGoal(g)).toBe(false);
    expect(g.planRole).toBe('track');
  });

  it('without date (fit blijven) the goal is paused and without date', () => {
    const g = buildGoalDraft({ ...base, tile: 'fit', details: {}, date: undefined, name: '', priority: 'verkenning' });
    expect(g.status).toBe('paused');
    expect(g.targetDate).toBeUndefined();
    expect(g.name).toBe('Fit blijven');
  });

  it('the name Marathon stays free for the old marathon goal', () => {
    const g = buildGoalDraft({ ...base, tile: 'run_race', details: { variant: 'marathon' }, date: '2027-04-04', name: 'Marathon', priority: 'top' });
    expect(g.name).not.toBe('Marathon');
  });

  it('missing required answers and a date that is impossible', () => {
    expect(draftProblems('run_race', {}, '2027-02-28', '2026-10-12')).toEqual(['Kies een afstand.']);
    expect(draftProblems('run_race', { variant: '10k' }, undefined, '2026-10-12')).toEqual(['Kies een datum.']);
    expect(draftProblems('run_race', { variant: '10k' }, '2025-12-18', '2026-10-12')).toHaveLength(1);
    expect(draftProblems('run_race', { variant: '10k' }, '2027-02-28', '2026-10-12')).toEqual([]);
    expect(draftProblems('fit', {}, undefined, '2026-10-12')).toEqual([]);
    expect(draftProblems('trek', { days: 5 }, '2027-06-26', '2026-10-12')).toContain('Vul de afstand in.');
  });

  it('an own distance asks for a number and becomes the distance of the goal', () => {
    expect(draftProblems('run_race', { variant: 'eigen' }, '2027-02-28', '2026-10-12')).toEqual(['Vul de afstand in.']);
    const g = buildGoalDraft({ ...base, tile: 'run_race', details: { variant: 'eigen', distanceKm: 15 }, date: '2027-02-28', name: '', priority: 'voortop' });
    expect(g.details?.variant).toBeUndefined();
    expect(g.details?.distanceKm).toBe(15);
    expect(g.requirements.find((r) => r.kind === 'distance')?.target?.amount).toBe(15);
  });

  it('a date the goal already had stays allowed, also when it is past', () => {
    expect(draftProblems('run_race', { variant: '10k' }, '2025-12-18', '2026-10-12', '2025-12-18')).toEqual([]);
  });
});

describe('editing with fields that were already empty', () => {
  it('a required field that was already empty does not block Volgende', () => {
    const was = { shelter: 'hut' as const };
    expect(draftProblems('trek', { shelter: 'hut' }, '2027-06-26', '2026-10-12', undefined, was)).toEqual([]);
  });

  it('a field you empty yourself does block', () => {
    const was = { shelter: 'hut' as const, days: 5, distanceKm: 100, gainM: 5000, lossM: 5000 };
    const now = { shelter: 'hut' as const, distanceKm: 100, gainM: 5000, lossM: 5000 };
    expect(draftProblems('trek', now, '2027-06-26', '2026-10-12', undefined, was)).toContain('Vul het aantal dagen in.');
  });

  it('a field that was empty but now gets something odd, or a new goal, still applies', () => {
    expect(draftProblems('trek', { shelter: 'hut' }, '2027-06-26', '2026-10-12')).toContain('Vul het aantal dagen in.');
    expect(draftProblems('trek', { shelter: 'hut', days: 0 }, '2027-06-26', '2026-10-12', undefined, {})).toEqual([]);
  });
});

describe('the pace below the goal time', () => {
  it('says the pace in min/km', () => {
    expect(paceText(10, 47)).toBe('Dat is een tempo van 4:42 min/km.');
    expect(paceText(21.1, 120)).toBe('Dat is een tempo van 5:41 min/km.');
  });
  it('without distance or time nothing', () => {
    expect(paceText(undefined, 45)).toBeUndefined();
    expect(paceText(10, undefined)).toBeUndefined();
    expect(paceText(0, 45)).toBeUndefined();
  });
});

describe('editing an existing goal', () => {
  const stored = (): TrainingGoal => ({
    id: 'g1', name: 'Hardloopwedstrijd', status: 'active', targetDate: '2027-03-06', createdAt: NOW, updatedAt: NOW, kind: 'run_race', priority: 'voortop', planRole: 'secondary', conflictAccepted: ['2027-03-06|2027-06-26'], taperDays: 3, order: 1,
    details: { distanceKm: 10, variant: '10k', targetMinutes: 47 },
    requirements: [
      { id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' },
      { id: 'r2', kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: 47, unit: 'min' }, discipline: 'running' },
    ],
  }) as TrainingGoal;

  it('reads the answers from the goal, with the distance as choice', () => {
    expect(detailsFromGoal(stored())).toMatchObject({ variant: '10k', distanceKm: 10, targetMinutes: 47 });
    expect(tileOfGoal(stored())).toBe('run_race');
    const own = { ...stored(), details: undefined, requirements: [{ id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 15, unit: 'km' }, discipline: 'running' }] } as TrainingGoal;
    expect(detailsFromGoal(own)).toMatchObject({ variant: 'eigen', distanceKm: 15 });
  });

  it('the demands are updated in place and everything else belonging to them stays', () => {
    const next = applyGoalEdit(stored(), { details: { variant: 'half', targetMinutes: 110 }, date: '2027-03-27', name: 'Halve in het voorjaar', now: '2026-12-18T00:00:00.000Z' });
    expect(next).toMatchObject({ id: 'g1', name: 'Halve in het voorjaar', targetDate: '2027-03-27', status: 'active', priority: 'voortop', order: 1, createdAt: NOW, updatedAt: '2026-12-18T00:00:00.000Z', conflictAccepted: ['2027-03-06|2027-06-26'], taperDays: 3 });
    expect(next.requirements.find((r) => r.id === 'r1')?.target?.amount).toBe(21.1);
    expect(next.requirements.find((r) => r.id === 'r2')?.target?.amount).toBe(110);
    expect(next.details).toMatchObject({ variant: 'half', distanceKm: 21.1, targetMinutes: 110 });
  });

  it('an emptied field removes its demand, and other demands of the goal stay', () => {
    const g = { ...stored(), requirements: [...stored().requirements, { id: 'r3', kind: 'consecutiveDays', scope: 'CONSECUTIVE_DAYS', target: { amount: 3, unit: 'days' } }] } as TrainingGoal;
    const next = applyGoalEdit(g, { details: { variant: '10k' }, date: '2027-03-06', name: 'x', now: NOW });
    expect(next.requirements.map((r) => r.id)).toEqual(['r1', 'r3']);
  });

  it('a trek switches from hut to tent and keeps its days and backpack', () => {
    const trek = { id: 't', name: 'Tocht', status: 'active', targetDate: '2027-06-26', createdAt: NOW, updatedAt: NOW, kind: 'trek_hut', requirements: [
      { id: 'a', kind: 'eventDays', scope: 'TOTAL_EVENT', target: { amount: 9, unit: 'days' } }, { id: 'b', kind: 'packWeight', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'kg' } },
    ] } as TrainingGoal;
    expect(detailsFromGoal(trek)).toMatchObject({ days: 9, packKg: 10, shelter: 'hut' });
    const next = applyGoalEdit(trek, { details: { ...detailsFromGoal(trek), shelter: 'tent', packKg: 14 }, date: '2027-06-26', name: 'Tocht', now: NOW });
    expect(next.kind).toBe('trek_tent');
    expect(next.requirements.find((r) => r.id === 'b')?.target?.amount).toBe(14);
    expect(next.requirements.find((r) => r.id === 'a')?.target?.amount).toBe(9);
  });

  // Three choices, and the advice (a tent) is the default.
  it('the choice Slapen is named clearly and defaults to the advice, tent', () => {
    const q = questionsFor('trek').find((x) => x.key === 'shelter');
    expect(q).toMatchObject({ label: 'Slapen', required: true });
    expect(q?.choices).toEqual([{ value: 'tent', label: 'Met tent' }, { value: 'hut', label: 'In hutten' }, { value: 'both', label: 'Hutten en tent' }]);
    expect(defaultDetails('trek')).toEqual({ shelter: 'tent' });
    expect(defaultDetails('run_race')).toEqual({});
  });

  it('an existing GR5 goal goes from huts to tent without losing date, milestones or other data', () => {
    const gr5 = {
      id: 'gr5', name: 'GR5', status: 'active', targetDate: '2027-06-17', createdAt: NOW, updatedAt: NOW, kind: 'trek_hut', priority: 'top', execution: 'stages', planRole: 'main',
      details: { shelter: 'hut', distanceKm: 600, gainM: 30000, lossM: 28000, days: 30, packKg: 14, homeDaysInRow: 2 },
      requirements: [
        { id: 'd', kind: 'distance', scope: 'TOTAL_EVENT', target: { amount: 600, unit: 'km' }, discipline: 'hiking' },
        { id: 'g', kind: 'elevationGain', scope: 'TOTAL_EVENT', target: { amount: 30000, unit: 'm' } },
        { id: 'l', kind: 'elevationLoss', scope: 'TOTAL_EVENT', target: { amount: 28000, unit: 'm' } },
        { id: 'e', kind: 'eventDays', scope: 'TOTAL_EVENT', target: { amount: 30, unit: 'days' }, discipline: 'hiking' },
        { id: 'p', kind: 'packWeight', scope: 'SINGLE_EVENT', target: { amount: 14, unit: 'kg' } },
        { id: 'c', kind: 'consecutiveDays', scope: 'CONSECUTIVE_DAYS', target: { amount: 6, unit: 'days' } },
      ],
    } as TrainingGoal;
    const form = { ...detailsFromGoal(gr5), shelter: 'tent' as const };
    expect(detailsFromGoal(gr5).shelter).toBe('hut');
    const next = applyGoalEdit(gr5, { details: form, date: gr5.targetDate, name: gr5.name, now: '2026-12-18T00:00:00.000Z' });
    expect(next.kind).toBe('trek_tent');
    expect(next.details?.shelter).toBe('tent');
    // What does not change stays: the id (the milestones hang on it), the date, label, role, execution and every
    // requirement.
    expect(next).toMatchObject({ id: 'gr5', targetDate: '2027-06-17', status: 'active', priority: 'top', planRole: 'main', execution: 'stages', name: 'GR5', createdAt: NOW });
    expect(next.requirements).toEqual(gr5.requirements);
    expect(next.details).toMatchObject({ distanceKm: 600, gainM: 30000, lossM: 28000, days: 30, packKg: 14, homeDaysInRow: 2 });
    // And back to huts.
    const back = applyGoalEdit(next, { details: { ...detailsFromGoal(next), shelter: 'hut' }, date: next.targetDate, name: next.name, now: NOW });
    expect(back.kind).toBe('trek_hut');
  });

  it('a name that is empty stays the old one, and Marathon stays Marathon', () => {
    expect(applyGoalEdit(stored(), { details: detailsFromGoal(stored()), date: '2027-03-06', name: '  ', now: NOW }).name).toBe('Hardloopwedstrijd');
    const m = { ...stored(), name: 'Marathon' } as TrainingGoal;
    expect(applyGoalEdit(m, { details: { variant: 'marathon' }, date: '2027-04-04', name: 'Marathon', now: NOW }).name).toBe('Marathon');
  });
});

describe('huts and tent with Doel aanpassen', () => {
  it('beide stays beide and counts as tent', () => {
    const draft = buildGoalDraft({ id: 'g', now: '2026-11-02T07:30:00Z', tile: 'trek', details: { shelter: 'both' }, date: '2027-03-01', name: '', priority: 'top', order: 0 });
    expect(draft.kind).toBe('trek_tent');
    expect(draft.details?.shelter).toBe('both');
    const back = applyGoalEdit(draft, { tile: 'trek', details: { ...detailsFromGoal(draft), shelter: 'hut' }, date: '2027-03-01', name: draft.name, now: '2026-11-03T07:30:00Z' });
    expect(back.kind).toBe('trek_hut');
    expect(back.details?.shelter).toBe('hut');
  });
});

describe('the name follows the distance', () => {
  const race = (name: string, extra: Partial<TrainingGoal> = {}): TrainingGoal => ({
    id: 'g1', name, status: 'active', targetDate: '2027-03-06', createdAt: NOW, updatedAt: NOW, kind: 'run_race', priority: 'top', details: { distanceKm: 21.1, variant: 'half' },
    requirements: [{ id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 21.1, unit: 'km' }, discipline: 'running' }], ...extra,
  }) as TrainingGoal;

  it('a default name goes along to the new distance, an own name stays', () => {
    const half = race('Halve marathon');
    expect(applyGoalEdit(half, { details: { variant: 'marathon' }, date: half.targetDate, name: '', now: NOW }).name).toBe('Hele marathon');
    const own = race('Mijn halve');
    expect(applyGoalEdit(own, { details: { variant: 'marathon' }, date: own.targetDate, name: '', now: NOW }).name).toBe('Mijn halve');
  });

  it('the goal of the quick choice keeps its place and its name follows the distance', () => {
    const slot = race('Halve marathon', { marathonSlot: true });
    const full = applyGoalEdit(slot, { details: { variant: 'marathon' }, date: slot.targetDate, name: '', now: NOW });
    expect(full.name).toBe('Hele marathon');
    expect(full.marathonSlot).toBe(true);
  });

  it('a quick choice goal going to 10 km is called 10 km wedstrijd, also when it was still called Marathon', () => {
    for (const was of ['Halve marathon', 'Marathon', 'Hele marathon']) {
      const slot = race(was, { marathonSlot: true });
      const ten = applyGoalEdit(slot, { details: { variant: '10k' }, date: slot.targetDate, name: '', now: NOW });
      expect(ten.name).toBe('10 km wedstrijd');
      expect(ten.marathonSlot).toBe(true);
    }
    // When editing, the form passes the old name along (GoalFormSheet). That is not a name of your own.
    const slot = race('Halve marathon', { marathonSlot: true });
    expect(applyGoalEdit(slot, { details: { variant: '10k' }, date: slot.targetDate, name: 'Halve marathon', now: NOW }).name).toBe('10 km wedstrijd');
    expect(applyGoalEdit(slot, { details: { variant: '10k' }, date: slot.targetDate, name: 'Stadsloop', now: NOW }).name).toBe('Stadsloop');
  });

  it('an own name on a quick choice goal stays', () => {
    const slot = race('Mijn Marathon', { marathonSlot: true });
    expect(applyGoalEdit(slot, { details: { variant: '10k' }, date: slot.targetDate, name: '', now: NOW }).name).toBe('Mijn Marathon');
  });
});

describe('a trek drafted and changed on its screen', () => {
  const details = { shelter: 'tent' as const, days: 5, distanceKm: 75, gainM: 3500, lossM: 3500, packKg: 14 };
  const draft = () => buildGoalDraft({ id: 't', now: NOW, tile: 'trek', details, date: '2027-07-03', name: '', priority: 'top', order: 0 });
  const inRow = (g: TrainingGoal) => g.requirements.find((r) => r.kind === 'consecutiveDays')?.target?.amount;
  const withDays = (goal: TrainingGoal, days: number) => applyGoalEdit(goal, { tile: 'trek', details: { ...detailsFromGoal(goal), days }, date: goal.targetDate, name: '', now: NOW });

  it('the same answers give the same goal, with an id of its own per requirement', () => {
    expect(draft()).toEqual(draft());
    const ids = draft().requirements.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('the days in a row follow the number of days', () => {
    expect(inRow(withDays(draft(), 8))).toBe(8);
    expect(inRow(withDays(draft(), 3))).toBe(3);
  });

  it('from one day to more, the days in a row come along', () => {
    expect(inRow(withDays(buildGoalDraft({ id: 't', now: NOW, tile: 'trek', details: { ...details, days: 1 }, date: '2027-07-03', name: '', priority: 'top', order: 0 }), 5))).toBe(5);
  });

  const perDay = (kind: 'distance' | 'elevationGain' | 'elevationLoss', amount: number) => ({ id: `d-${kind}`, kind, scope: 'PER_DAY' as const, target: { amount, unit: kind === 'distance' ? 'km' : 'm' } }) as TrainingGoal['requirements'][number];
  const edit = (goal: TrainingGoal, more: object) => applyGoalEdit(goal, { tile: 'trek', details: { ...detailsFromGoal(goal), ...more }, date: goal.targetDate, name: '', now: NOW });

  it('a route that is only known per day reads as a total, stays until you change it, and never becomes a day of the whole trek', () => {
    const old = draft();
    old.requirements = [...old.requirements.filter((r) => !['distance', 'elevationGain', 'elevationLoss'].includes(r.kind)), perDay('distance', 20), perDay('elevationGain', 1000), perDay('elevationLoss', 1000)];
    expect(detailsFromGoal(old)).toMatchObject({ distanceKm: 100, gainM: 5000, lossM: 5000 });
    expect(edit(old, { packKg: 10 }).requirements.filter((r) => r.scope === 'PER_DAY')).toHaveLength(3);
    for (const next of [edit(old, { distanceKm: 75, gainM: 3500, lossM: 3500 }), edit(old, { days: 7 })]) {
      expect(next.requirements.some((r) => r.scope === 'PER_DAY')).toBe(false);
      expect(detailsFromGoal(next).distanceKm).toBe(next.requirements.find((r) => r.kind === 'distance')!.target!.amount);
    }
  });

  it('a training day of your own leaves with the route it was made for', () => {
    const own = draft();
    own.requirements = [...own.requirements, perDay('elevationGain', 1400)];
    expect(detailsFromGoal(own).gainM).toBe(3500);
    expect(edit(own, { packKg: 10 }).requirements.some((r) => r.scope === 'PER_DAY')).toBe(true);
    expect(edit(own, { days: 6 }).requirements.some((r) => r.scope === 'PER_DAY')).toBe(true);
    expect(edit(own, { gainM: 2000 }).requirements.some((r) => r.scope === 'PER_DAY')).toBe(false);
  });

  it('a longest stage of your own stays, as far as it fits', () => {
    const stages = draft();
    stages.requirements = stages.requirements.map((r) => (r.kind === 'consecutiveDays' ? { ...r, target: { amount: 3, unit: 'days' } } : r));
    expect(inRow(withDays(stages, 8))).toBe(3);
    expect(inRow(withDays(stages, 2))).toBe(2);
  });
});
