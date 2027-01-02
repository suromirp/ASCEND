// The shape of one setting. Each setting is defined once, in the file of its group, in the order of the page: a row,
// followed by what is in its sheet. The explanation is in help/<group>.ts, so that long text does not load at the
// start of the app.

import type { SettingsPageId } from '../../../data/settingsLayout';
import type { HourRange } from '../../../utils/clock';
import type { AppSettings } from '../../../storage/core/database';

// What this phone and this data are, for the conditions (engine/settings/settingsSummary.ts#rowContext).
export interface RowContext {
  // The watch is a Garmin (engine/integrations/watchBrand.ts).
  garminWatch: boolean;
  // Not an iPhone or iPad, so what only the Android app can do may be named.
  androidPhone: boolean;
  // The installed Android app can read a chest strap itself.
  strap?: boolean;
  // It can keep routes and maps for without internet.
  offline?: boolean;
  // The watch is linked through intervals.icu; the next ones say what is used from the watch.
  garmin: boolean;
  // Health Connect is on (only in the Android app).
  healthConnect: boolean;
  activities: boolean;
  sendToWatch: boolean;
  // A main goal, a program with weeks, a trek that is still to come.
  goal: boolean;
  program: boolean;
  trek: boolean;
  // A goal that is a trek (engine/goals/journeyAccess.ts#hasTrekGoal).
  trekGoal: boolean;
  // A mountain goal or mountain trek, also when it is no main goal (engine/route/descentClock.ts#descentClockContext).
  mountain: boolean;
  // There are strength trainings in the planning.
  strengthTrainings: boolean;
  longSundayVisible: boolean;
  // The calm start with a goal still runs (engine/today/calmStart.ts#calmStartOpen).
  calmStart?: boolean;
  // There is a light start with strength, or it can be offered (engine/planning/strengthStart.ts#strengthStartView).
  strengthStart?: boolean;
  // No goal on Ascend: then a direction with a week budget holds.
  noGoal: boolean;
  // A race still to come, also without a main goal.
  race: boolean;
  // What the goals ahead make of the choices of "Klaar voor je doel" (engine/goals/settingUse.ts).
  timedRace?: boolean;
  strengthGoal?: boolean;
  limitGoal?: boolean;
  // False on an iPhone or iPad.
  backButton: boolean;
  // Two trainings on one day are allowed.
  sameDayAllowed: boolean;
  // What this device can do or has.
  folderSupported: boolean;
  noticeAvailable: boolean;
  // Notices at a fixed moment, also with the screen off (the Android app).
  timed: boolean;
  // The app can update its web part itself (the Android app).
  liveUpdate: boolean;
  bodyFat: boolean;
}

export interface Blocker {
  ok: (s: AppSettings, c: RowContext) => boolean;
  // The sentence for the search field, "Zichtbaar zodra ...".
  reason: string;
  // The id of the setting that solves this; a tap in the search field goes there.
  parent: string;
}

// One choice: a title, a line above it, the advice, and per option a name, a line and sometimes a shorter value for in
// the row. The sheet and the summary both read it here.
export interface ChoiceDef<T extends string | number> {
  // The group above the title in the sheet.
  group: string;
  title: string;
  line?: string;
  advice: T;
  // The key of the explanation (helpKey ?? id of a definition).
  help?: string;
  // A time of day, chosen on the time picker instead of from a list. `options` then holds only what is no time, such
  // as "Met de zon". `prefix` goes before the time in the row.
  time?: HourRange & { prefix?: string };
  // `vibrates`: the choice does nothing without vibration and is then not offered.
  options: { value: T; label: string; note?: string; short?: string; vibrates?: true }[];
}

type Place =
  // A row of its own on the page, in the order of the file. `advanced` is on the Geavanceerd page, `footer` is text at
  // the bottom of the page.
  | { row: true; advanced?: true; footer?: true }
  // In the sheet of that row (MOVED with a sheet in data/settingsLayout.ts).
  | { in: string }
  // Belongs to that row, without a sheet (MOVED without a sheet).
  | { on: string }
  // A link to another page (LINKS).
  | { link: true };

export interface SettingDef {
  // Also the anchor instelling-<id>; never changes.
  id: string;
  // The group, or 'laat-zien' for a switch of a card, question or proposal (engine/settings/shownSettings.ts).
  page: SettingsPageId;
  place: Place;
  // The title in the index and the search field, or on the page for a row outside the index.
  title: string;
  // Only when the row on the page has another name.
  rowTitle?: string;
  // Only when the list of adjusted settings names it differently.
  adviceTitle?: string;
  // The one sentence and the keywords of the index; not for a row outside the index.
  note?: string;
  // The same sentence for when strength training is off (noteFor in derive.ts).
  noteNoStrength?: string;
  keywords?: string[];
  route?: string;
  // A row outside the index.
  search?: false;
  // The heading of the sheet the row opens.
  sheet?: { eyebrow: string; title: string; line?: string };
  // Has an explanation under this id in help/<group>.ts, or borrows that of another id.
  help?: true | { from: string };
  // A camelCase key of the explanation that code still uses; the key is `helpKey ?? id`.
  helpKey?: string;
  // The row on the group page shows no i, although there is an explanation; that one opens from the sheet.
  rowInfo?: false;
  // `key` is the key in CHOICES.
  choice?: { key: string; def: ChoiceDef<string | number> };
  // The conditions, in this order; the shared ones are B in parts.ts.
  showWhen?: Blocker[];
}
