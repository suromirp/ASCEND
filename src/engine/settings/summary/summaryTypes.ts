// What the settings rows are computed from, and what a row says.

import type { GoalSettingUse } from '../../goals/settingUse';
import type { AppSettings } from '../../../storage/core/database';
import type { Weekday } from '../../../models/goalEngineConfig';
import type { HealthConnectErrorKind } from '../../../models/healthConnect';
import type { WatchUse } from '../../integrations/watchUse';
import { type TrekShelter } from '../../route/trekShelter';
import { type NoticeSupport } from '../../body/morningNotice';
import { type DevicePermissions } from '../../core/deviceNotices';
import { type Figure } from '../figureSettings';
import type { IntervalsHrBasis, ThresholdKeeping } from '../../integrations/watchHeartRate';
import { type AutoBackupFailureReason, type BackupWhere } from '../../integrations/autoBackup';
import { type StorageEstimate } from '../../core/storageUse';
import { type SettingsSource } from '../settingsPending';
import type { SessionTemplate } from '../../../models/training';

export interface RowSummary {
  // Another title than the fixed one.
  title?: string;
  value?: string;
  sub?: string;
  // ASCEND keeps this itself: the label "auto".
  auto?: boolean;
  // Not set or off: dimmed.
  dim?: boolean;
  // 'warn' asks for attention, in amber.
  dot?: 'ok' | 'no' | 'warn';
  // A switch: on or off.
  checked?: boolean;
  // The whole row is dimmed: it does nothing now because another setting is off. You can still set it.
  off?: boolean;
  // The row does not belong here now.
  hidden?: boolean;
}

export interface PhoneFacts {
  vibrates: boolean;
  staysAwake: boolean;
  appleMobile: boolean;
  // The installed app can read a chest strap (integrations/heartStrap.ts).
  strap?: boolean;
  // It can keep routes and maps for without internet (state/offline.ts).
  offline?: boolean;
}

export interface SettingsFacts {
  today: string;
  settings: AppSettings;
  // The trainings, for what only counts while its place in the template is still right.
  templates?: SessionTemplate[];
  // The days you train on, 1 (Monday) to 7 (engine/week/trainingDays.ts).
  trainingDays?: number[];
  // Minutes per weekday as they are with the planning.
  dailyTimeBudget: Partial<Record<Weekday, { preferredMinutes: number }>>;
  // Whether the minutes per day count. Absent = on (engine/week/timeBudget.ts).
  timeBudgetOn?: boolean;
  pairing: 'automatic' | 'always' | 'only_if_useful' | 'never';
  // The week in the whole programme, and the phase with its own count: the one Vandaag and Week name.
  position: { weekInProgram: number; totalWeeks: number; phaseName: string; phaseWeek: number; phaseWeeks: number } | null;
  goal: { name: string; date: string } | null;
  // The race ahead (engine/goals/raceGoal.ts). Only for what is said about the goal; `goal` wins.
  raceGoal?: { name: string; date: string } | null;
  // Which of the choices of "Klaar voor je doel" the goals ahead make use of. Absent means none.
  goalUse?: GoalSettingUse;
  // What this phone can do (integrations/deviceShell.ts#deviceCan). Absent means it can do everything.
  phone?: PhoneFacts;
  // There is only a wish in the list (engine/goals/wishGoal.ts), and the row says so.
  idleWish?: boolean;
  // The main goal is a trek itself, so the row may not say there are none.
  mainIsTrek?: boolean;
  // A goal that is a trek: the travel planner and the packing list are then in the search field.
  trekGoal?: boolean;
  // A mountain goal or mountain trek, also without a main goal (engine/route/descentClock.ts#descentClockContext).
  mountain?: boolean;
  // Your own treks that are still to come, and other days off or holidays.
  treks: number;
  vacations: number;
  activeInjuries: number;
  // What a source knows about you for the figure; none gives it yet.
  linkedSex?: Figure | null;
  // What ASCEND does with your ambition now: it falls back to 'standaard' with pain.
  ambition: { chosen: 'rustig' | 'standaard' | 'stevig'; effective: 'rustig' | 'standaard' | 'stevig'; reason?: string };
  // The newest weight that counts. `trendKg` is the trend, when that setting is on and there are enough weights
  // (engine/body/weightTrend.ts#weightShown).
  weight: { kg: number; source: string; date: string; trendKg?: number } | null;
  // There are weights with a body fat percentage (engine/body/bodyFat.ts). Without them the switch is not there.
  hasBodyFat?: boolean;
  // The link with the watch; null when nobody has looked yet.
  watch: { linked: boolean; syncedAt?: string; use: WatchUse; autoTick: boolean; leads: boolean; sendEnabled: boolean; corrections?: boolean; hrBasis?: IntervalsHrBasis; threshold?: ThresholdKeeping; beats?: 'ok' | 'off' } | null;
  // The stored duration per strength training, learned or estimated.
  strengthDurations: { name: string; minutes: number; source: 'learned' | 'estimate' | 'default'; basedOn: number }[];
  // Open tasks in the travel planner, and the base weight of the packing list in kg.
  journeyOpen?: number;
  // The kilometres counted since the mountain boots; absent while there is no date.
  bootKm?: number;
  packKg?: number;
  // Where you sleep on your trek (engine/route/trekShelter.ts); absent when it was not worked out.
  shelter?: TrekShelter;
  // Whether the browser can remember a fixed folder, and whether one was chosen.
  folderSupported: boolean;
  folderChosen: boolean;
  // The automatic backup on this device: where the last one is, the folder it can go to silently (in the browser only
  // when the fixed folder is chosen) and the reason when the last attempt failed. Absent while this was not read yet.
  autoBackup?: { platform: 'app' | 'browser'; where?: BackupWhere; folder?: string; failure?: AutoBackupFailureReason;
    // Only in the app: whether ASCEND may write in the folder, and when the last automatic backup succeeded.
    access?: 'ready' | 'needs-tap' | 'denied'; lastAutoAt?: string };
  storage: 'protected' | 'not_protected' | 'unsupported' | undefined;
  // The space the full series take, in bytes; absent while it was not counted yet.
  streamsBytes?: number;
  // The space the app uses on this device (storage/core/storageEstimate.ts); absent while it was not measured yet.
  storageUse?: StorageEstimate;
  snapshots: number;
  buildLabel: string;
  // Whether the choice for the long Sunday is there.
  longSundayVisible: boolean;
  // The calm start with a goal still runs (the first two weeks).
  calmStartOpen?: boolean;
  // The light start with strength: the step it is on, or that it can be offered.
  strengthStart?: { value: string; off: boolean };
  // No goal on Ascend: then the row for the week budget is there.
  noGoal?: boolean;
  // What this phone can do for the morning notice and whether notices are allowed; absent while unknown, and then only
  // the switch counts.
  notice?: { support: NoticeSupport; granted: boolean };
  // What the phone allows; absent while it is not in yet, 'unknown' when it took longer than two seconds.
  device?: DevicePermissions | 'unknown';
  // The app can update its web part itself (the Android app).
  liveUpdate?: boolean;
  // Reading the state of the link failed: the row says that, instead of offering to link as if you never did.
  watchUnreadable?: boolean;
  // Health Connect on this device; absent while it was not read yet.
  healthConnect?: HealthConnectFacts;
  // Sources that are not in yet the first time (engine/settings/settingsPending.ts).
  pending?: readonly SettingsSource[];
  // Sources that took too long or failed the first time: their rows say "Onbekend", never a made-up value.
  unknown?: readonly SettingsSource[];
}

export interface HealthConnectFacts {
  // Whether ASCEND runs as the Android app; Health Connect only exists there.
  inApp: boolean;
  enabled: boolean;
  fetchedAt?: string;
  errorKind?: HealthConnectErrorKind;
  // Whether ASCEND may read your weight.
  weightGranted?: boolean;
  // One line per kind with what the last round gave (engine/integrations/healthConnectRound.ts).
  roundLines?: string[];
}
