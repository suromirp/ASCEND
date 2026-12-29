// The settings (AppSettings) with their defaults, and whether today's stretches are ticked off.

import type { StoredLockShows } from '../../engine/settings/forgeLockSetting';
import type { Language } from '../../text/language';
import type { AboveMission } from '../../engine/today/todayCards';
import { archiveLegAnswers } from '../../engine/body/legIndexLearning';
import { todayISO } from '../../utils/dates';
import type { OverviewSettings } from '../../engine/settings/overviewSettings';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { keepStrengthHistory, mergeStrengthChange } from '../../engine/forge/program/strengthSettings/strengthSettingsMerge';
import type { StrengthStart } from '../../engine/planning/strengthStart';
import { MetaRepo } from '../core/databaseRepos';
import type { PlanningSettings } from './appSettingsPlanning';
import type { BodySettings } from './appSettingsBody';
import type { RunningSettings } from './appSettingsRunning';
import type { RouteSettings } from './appSettingsRoute';
import type { DataSettings } from './appSettingsData';

// The choices of the user, one object under one meta key. The first two fields are required and come from
// DEFAULT_SETTINGS. Unless a field says otherwise the rest is optional and additive: an absent choice means the advice,
// an absent answer or list means nothing stored; it is read defensively, a backup carries it, and a new field needs no
// migration step.
// Changing the meaning or the shape of a field does need one.
export interface AppSettings extends PlanningSettings, BodySettings, RunningSettings, RouteSettings, DataSettings {
  // An old switch for strength kept in MacroFactor. It stays in storage but nothing reads it as on
  // (engine/forge/program/strengthProgram.ts#strengthTrackedExternally).
  strengthTrackedExternally: boolean;
  // The sound of the opening screen (utils/openingSound.ts, Android app only) and the alarm of a countdown.
  introSoundEnabled: boolean;
  // The season strip on Ascend (engine/goals/goalList.ts#seasonStrip). Absent = on.
  showSeasonStrip?: boolean;
  // The skill goals on Ascend (models/skillGoals.ts). Absent = on. Off only hides them: the goals and their cleared
  // steps stay.
  showSkillGoals?: boolean;
  // What you marked as read, and this week's lesson (engine/week/weeklyLesson.ts).
  knowledge?: { read?: string[]; week?: { weekStart: string; topicId: string } };
  // A big proposal comes forward once as a sheet when the app opens (components/today/FirstAdviceHost.tsx). Absent =
  // on; off leaves the card.
  firstAdviceSheet?: boolean;
  /** "Scherm na je training": it opens by itself for what the watch ticked off. Absent means on. */
  doneScreenOpens?: boolean;
  // Which advice already came as a sheet: per advice id the day and how often you put it off
  // (engine/today/adviceFirst.ts). This is no answer to the advice; adviceResponses is not touched. Cleaned on import
  // (storage/core/migrations.ts#migrateFirstSheet).
  firstSheet?: Record<string, { shownOn: string; snoozes: number }>;
  // How many cards on Vandaag may stand above the mission (engine/today/todayCards.ts). Absent = 1.
  cardsAboveMission?: AboveMission;
  // Swiping a set to the left to remove it (components/forge/session/SwipeRow.tsx). Absent = on.
  forgeSwipeDelete?: boolean;
  // One exercise per screen ('scherm', absent = scherm) or all below each other (engine/forge/session/forgeLayout.ts).
  forgeLayout?: 'scherm' | 'lijst';
  // Only the sets with a change, or all sets (engine/forge/session/forgeLog/forgeLogLines.ts#resolveForgeLogView). Absent =
  // 'wijzigingen'.
  forgeLogView?: 'wijzigingen' | 'alle';
  // In minutes. When you come back to a running training and your last action was this long ago, Forge asks whether
  // that time counts (engine/forge/session/forgeSession.ts). Absent = 45; 0 is off.
  forgeLongBreak?: 0 | 30 | 45 | 60 | 90;
  // In hours. After this long without an action a running training becomes a draft that asks for a choice, and always
  // after midnight (engine/forge/session/forgeSession.ts#leftSession). Absent = 12; 0 is only midnight.
  forgeLeftAfter?: 0 | 4 | 8 | 12;
  // Forge shortens a strength training to about this many minutes, accessories first
  // (engine/forge/session/forgeTimeCap.ts#resolveTimeCap). 0 is off, also for an absent value.
  forgeCapStrength?: 0 | 45 | 60 | 75 | 90;
  forgeCapLegs?: 0 | 45 | 60 | 75 | 90;
  // The order of the blocks per page (engine/today/cardOrder.ts#resolveCardOrder). Unknown and double ids are dropped.
  cardOrder?: { stand?: string[] };
  // A short tap in your hand at a switch, a ticked set, picking up a training and Akkoord. Absent = on. The rest
  // signal of Forge does not follow it.
  haptics?: boolean;
  // ASCEND may ask for your place now, for the weather and for where you are on a stage
  // (engine/settings/locationSetting.ts). Absent = off, except for someone whose weather already follows "Mijn
  // locatie". Never holds a place.
  locationOn?: boolean;
  // Less time today (engine/today/shorterToday.ts): 'kern' (absent = kern) keeps the core of the training, 'volume'
  // does everything with less, 'off' hides the line.
  shorterToday?: 'kern' | 'volume' | 'off';
  // A travel task on Vandaag (engine/today/yourDay.ts#journeyRowOnToday): only in the last week it can still be done
  // ('last-week', absent = last-week), every week or never.
  journeyOnToday?: 'last-week' | 'every-week' | 'never';
  // What shows on Vandaag and what ASCEND proposes (engine/settings/overviewSettings.ts).
  overviews?: OverviewSettings;
  // The switch of Forge, its choices and the gym profile (engine/forge/program/strengthSettings/). Missing keys mean
  // the advice; an import keeps only valid values (storage/integrations/backupNormalize.ts).
  strengthModel?: StrengthSettings;
  // The light start with strength for someone who never lifted (engine/planning/strengthStart.ts): since when, and the
  // day of your Akkoord on the ordinary exercises. Absent = the ordinary trainings.
  strengthStart?: StrengthStart;
  // What the back button does on a tab, and for how many minutes after a restart the app opens where you were (0 =
  // never). See engine/settings/navigationSettings.ts. An import keeps only valid values
  // (storage/core/migrations.ts#cleanNavigationSettings).
  tabBack?: 'today' | 'previous';
  resumeMinutes?: number;
  // How much the app moves (engine/settings/motionSettings.ts). Absent = 'full'.
  motion?: 'full' | 'calm' | 'off';
  // The language of the app (engine/settings/languageSettings.ts). Absent = the language it runs in, Dutch unless English
  // was chosen on this device. The start reads a copy of it (text/languageCopy.ts).
  language?: Language;
  // The language of the quote on Vandaag (engine/settings/quoteSettings.ts). Absent = 'en'.
  quoteLanguage?: 'en' | 'nl' | 'off';
  // The muscle map and the drawing of an exercise in Forge ('beide', absent = beide), only the map, or nothing
  // (engine/settings/exerciseArtSettings.ts).
  exerciseArt?: 'beide' | 'spierkaart' | 'uit';
  // The rest of the explanation of an exercise is already open
  // (engine/settings/exerciseArtSettings.ts#resolveGuideOpen). Absent = off.
  guideOpen?: boolean;
  // The light or dark sky on the tabs (engine/settings/skySettings.ts): by the clock ('auto', absent = auto) or fixed,
  // and from when it is dark.
  sky?: 'auto' | 'day' | 'night';
  skyNightFrom?: string;
  // The notices of the Android app (engine/core/deviceNotices.ts): at the end of the rest in Forge, also with the
  // screen off, and on Sunday about the week. Absent = on, at 19:00. In the browser they do nothing.
  restNotice?: boolean;
  weekNotice?: boolean;
  weekNoticeTime?: string;
  // Forge above the lock screen of the phone, and its live notification (engine/forge/session/lockScreen.ts). Only in
  // the Android app. 'notice' is only the notification (engine/settings/forgeLockSetting.ts). Absent = both.
  forgeOnLock?: StoredLockShows;
  // The creatine reminder (engine/core/creatine.ts). Absent = off, at 08:00.
  creatineReminder?: 'off' | 'daily' | 'training';
  creatineTime?: string;
  // From this time on Vandaag looks at tomorrow (engine/today/eveningBefore.ts), with a notice as a separate choice.
  // Absent = on from 20:00, with the notice off.
  eveningBefore?: boolean;
  eveningBeforeTime?: string;
  eveningNotice?: boolean;
  // The Android app silently fetches a newer web version for the next start (engine/core/liveUpdate.ts). Absent = on.
  autoUpdate?: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  strengthTrackedExternally: false,
  introSoundEnabled: true,
};

export interface SettingsWrite {
  /**
   * The strength model that the one in the patch was built from. With it only the difference is written, over what is
   * stored now (strengthSettingsMerge.ts). Without it the model goes as a whole, apart from its history.
   */
  strengthBase?: StrengthSettings;
}

export const SettingsRepo = {
  get: async (): Promise<AppSettings> => {
    const stored = await MetaRepo.get<Partial<AppSettings>>('settings');
    return { ...DEFAULT_SETTINGS, ...stored };
  },
  set: async (patch: Partial<AppSettings>, write: SettingsWrite = {}): Promise<AppSettings> => {
    return MetaRepo.update<AppSettings>('settings', (stored) => {
      const next = { ...DEFAULT_SETTINGS, ...stored, ...patch };
      // What falls out of the 60 morning checks goes to your own leg index
      // (engine/body/legIndexLearning.ts#archiveLegAnswers). Also when the patch itself has legAnswers, because an
      // import writes both: what falls out is then added to the list of the patch. Otherwise the mornings the device
      // loses would be gone.
      if (patch.morningCheckIns) {
        const base = patch.legAnswers ?? stored?.legAnswers;
        const kept = archiveLegAnswers(base, stored?.morningCheckIns, patch.morningCheckIns, todayISO());
        if (kept !== base) next.legAnswers = kept;
      }
      if ('strengthModel' in patch) {
        next.strengthModel = 'strengthBase' in write
          ? mergeStrengthChange(write.strengthBase, patch.strengthModel, stored?.strengthModel)
          : keepStrengthHistory(stored?.strengthModel, patch.strengthModel);
      }
      return next;
    });
  },
};

// The ISO date each stretch routine was last ticked off, not a boolean: comparing that date with today resets the tick
// every day without any cleaning up.
export interface StretchCompletion {
  morning?: string;
  evening?: string;
}

export const StretchCompletionRepo = {
  get: async (): Promise<StretchCompletion> => {
    return (await MetaRepo.get<StretchCompletion>('stretchCompletion')) ?? {};
  },
  set: async (patch: Partial<StretchCompletion>): Promise<StretchCompletion> => {
    return MetaRepo.update<StretchCompletion>('stretchCompletion', (stored) => ({ ...(stored ?? {}), ...patch }));
  },
};
