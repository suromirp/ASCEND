// What you turn on or off on Vandaag and in the weather. Only this module decides whether something shows; the
// components ask it. A missing key means the default, so an old backup needs no migration step. The watch part of the
// morning check is not here: that has the switches of storage/integrations/externalActivities.ts (watch use).

import { cleanClock, clockMinutes, type HourRange } from '../../utils/clock';
import type { SessionLog } from '../../models/training';
import { recentPainSpot } from '../body/wellbeing';
import type { MorningCheckIn } from '../../models/checkIn';
import { reviewWeekFor } from '../week/weekReview';

type ReviewDay = 'both' | 'sunday' | 'monday';

// A time of day; older copies hold a whole hour, '4' to '7', which still reads.
export const MORNING_FROM_HOURS: HourRange = { fromHour: 3, toHour: 10 };

export interface OverviewSettings {
  // The week review on Vandaag, and the days on which it appears.
  weekReview?: boolean;
  weekReviewDay?: ReviewDay;
  // The morning check in "Je dag".
  morningCheckIn?: boolean;
  // The morning card at the top of Vandaag (engine/body/morningCard.ts). Only has a use with the morning check on; off
  // leaves the line in "Je dag".
  morningCard?: boolean;
  // The morning after a test or race the card asks about your legs openly, without a suggestion from the leg index
  // (engine/body/morningCard.ts#maxEffortYesterday).
  legsAfterEffort?: boolean;
  // The hour from which the morning starts, so the card and the question do not appear in the middle of the night.
  morningCardFrom?: string;
  // The weather line at a training.
  weatherLine?: boolean;
  // The weather of the day at the top of Vandaag, with what to wear (engine/weather/dayWeather.ts).
  dayWeather?: boolean;
  // Proposals to swap in bad weather (rule WEATHER-SWAP).
  weatherSwap?: boolean;
  // The best moment of the day for an outdoor training (engine/today/bestMoment.ts).
  bestMoment?: boolean;
  // In the Briefing the weather follows a chosen place more than 10 km from home (engine/weather/placeWeather.ts).
  placeWeather?: boolean;
  // Rain in the next hour, just before an outdoor training, only as text on the day itself
  // (engine/weather/rainSoon.ts).
  rainSoon?: boolean;
  // Hills and stairs nearby at a hill or stairs training (engine/route/nearbyTerrain.ts), only as text. A rounded
  // place only goes to OpenStreetMap after the first question on this device.
  hillsNearby?: boolean;
  // The moon at an evening trek or one with a bivouac (engine/route/moon.ts), only as text.
  moonLine?: boolean;
  // UV from 3 and altitude from 1000 m at an outdoor training (engine/route/outdoorSun.ts), only as text.
  uvAltitude?: boolean;
  // The clothing advice with the weather (engine/weather/clothing.ts).
  clothingAdvice?: boolean;
  // A place named "Mijn locatie" is updated when the app opens, if the permission is already there
  // (engine/weather/weatherLocation.ts).
  weatherFollowsLocation?: boolean;
  // The quote on the screen after a training; the screen itself stays.
  completionMoment?: boolean;
}

export type ResolvedOverviews = Required<OverviewSettings>;

export const DEFAULT_OVERVIEWS: ResolvedOverviews = {
  weekReview: true,
  weekReviewDay: 'both',
  morningCheckIn: true,
  morningCard: true,
  legsAfterEffort: true,
  morningCardFrom: '05:00',
  weatherLine: true,
  dayWeather: true,
  weatherSwap: true,
  bestMoment: true,
  placeWeather: true,
  rainSoon: true,
  hillsNearby: true,
  moonLine: true,
  uvAltitude: true,
  clothingAdvice: true,
  weatherFollowsLocation: true,
  completionMoment: true,
};

const REVIEW_DAYS: ReviewDay[] = ['both', 'sunday', 'monday'];
function cleanMorningFrom(raw: unknown): string | undefined {
  const time = typeof raw === 'string' && /^[4-7]$/.test(raw) ? `0${raw}:00` : raw;
  return cleanClock(time, MORNING_FROM_HOURS);
}

// Reads defensively: a backup can come from an older or damaged version.
export function resolveOverviews(raw: OverviewSettings | undefined | null): ResolvedOverviews {
  const r = (raw ?? {}) as Record<string, unknown>;
  const flag = (key: keyof ResolvedOverviews): boolean => (typeof r[key] === 'boolean' ? (r[key] as boolean) : (DEFAULT_OVERVIEWS[key] as boolean));
  const day = REVIEW_DAYS.find((d) => d === r.weekReviewDay) ?? DEFAULT_OVERVIEWS.weekReviewDay;
  return {
    weekReview: flag('weekReview'),
    weekReviewDay: day,
    morningCheckIn: flag('morningCheckIn'),
    morningCard: flag('morningCard'),
    legsAfterEffort: flag('legsAfterEffort'),
    morningCardFrom: cleanMorningFrom(r.morningCardFrom) ?? DEFAULT_OVERVIEWS.morningCardFrom,
    weatherLine: flag('weatherLine'),
    dayWeather: flag('dayWeather'),
    weatherSwap: flag('weatherSwap'),
    bestMoment: flag('bestMoment'),
    placeWeather: flag('placeWeather'),
    rainSoon: flag('rainSoon'),
    hillsNearby: flag('hillsNearby'),
    moonLine: flag('moonLine'),
    uvAltitude: flag('uvAltitude'),
    clothingAdvice: flag('clothingAdvice'),
    weatherFollowsLocation: flag('weatherFollowsLocation'),
    completionMoment: flag('completionMoment'),
  };
}

// Which week the review on Vandaag describes, if any. Sunday is about the week that is running, Monday about the week
// that just ended (weekReview.ts).
export function reviewWeekToShow(today: string, isoWeekday: number, raw: OverviewSettings | undefined): string | undefined {
  const s = resolveOverviews(raw);
  if (!s.weekReview) return undefined;
  if (s.weekReviewDay === 'sunday' && isoWeekday !== 7) return undefined;
  if (s.weekReviewDay === 'monday' && isoWeekday !== 1) return undefined;
  return reviewWeekFor(today, isoWeekday);
}

// Whether the card is there now. On Sunday the week still runs: with a training left today the card waits for the day
// after. When the setting says only Sunday there is no other day, so it shows anyway.
export function weekReviewCardShown(review: { running: boolean; todayLeft: number }, raw: OverviewSettings | undefined): boolean {
  if (!review.running || review.todayLeft === 0) return true;
  return resolveOverviews(raw).weekReviewDay === 'sunday';
}

export const showMorningCardSetting = (raw: OverviewSettings | undefined) => resolveOverviews(raw).morningCheckIn && resolveOverviews(raw).morningCard;
export const askLegsAfterEffort = (raw: OverviewSettings | undefined) => resolveOverviews(raw).legsAfterEffort;
export const showMorningCheckIn = (raw: OverviewSettings | undefined) => resolveOverviews(raw).morningCheckIn;
// The time of day from which the morning starts, in minutes.
export const morningFromMinutes = (raw: OverviewSettings | undefined) => clockMinutes(resolveOverviews(raw).morningCardFrom) as number;
// The morning check also follows up a painful spot of the last 14 days (recentPainSpot, spotWorse). Safety goes before
// a tidy screen, so that one question stays when you turn the check off, without the rest of the check.
export type MorningCheckInMode = 'full' | 'pain_only' | 'none';

export function morningCheckInMode(raw: OverviewSettings | undefined, today: string, logs: SessionLog[], checkIns?: MorningCheckIn[]): MorningCheckInMode {
  if (resolveOverviews(raw).morningCheckIn) return 'full';
  return recentPainSpot(today, logs, checkIns) !== undefined ? 'pain_only' : 'none';
}

export function showMorningCheckInCard(raw: OverviewSettings | undefined, today: string, logs: SessionLog[], checkIns?: MorningCheckIn[]): boolean {
  return morningCheckInMode(raw, today, logs, checkIns) !== 'none';
}

// The weather is only fetched when something uses it. With all four off nothing goes to the weather service, not from
// the service worker for the morning notice either: that looks at the same four (usesWeather in public/day-weather.js,
// and overviewSettings.test.ts keeps them equal).
export const needsWeather = (raw: OverviewSettings | undefined): boolean => {
  const r = resolveOverviews(raw);
  return r.weatherLine || r.dayWeather || r.weatherSwap || r.clothingAdvice;
};

export const showWeatherLine = (raw: OverviewSettings | undefined) => resolveOverviews(raw).weatherLine;
export const showDayWeather = (raw: OverviewSettings | undefined) => resolveOverviews(raw).dayWeather;
export const showClothingAdvice = (raw: OverviewSettings | undefined) => resolveOverviews(raw).clothingAdvice;
export const followsLocation = (raw: OverviewSettings | undefined) => resolveOverviews(raw).weatherFollowsLocation;
export const showWeatherSwap = (raw: OverviewSettings | undefined) => resolveOverviews(raw).weatherSwap;
export const showPlaceWeather = (raw: OverviewSettings | undefined) => resolveOverviews(raw).placeWeather;
export const showBestMoment = (raw: OverviewSettings | undefined) => resolveOverviews(raw).bestMoment;
export const showRainSoon = (raw: OverviewSettings | undefined) => resolveOverviews(raw).rainSoon;
export const showHillsNearby = (raw: OverviewSettings | undefined) => resolveOverviews(raw).hillsNearby;
export const showMoonLine = (raw: OverviewSettings | undefined) => resolveOverviews(raw).moonLine;
export const showUvAltitude = (raw: OverviewSettings | undefined) => resolveOverviews(raw).uvAltitude;
// The screen after a training always stays; the switch only decides about the quote. A reached milestone always gets
// one.
export const showCompletionQuote = (raw: OverviewSettings | undefined, isMilestone = false) => isMilestone || resolveOverviews(raw).completionMoment;
