// The part of cleanSettings that checks the settings with a simple shape: a fixed choice, a switch, a number, a date
// or a small record. A setting that needs more than its shape has its own step in the file of its topic.

import { SKY_SETTINGS, cleanSkyNightFrom } from '../../../engine/settings/skySettings';
import type { AppSettings } from '../../core/database';
import { isStageRouteAnswer } from '../../../engine/route/trekStages';
import { isRecord } from '../../../utils/guards';
import { isDate } from './cleanRecords';
import type { Counter } from './cleanRecords';

/** Gives what may stay, or undefined when nothing may; counts every part that goes. */
type Check = (v: unknown, skipped: Counter) => unknown;

const whole = (valid: (v: unknown) => boolean): Check => (v, skipped) => {
  if (valid(v)) return v;
  skipped.n++;
  return undefined;
};
const oneOf = (...options: readonly unknown[]): Check => whole((v) => options.includes(v));
const isAmount = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const flag = whole((v) => typeof v === 'boolean');
const amount = whole(isAmount);
const day = whole(isDate);

// One wrong entry never takes the others with it. The keys are not checked: an id this version does not know is never
// looked up.
const recordOf = (valid: (v: unknown) => boolean): Check => (v, skipped) => {
  if (!isRecord(v)) return whole(() => false)(v, skipped);
  const good = Object.entries(v).filter(([, entry]) => valid(entry));
  const dropped = Object.keys(v).length - good.length;
  if (dropped === 0) return v;
  skipped.n += dropped;
  return good.length > 0 ? Object.fromEntries(good) : undefined;
};

const textList: Check = (v, skipped) => {
  if (!Array.isArray(v)) return whole(() => false)(v, skipped);
  const good = v.filter((x) => typeof x === 'string');
  if (good.length === v.length) return v;
  skipped.n += v.length - good.length;
  return good.length > 0 ? good : undefined;
};

const inRange = (v: unknown, max: number): boolean => typeof v === 'number' && Math.abs(v) <= max;
const place = whole((v) => isRecord(v) && typeof v.name === 'string' && inRange(v.lat, 90) && inRange(v.lon, 180));

const knowledge: Check = (v, skipped) => {
  if (!isRecord(v)) return whole(() => false)(v, skipped);
  const read = 'read' in v ? textList(v.read, skipped) : undefined;
  const week = 'week' in v ? whole((w) => isRecord(w) && isDate(w.weekStart) && typeof w.topicId === 'string')(v.week, skipped) : undefined;
  return read || week ? { ...(read ? { read } : {}), ...(week ? { week } : {}) } : undefined;
};

const PLAIN_SETTINGS: Partial<Record<keyof AppSettings, Check>> = {
  strengthTrackedExternally: flag,
  introSoundEnabled: flag,
  hardSameDay: flag,
  weekendBlock: flag,
  terrainKeepLong: flag,
  terrainPrefetch: flag,
  reentry: oneOf('three_quarters', 'half', 'off'),
  bodyCheck: oneOf('reden', 'elke-week', 'uit'),
  legEase: oneOf('voorstel', 'regel', 'uit'),
  legEaseHow: oneOf('standaard', 'alleen-gewicht', 'extra'),
  figure: oneOf('auto', 'man', 'vrouw'),
  ambition: oneOf('rustig', 'standaard', 'stevig'),
  restDayMode: oneOf('rest', 'active'),
  // The app offers Monday to Friday, but a weekend day is a real day and no damage.
  restDay: oneOf(1, 2, 3, 4, 5, 6, 7),
  marathonRaceType: oneOf('half', 'full'),
  changeApplyMode: oneOf('always_ask', 'auto_small', 'auto_all'),
  longSundaySession: oneOf('hike', 'run'),
  afterMainGoal: oneOf('stop', 'maintain'),
  motion: oneOf('full', 'calm', 'off'),
  quoteLanguage: oneOf('en', 'nl', 'off'),
  sky: oneOf(...SKY_SETTINGS),
  skyNightFrom: whole((v) => cleanSkyNightFrom(v) !== undefined),
  weightReminderDays: amount,
  marathonTargetTimeMinutes: amount,
  weightReminderSnoozedAt: day,
  freshStartDismissedAt: day,
  marathonTargetDate: day,
  lastExportedAt: day,
  lastExportReminderDismissedAt: day,
  enabledSports: recordOf((v) => typeof v === 'boolean'),
  sportFrequency: recordOf(isAmount),
  sessionDurationEstimates: recordOf(isAmount),
  programPhaseOverrides: recordOf(isAmount),
  shelterAsked: textList,
  stageRoutes: recordOf(isStageRouteAnswer),
  homeLocation: place,
  lastBackupLogs: whole((v) => isRecord(v) && isDate(v.at) && Array.isArray(v.ids) && v.ids.every((id) => typeof id === 'string')),
  knowledge,
};

export function cleanPlainSettings(s: Record<string, unknown>, skipped: Counter): void {
  for (const [key, check] of Object.entries(PLAIN_SETTINGS)) {
    if (!(key in s)) continue;
    const kept = check(s[key], skipped);
    if (kept === undefined) delete s[key];
    else s[key] = kept;
  }
}
