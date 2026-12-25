// Profiles that set several switches at once. A profile is no stored field: the separate values stay where they are
// and the profile is read from them each time. A combination that fits no profile is 'aangepast'.

import type { AppSettings } from '../../storage/core/database';
import { resolveBodyCheck, type BodyCheckMode } from '../body/bodyCheckSettings';
import { resolveOverviews, type OverviewSettings } from './overviewSettings';

export type TodayProfile = 'alles' | 'belangrijkst' | 'training' | 'aangepast';
export type TodayProfileChoice = Exclude<TodayProfile, 'aangepast'>;

// The seven choices a profile sets. The mission card is no switch: it is always on Vandaag. What hangs on the morning
// check or the weather stays as you set it.
export interface TodayCardValues {
  morningCheckIn: boolean;
  morningCard: boolean;
  weatherLine: boolean;
  weekReview: boolean;
  completionMoment: boolean;
  introSoundEnabled: boolean;
  bodyCheck: BodyCheckMode;
}

const KEYS: (keyof TodayCardValues)[] = ['morningCheckIn', 'morningCard', 'weatherLine', 'weekReview', 'completionMoment', 'introSoundEnabled', 'bodyCheck'];

const PROFILES: Record<TodayProfileChoice, TodayCardValues> = {
  alles: { morningCheckIn: true, morningCard: true, weatherLine: true, weekReview: true, completionMoment: true, introSoundEnabled: true, bodyCheck: 'reden' },
  belangrijkst: { morningCheckIn: true, morningCard: false, weatherLine: true, weekReview: false, completionMoment: false, introSoundEnabled: false, bodyCheck: 'reden' },
  training: { morningCheckIn: false, morningCard: false, weatherLine: false, weekReview: false, completionMoment: false, introSoundEnabled: false, bodyCheck: 'uit' },
};

export const TODAY_PROFILE_ORDER: TodayProfileChoice[] = ['alles', 'belangrijkst', 'training'];

// Short enough to stand next to the title of a row.
export const TODAY_PROFILE_SHORT: Record<TodayProfile, string> = {
  alles: 'Alles',
  belangrijkst: 'Belangrijkste',
  training: 'Alleen je training',
  aangepast: 'Eigen keuze',
};

type ProfileInput = Pick<AppSettings, 'overviews' | 'introSoundEnabled' | 'bodyCheck'>;

// The values of this moment, with the default where one is missing.
function todayCardValues(settings: Partial<ProfileInput>): TodayCardValues {
  const o = resolveOverviews(settings.overviews);
  return {
    morningCheckIn: o.morningCheckIn,
    morningCard: o.morningCard,
    weatherLine: o.weatherLine,
    weekReview: o.weekReview,
    completionMoment: o.completionMoment,
    introSoundEnabled: settings.introSoundEnabled !== false,
    bodyCheck: resolveBodyCheck(settings),
  };
}

export function matchTodayProfile(settings: Partial<ProfileInput>): TodayProfile {
  const now = todayCardValues(settings);
  const hit = TODAY_PROFILE_ORDER.find((p) => KEYS.every((k) => PROFILES[p][k] === now[k]));
  return hit ?? 'aangepast';
}

// 'aangepast' is an outcome and not a choice, so it is not here.
export function todayProfileValues(profile: TodayProfileChoice): TodayCardValues {
  return { ...PROFILES[profile] };
}

// Only the seven keys; the rest of the overviews stays.
export function todayProfilePatch(profile: TodayProfileChoice, settings: Partial<Pick<AppSettings, 'overviews'>>): ProfileInput {
  const v = todayProfileValues(profile);
  const overviews: OverviewSettings = {
    ...settings.overviews,
    morningCheckIn: v.morningCheckIn,
    morningCard: v.morningCard,
    weatherLine: v.weatherLine,
    weekReview: v.weekReview,
    completionMoment: v.completionMoment,
  };
  return { overviews, introSoundEnabled: v.introSoundEnabled, bodyCheck: v.bodyCheck };
}
