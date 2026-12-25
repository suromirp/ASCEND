// The settings and answers about your body: illness, the morning, sleep, weight, sweat, notes and tired legs.
// AppSettings joins them with the other groups, and its head says what an absent field means.

import type { IllnessEpisode } from '../../models/illness';
import type { ReentryChoice, ReentryWeek } from '../../engine/body/reentry';
import type { WeightEntry } from '../../models/metrics';
import type { SweatEntry, SweatPre } from '../../models/sweat';
import type { MorningCheckIn, NightJudgment, WeeklyHealthCheck } from '../../models/checkIn';
import type { LegEaseDay } from '../../models/legEase';
import type { LegAnswer, LegFactorEntry } from '../../models/legIndex';
import type { InfluenceEntry } from '../../models/influence';
import type { MorningNoticeSettings } from '../../engine/body/morningNotice';

export interface BodySettings {
  // The periods you reported as ill (engine/body/illness.ts).
  illnessEpisodes?: IllnessEpisode[];
  // Starting again gently after a pause (engine/body/reentry.ts). The advice is three quarters.
  reentry?: ReentryChoice;
  // The gentle weeks you gave Akkoord for (engine/body/reentry.ts#ReentryWeek). Only written through the proposal; the
  // duration registers read them.
  reentryWeeks?: ReentryWeek[];
  // After a pause without illness, a light missed training on your first rest day is proposed
  // (engine/body/reentry.ts#reentryCatchUp). Absent = on.
  reentryCatchUp?: boolean;
  // Your weights (engine/body/bodyWeight.ts), each with its source. Kept with the settings so they travel in a backup
  // without a schema change.
  weightEntries?: WeightEntry[];
  // The morning check: legs, energy and sleep (models/checkIn.ts).
  morningCheckIns?: MorningCheckIn[];
  // Your own verdict per date on a night the watch only partly measured (engine/body/shortNight.ts). The numbers of
  // the watch never change. Read defensively on import (storage/core/migrations.ts#migrateNightJudgments).
  nightJudgments?: NightJudgment[];
  // Your weights before and after a training, for the sweat loss (engine/body/sweat.ts). A list next to the logs, so a
  // log never changes. Cleaned on import (storage/core/migrations.ts#migrateSweatEntries) and merged per id.
  sweatEntries?: SweatEntry[];
  // Your weight from before a training, kept until the log of that day is there: one per day, for two weeks
  // (storage/core/migrations.ts#migrateSweatPre).
  sweatPre?: SweatPre[];
  // The reminder to weigh yourself and the row when you finish a training. Absent = on.
  askSweat?: boolean;
  // Asks instead of warns when the watch saw doubtfully little sleep. Absent = on.
  askShortNight?: boolean;
  // Compares the last two weeks of sleep with a fixed limit (engine/body/sleepPattern.ts). Absent = on.
  sleepPattern?: boolean;
  // After two weeks of short sleep a proposal to make the hardest run of the week easy, with Akkoord
  // (engine/today/adviceSleep.ts). Needs `sleepPattern`. Absent = on.
  sleepProposals?: boolean;
  // In minutes. An average of two weeks below this counts as short. Absent = 420; nothing stricter than 7 hours is
  // offered.
  sleepNeedMinutes?: 420 | 390;
  // A question on Vandaag when resting heart rate and HRV are off together two mornings in a row
  // (engine/body/illnessSigns.ts). Absent = on.
  illnessSigns?: boolean;
  // One morning with both signals after a normal night is enough for that question. Absent = on.
  illnessSignsOneMorning?: boolean;
  // The three watch numbers with a word each on the morning card, and a question when two of the three are off
  // (engine/body/morningRule.ts). Absent = on.
  morningRule?: boolean;
  // When two of the three watch numbers are off and a hard session is planned today, a proposal with Akkoord to do it
  // later (engine/body/morningProposal.ts). Absent = on.
  morningProposal?: boolean;
  // Your own notes about a day or a training (models/influence.ts). They never change a log or the numbers of the
  // watch. Read defensively on import (storage/core/migrations.ts#migrateInfluences) and merged per id on a restore.
  influences?: InfluenceEntry[];
  // The switches for those notes. Absent = the advice: the sign at a deviating heart rate and the overview are on, and
  // the possible cause includes your pattern.
  influenceSign?: boolean;
  influenceCause?: 'uit' | 'weet' | 'patroon';
  influenceOverview?: boolean;
  influenceTestMove?: boolean;
  // The explanations name alcohol and cannabis (absent = on), or use neutral words. Your own chips stay.
  influenceNames?: boolean;
  // The one question per week in the week review (models/checkIn.ts).
  weeklyHealthChecks?: WeeklyHealthCheck[];
  // An ISO date.
  weightReminderSnoozedAt?: string;
  // Days between weight reminders. Absent = 14; 0 never reminds.
  weightReminderDays?: number;
  // The weight from a MacroFactor export counts (engine/body/bodyWeight.ts#weightsInUse). Absent = on; off keeps it
  // stored but does not use it.
  weightFromMacroFactor?: boolean;
  // A round of Health Connect reads your weights and they count (engine/body/bodyWeight.ts#weightsInUse). Absent = on;
  // off reads nothing and does not use what is stored.
  weightFromHealthConnect?: boolean;
  // Shows the trend over your weights of the last 14 days instead of the latest one (engine/body/weightTrend.ts).
  // Absent = on. What the calculations use is `weightForLoad`.
  weightTrend?: boolean;
  // The weight with which Forge (bodyweight, assisted pull-ups, dips), the share of the pack and the leg index work
  // (engine/body/weightTrend.ts#loadWeight). 'trend' (absent = trend) falls back on the latest weight when there are
  // too few.
  weightForLoad?: 'trend' | 'latest';
  // The period with which the weight overview opens (engine/body/weightOverview.ts). Absent = '4w'. Only what you see.
  weightRange?: '4w' | '3m' | '1y';
  // The weight card on Je stand and the weights in the logbook (engine/body/weightCard.ts). Absent = on as soon as
  // there is a weight. Only what you see.
  weightCard?: boolean;
  // Shows the body fat and the fat-free mass from the weights (engine/body/bodyFat.ts). Absent = on; off keeps them
  // stored.
  showBodyFat?: boolean;
  // When the card that asks about your body comes: only with a reason ('reden', absent = reden), every week or never
  // (engine/body/bodyCheck.ts#resolveBodyCheck).
  bodyCheck?: 'reden' | 'elke-week' | 'uit';
  // With sore legs, a hard run earlier that day or a high leg index: a proposal for a lighter leg day or a day later
  // ('voorstel', absent = voorstel), only the line with the fact ('regel') or nothing. `legEaseHow` says how light.
  // See engine/body/legDayEase.ts and engine/settings/legEaseSettings.ts.
  legEase?: 'voorstel' | 'regel' | 'uit';
  legEaseHow?: 'standaard' | 'alleen-gewicht' | 'extra';
  // What you chose on a day with tired legs, per date and training (models/legEase.ts). A list next to the logs, the
  // last 60. Read defensively on import (storage/core/migrations.ts#migrateLegEaseDays) and merged per date and
  // session.
  legEaseDays?: LegEaseDay[];
  // Your own leg index (engine/body/legIndexLearning.ts). legAnswers holds the answers about your legs that fall out
  // of the 60 morning checks, for 180 days, never rewritten; SettingsRepo.set fills it. legFactorLog holds every
  // decision about the factor and is only added to; the last row that sets the factor counts. legIndexLearning: 'aan'
  // (absent = aan) proposes and you decide, 'uit' means factor 1. Cleaned on import
  // (storage/core/migrations.ts#migrateLegAnswers, #migrateLegFactorLog) and merged on a restore (backupMerge.ts).
  legAnswers?: LegAnswer[];
  legFactorLog?: LegFactorEntry[];
  legIndexLearning?: 'aan' | 'uit';
  // The figure on Lichaam (engine/settings/figureSettings.ts). Absent = 'auto': from the source when it knows,
  // otherwise a man.
  figure?: 'auto' | 'man' | 'vrouw';
  // A notice in the morning with the question how you feel (engine/body/morningNotice.ts). Absent = off, at 07:30. The
  // service worker reads this record from IndexedDB, so keep the name and the shape. The permission of the phone does
  // not travel in a backup.
  morningNotice?: MorningNoticeSettings;
}
