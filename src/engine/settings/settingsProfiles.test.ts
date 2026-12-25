import { describe, expect, it } from 'vitest';
import { matchTodayProfile, todayProfilePatch, todayProfileValues, TODAY_PROFILE_ORDER, type TodayCardValues } from './settingsProfiles';

const FLAGS = ['morningCheckIn', 'morningCard', 'weatherLine', 'weekReview', 'completionMoment'] as const;

describe('profile Kaarten op Vandaag', () => {
  it('no settings means the advice: everything', () => {
    expect(matchTodayProfile({})).toBe('alles');
  });

  it('every profile gives itself back after applying', () => {
    for (const p of TODAY_PROFILE_ORDER) {
      expect(matchTodayProfile(todayProfilePatch(p, {}))).toBe(p);
    }
  });

  it('applying leaves the other overview settings', () => {
    const patch = todayProfilePatch('training', { overviews: { weekReviewDay: 'monday', bestMoment: false } });
    expect(patch.overviews?.weekReviewDay).toBe('monday');
    expect(patch.overviews?.bestMoment).toBe(false);
  });

  it('the profiles differ from each other', () => {
    const json = TODAY_PROFILE_ORDER.map((p) => JSON.stringify(todayProfileValues(p)));
    expect(new Set(json).size).toBe(3);
  });

  it('every combination of the switches is a profile or adjusted', () => {
    const fitting = TODAY_PROFILE_ORDER.map((p) => todayProfileValues(p));
    let adjusted = 0;
    for (const sound of [true, false]) {
     for (const bodyCheck of ['reden', 'elke-week', 'uit'] as const) {
      for (let mask = 0; mask < 1 << FLAGS.length; mask++) {
        const overviews = Object.fromEntries(FLAGS.map((k, i) => [k, (mask & (1 << i)) !== 0]));
        const now = { ...overviews, introSoundEnabled: sound, bodyCheck } as unknown as TodayCardValues;
        const idx = fitting.findIndex((v) => FLAGS.every((k) => v[k] === now[k]) && v.introSoundEnabled === sound && v.bodyCheck === bodyCheck);
        const got = matchTodayProfile({ overviews, introSoundEnabled: sound, bodyCheck });
        if (idx >= 0) expect(got).toBe(TODAY_PROFILE_ORDER[idx]);
        else {
          expect(got).toBe('aangepast');
          adjusted++;
        }
      }
     }
    }
    expect(adjusted).toBe(2 * 3 * 32 - 3);
  });

  it('a missing sound value counts as on, a single deviation as adjusted', () => {
    expect(matchTodayProfile({ overviews: {} })).toBe('alles');
    expect(matchTodayProfile({ overviews: { weatherLine: false } })).toBe('aangepast');
    expect(matchTodayProfile({ introSoundEnabled: false })).toBe('aangepast');
  });

  it('the card Hoe voelt je lijf? belongs to the profile', () => {
    expect(todayProfileValues('alles').bodyCheck).toBe('reden');
    expect(todayProfileValues('belangrijkst').bodyCheck).toBe('reden');
    expect(todayProfileValues('training').bodyCheck).toBe('uit');
    expect(todayProfilePatch('training', {}).bodyCheck).toBe('uit');
    expect(matchTodayProfile({ bodyCheck: 'uit' })).toBe('aangepast');
    expect(matchTodayProfile({ bodyCheck: 'elke-week' })).toBe('aangepast');
    expect(matchTodayProfile({ bodyCheck: 'rommel' as never })).toBe('alles');
  });

  it('an existing user with a chosen profile keeps their value', () => {
    // Stored by an older profile, with the switch of the question of the week that is gone.
    const oldAll = { morningCheckIn: true, morningCard: true, weatherLine: true, weekReview: true, weeklyQuestion: true, completionMoment: true };
    const oldMostImportant = { morningCheckIn: true, morningCard: false, weatherLine: true, weekReview: false, weeklyQuestion: false, completionMoment: false };
    expect(matchTodayProfile({ overviews: oldAll })).toBe('alles');
    expect(matchTodayProfile({ overviews: oldMostImportant, introSoundEnabled: false })).toBe('belangrijkst');
  });
});
