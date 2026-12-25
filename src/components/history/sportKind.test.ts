import { describe, expect, it } from 'vitest';
import type { SessionTemplate } from '../../models/training';
import { isMountainTrip, sportColor, sportKind, sportPictogram } from './sportKind';
import { lookOfLog } from './logbook/sportLook';

function tpl(over: Partial<SessionTemplate>): SessionTemplate {
  return { id: 'tpl_x', name: 'Test', type: 'cardio', ...over } as SessionTemplate;
}

describe('isMountainTrip', () => {
  it('recognizes the mountain trek by its template', () => {
    expect(isMountainTrip({ id: 'tpl_mountain_hike', type: 'hiking' })).toBe(true);
    expect(isMountainTrip({ templateId: 'tpl_mountain_hike', type: 'hiking' })).toBe(true);
  });
  it('counts a trek (adventure) too', () => {
    expect(isMountainTrip({ id: 'eigen', type: 'adventure' })).toBe(true);
  });
  it('keeps walking and backpack walking apart', () => {
    expect(isMountainTrip({ id: 'tpl_ruck_walk', type: 'hiking' })).toBe(false);
    expect(isMountainTrip({ id: 'tpl_hike_day_one', type: 'hiking' })).toBe(false);
  });
});

describe('sportKind and sportPictogram', () => {
  it('gives a mountain trek its own kind and pictogram', () => {
    const t = tpl({ id: 'tpl_mountain_hike', type: 'hiking', sport: 'hiking' });
    expect(sportKind(t)).toBe('mountain');
    expect(sportPictogram(t)).toBe('bergtocht');
  });
  it('leaves walking as walking', () => {
    const t = tpl({ id: 'tpl_ruck_walk', type: 'hiking', sport: 'hiking' });
    expect(sportKind(t)).toBe('walk');
    expect(sportPictogram(t)).toBe('wandelen');
  });
  it('knows strength, running and rest', () => {
    expect(sportPictogram(tpl({ type: 'strength' }))).toBe('kracht');
    expect(sportPictogram(tpl({ type: 'cardio' }))).toBe('lopen');
    expect(sportPictogram(tpl({ type: 'recovery' }))).toBe('rust');
  });
  it('gives cycling the bike, also when it is under conditioning', () => {
    const t = tpl({ id: 'tpl_bike', type: 'cardio', sport: 'cycling' });
    expect(sportKind(t)).toBe('bike');
    expect(sportPictogram(t)).toBe('fietsen');
  });
});

describe('pictogram for strength without weight', () => {
  const strength = (id: string, names: string[]) =>
    ({ id, name: id, type: 'strength', durationVariants: { full: 30, short: 20 }, exercises: names.map((n, i) => ({ id: `s${i}`, exerciseName: n, sets: 3, reps: '8', priority: 'core' })) }) as unknown as SessionTemplate;

  it('Eigen gewicht and a training with only own body get their own pictogram, the same colour as strength', () => {
    expect(sportPictogram(strength('tpl_bodyweight', ['Push-Up']))).toBe('eigengewicht');
    expect(sportPictogram(strength('eigen', ['Push-Up', 'Pull-Up']))).toBe('eigengewicht');
    expect(sportColor(strength('tpl_bodyweight', []))).toBe(sportColor(strength('x', ['Bench Press'])));
  });

  it('a training with weight or without exercises keeps the dumbbell', () => {
    expect(sportPictogram(strength('tpl_upper_a', ['Bench Press', 'Push-Up']))).toBe('kracht');
    expect(sportPictogram(strength('leeg', []))).toBe('kracht');
  });

  it('a log without template id follows its exercises', () => {
    const sets = (id: string) => [{ exerciseId: id, exerciseName: id, sets: [] }];
    expect(lookOfLog({ type: 'strength', strengthData: [...sets('pull-up'), ...sets('push-up')] }).icon).toBe('eigengewicht');
    expect(lookOfLog({ type: 'strength', strengthData: [...sets('pull-up'), ...sets('barbell-bench-press')] }).icon).toBe('kracht');
    expect(lookOfLog({ type: 'strength', strengthData: [] }).icon).toBe('kracht');
  });

  it('a log follows the same: template or only exercises with own body', () => {
    expect(lookOfLog({ type: 'strength', templateId: 'tpl_bodyweight' }).icon).toBe('eigengewicht');
    expect(lookOfLog({ type: 'strength', templateId: 'tpl_upper_a' }).icon).toBe('kracht');
    expect(lookOfLog({ type: 'strength', templateId: 'tpl_bodyweight' }).label).toBe('Kracht');
  });
});
