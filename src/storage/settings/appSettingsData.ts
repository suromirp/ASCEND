// The settings of the watch, the other sources and the backup.
// AppSettings joins them with the other groups, and its head says what an absent field means.

import type { WatchBrand } from '../../engine/integrations/watchBrand';
import type { WatchFieldStore } from '../../engine/integrations/watchFields';
import type { ExternalOneRm } from '../../models/metrics';

export interface DataSettings {
  // The ISO time of the last backup. Everything is only on this device, so the reminder to make a backup compares with
  // it.
  lastExportedAt?: string;
  // The ids of the trainings in that backup, with the same time (engine/integrations/backupSince.ts). Belongs to this
  // device and does not travel in a normal backup (storage/integrations/backupExport.ts).
  lastBackupLogs?: { at: string; ids: string[] };
  // The ISO time the reminder was last dismissed. Apart from lastExportedAt, so that dismissing snoozes it for a week
  // instead of until the next opening.
  lastExportReminderDismissedAt?: string;
  // The line about the watch on a training, and the small mark in the Week list (only for sent or failed). Absent =
  // on.
  showWatchStatus?: boolean;
  showWatchStatusOnWeek?: boolean;
  // What goes before the name of a training on the watch: "ASC " ('short', absent = short), "ASCEND \u00b7 " ('long')
  // or nothing. Unless 'none', the description starts with a dated line.
  watchNamePrefix?: 'short' | 'long' | 'none';
  // Whose heart rates the watch gets (engine/integrations/watchHeartRate.ts): 'ascend' (absent = ascend) writes the
  // beats of your own zones as a percentage that intervals.icu turns back into the same beats; 'intervals' sends the
  // name of the zone.
  watchHeartRate?: 'ascend' | 'intervals';
  // An easy or long run gets only an upper limit: the start of zone 1 to the end of zone 2. Absent = on. Only with
  // watchHeartRate 'ascend'.
  watchCalmRun?: boolean;
  // Takes a done or past training out of the intervals.icu agenda at the next round. Absent = on.
  watchRemoveDone?: boolean;
  // A run for which you chose the StairMaster goes to the watch as a walking workout of its own. Absent = on.
  watchPlaceWorkout?: boolean;
  // A walking workout gets fixed beats per minute from your running zones, never a zone
  // (engine/body/walkHeartRate.ts). Absent = on.
  watchWalkBpm?: boolean;
  // The text for Strava on a done training (engine/integrations/activityText.ts). Absent = on.
  stravaText?: boolean;
  // Only the title, or the title and one line why. Absent = title and line.
  stravaTextParts?: 'title' | 'title-line';
  // The page with the data fields for your watch (engine/integrations/watchFields.ts). Absent = on.
  watchFieldsShown?: boolean;
  // Which watch you have (engine/integrations/watchBrand.ts). Absent = Apple Watch on an iPhone, otherwise Garmin.
  watchBrand?: WatchBrand;
  // An id from data/watchModels.ts. Absent or unknown = the first model.
  watchModel?: string;
  // Your own versions next to the advice, at most two per kind of training (cleanWatchFieldStore, resolveVersion).
  watchFieldVersions?: WatchFieldStore;
  // The 1RM per exercise as MacroFactor reports it (engine/integrations/macrofactorOneRm.ts), next to ASCEND's own
  // estimate. This is history: a restore adds to it and never drops a day the device has. Read defensively on import
  // (storage/core/migrations.ts#migrateExternalOneRm).
  externalOneRm?: ExternalOneRm[];
  // Your resting heart rate from your mornings (engine/integrations/sourceAnchors.ts): 'auto' (absent = auto) adjusts it,
  // 'off' means that you set it yourself, and so does 'show' of an older version. `anchorNoticeSeen`: the notices about
  // an adjusted number that you saw or put back (engine/body/heartNotices.ts).
  sourceAnchors?: 'auto' | 'show' | 'off';
  anchorNoticeSeen?: string;
  // The last maximum taken over per source (engine/integrations/sourceAnchors.ts#sourceMaxPatch), so the same value
  // does not come again, also when the history lost its line.
  sourceMaxApplied?: Record<string, number>;
  // Keeps the full series of a run or trek on this device (activityStreams). Absent = on. Off keeps only the derived
  // profile and the kilometres.
  keepStreams?: boolean;
  // The old switch for the series in the backup; streamsBackup replaces it. Absent = on.
  streamsInBackup?: boolean;
  // How much of the full series the backup holds, in base64, because the source may stop giving them
  // (engine/integrations/streamsBackup.ts). Absent = 'twoYears', or 'none' when the old switch is off. Choosing one
  // drops the old switch. The copies from before an import never hold them. Read on import by
  // storage/core/migrations.ts#migrateDataSettings.
  streamsBackup?: 'twoYears' | 'all' | 'none';
  // The date, resting heart rate, HRV, sleep duration and sleep score of each morning travel in the backup as
  // payload.mornings (engine/integrations/morningBackup.ts). Absent = on.
  morningInBackup?: boolean;
  // One line on Vandaag when nothing came in from the watch for three days while the link works
  // (engine/integrations/sourceWatch.ts). Absent = on.
  watchSilence?: boolean;
  // A run at walking pace becomes a walk, and a hard run without a planned training a tempo run
  // (engine/integrations/activityFit.ts). Absent = on.
  watchKindCheck?: boolean;
  // How many months back the one-time fetch of older runs looks (engine/integrations/oldRunsImport.ts). Absent = 12.
  oldRunsMonths?: 3 | 6 | 12 | 24;
  // How often a backup is made by itself (engine/integrations/autoBackup.ts; absent = 'weekly', on Sunday evening),
  // and how many of the files ASCEND wrote itself stay (absent = 8; 0 keeps all). Where the files go and which ones
  // ASCEND wrote belongs to this device and never travels in a backup (storage/integrations/autoBackup.ts).
  autoBackup?: 'off' | 'weekly' | 'daily';
  autoBackupKeep?: 0 | 4 | 8 | 16;
}
