import { stableJson } from '../../engine/planning/weeklyPrescriptionDiff';
import { ABOVE_MISSION_CHOICES, type AboveMission } from '../../engine/today/todayCards';
import { isStreamsBackup, type StreamsBackup } from '../../engine/integrations/streamsBackup';
import { PROPOSAL_TIDY_OPTIONS, type ProposalTidyMonths } from '../../engine/planning/proposalTidy';
import { OLD_RUNS_MONTHS_OPTIONS, type OldRunsMonths } from '../../engine/integrations/oldRunsImport';
import { AUTO_BACKUP_CHOICES, AUTO_BACKUP_KEEP_CHOICES, type AutoBackupFrequency, type AutoBackupKeep } from '../../engine/integrations/autoBackup';
import { RESUME_MINUTE_CHOICES, TAB_BACK_MODES, type TabBackMode } from '../../engine/settings/navigationSettings';
import { isRecord } from '../../utils/guards';
import { addDays, todayISO } from '../../utils/dates';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import type { HealthConnectErrorKind, HealthKind, HealthRoundFound } from '../../models/healthConnect';
import type { HealthConnectState } from '../integrations/healthConnect';
import type { ShortTestSeries } from '../../models/shortTest';
import { readFirstSheet, type FirstSheetMap } from '../../engine/today/adviceFirst';
import { HOLIDAY_COUNTRIES, type HolidayCountry } from '../../engine/week/publicHolidays';
import { parseLongerDeclines } from '../../engine/route/longerForDrive';
import { parseWithoutRoute } from '../../engine/route/withoutRoute';
import { brokenLightWeeks, cleanForgePlan, type ForgePlanEntry } from '../../engine/forge/program/strengthSettings/forgePlan';
import { cleanBudgetChanges, type BudgetChange } from '../../engine/forge/program/strengthSettings/budgetChange';
import { cleanLevelAsked, cleanLevelHistory, LEVEL_MODES, type LevelEntry, type LevelMode } from '../../engine/forge/program/strengthSettings/levelHistory';
import { normalizeStrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';

// Reads `tabBack` and `resumeMinutes`: only a known value stays, the rest is dropped and counted, and the advice then
// holds.
export function cleanNavigationSettings(raw: { tabBack?: unknown; resumeMinutes?: unknown }): {
  value: { tabBack?: TabBackMode; resumeMinutes?: number };
  skipped: number;
} {
  const value: { tabBack?: TabBackMode; resumeMinutes?: number } = {};
  let skipped = 0;
  if (raw.tabBack !== undefined) {
    const mode = TAB_BACK_MODES.find((m) => m === raw.tabBack);
    if (mode) value.tabBack = mode;
    else skipped++;
  }
  if (raw.resumeMinutes !== undefined) {
    const minutes = RESUME_MINUTE_CHOICES.find((m) => m === raw.resumeMinutes);
    if (minutes !== undefined) value.resumeMinutes = minutes;
    else skipped++;
  }
  return { value, skipped };
}

// Reads `cardsAboveMission`: only 1, 2 or `all` stays. Without it the advice holds, which is one card.
export function migrateCardsAboveMission(raw: unknown): AboveMission | undefined {
  return ABOVE_MISSION_CHOICES.find((c) => c === raw);
}

// Reads `streamsBackup`, and the older switch `streamsInBackup` it replaced: off becomes no series, on or absent is
// the advice. The switch itself stays in the file, so that an older version of the app still reads it. Of
// `proposalTidyMonths` only a known value stays.
export function migrateDataSettings(raw: { streamsBackup?: unknown; streamsInBackup?: unknown; proposalTidyMonths?: unknown }): {
  value: { streamsBackup?: StreamsBackup; proposalTidyMonths?: ProposalTidyMonths };
  skipped: number;
} {
  const value: { streamsBackup?: StreamsBackup; proposalTidyMonths?: ProposalTidyMonths } = {};
  let skipped = 0;
  if (raw.streamsBackup !== undefined) {
    if (isStreamsBackup(raw.streamsBackup)) value.streamsBackup = raw.streamsBackup;
    else skipped++;
  }
  if (value.streamsBackup === undefined && raw.streamsInBackup === false) value.streamsBackup = 'none';
  if (raw.proposalTidyMonths !== undefined) {
    if ((PROPOSAL_TIDY_OPTIONS as readonly unknown[]).includes(raw.proposalTidyMonths)) value.proposalTidyMonths = raw.proposalTidyMonths as ProposalTidyMonths;
    else skipped++;
  }
  return { value, skipped };
}

// Reads `oldRunsMonths`: only 3, 6, 12 or 24 months stay. Without it the advice holds, which is a year.
export function migrateOldRunsMonths(raw: unknown): { value?: OldRunsMonths; skipped: number } {
  if (raw === undefined) return { skipped: 0 };
  return (OLD_RUNS_MONTHS_OPTIONS as readonly unknown[]).includes(raw) ? { value: raw as OldRunsMonths, skipped: 0 } : { skipped: 1 };
}

// Reads `autoBackup` and `autoBackupKeep`: only a known value stays. Where the files are and which ASCEND wrote them
// belongs to the device and is never in a backup.
export function migrateAutoBackupSettings(raw: { autoBackup?: unknown; autoBackupKeep?: unknown }): {
  value: { autoBackup?: AutoBackupFrequency; autoBackupKeep?: AutoBackupKeep };
  skipped: number;
} {
  const value: { autoBackup?: AutoBackupFrequency; autoBackupKeep?: AutoBackupKeep } = {};
  let skipped = 0;
  if (raw.autoBackup !== undefined) {
    const f = AUTO_BACKUP_CHOICES.find((c) => c === raw.autoBackup);
    if (f) value.autoBackup = f;
    else skipped++;
  }
  if (raw.autoBackupKeep !== undefined) {
    const k = AUTO_BACKUP_KEEP_CHOICES.find((c) => c === raw.autoBackupKeep);
    if (k !== undefined) value.autoBackupKeep = k;
    else skipped++;
  }
  return { value, skipped };
}

// Reads the state of Health Connect, which is in `meta` on this device only and never goes into a backup: a
// preference of the device and a cache of what Health Connect gave. Whatever is there, nothing, an older form or a
// damaged one, it becomes the form of now. What is missing is off, and an activity that is not from Health Connect or
// has no valid form is dropped.
const HC_KINDS: readonly HealthKind[] = ['workouts', 'distance', 'sleep', 'restingHeartRate', 'heartRateVariability', 'weight', 'bodyFat'];
const HC_ERROR_KINDS: readonly HealthConnectErrorKind[] = ['web', 'not-installed', 'needs-update', 'denied', 'timeout', 'failed'];
const HC_ACTIVITY_KINDS: readonly string[] = ['run', 'hike', 'ride', 'strength', 'other'];
const isMoment = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));

function migrateHealthActivity(raw: unknown): ExternalActivity | undefined {
  if (!isRecord(raw)) return undefined;
  const a = raw as Partial<ExternalActivity>;
  if (typeof a.externalId !== 'string' || !a.externalId.startsWith('health-connect:')) return undefined;
  if (typeof a.start !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(a.start)) return undefined;
  if (typeof a.durationSec !== 'number' || !(a.durationSec > 0) || !HC_ACTIVITY_KINDS.includes(a.kind as string)) return undefined;
  return { ...(a as ExternalActivity), source: 'health-connect', treadmill: a.treadmill === true };
}

export function migrateHealthConnectState(raw: unknown): HealthConnectState {
  const r = isRecord(raw) ? raw : {};
  const granted = Array.isArray(r.granted) ? HC_KINDS.filter((k) => (r.granted as unknown[]).includes(k)) : [];
  const err = isRecord(r.lastError) ? r.lastError : undefined;
  const lastError = err && HC_ERROR_KINDS.includes(err.kind as HealthConnectErrorKind) && typeof err.message === 'string' ? { kind: err.kind as HealthConnectErrorKind, message: err.message } : undefined;
  // An older state does not have this and then it stays away.
  const lr = isRecord(r.lastRound) ? r.lastRound : undefined;
  const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined);
  const weightFound: HealthRoundFound['weight'] | undefined = lr ? (lr.weight === 'off' || lr.weight === 'denied' ? lr.weight : count(lr.weight)) : undefined;
  const lastRound = lr && count(lr.activities) !== undefined && count(lr.mornings) !== undefined && weightFound !== undefined
    ? { activities: count(lr.activities)!, mornings: count(lr.mornings)!, weight: weightFound }
    : undefined;
  const seen = new Set<string>();
  const activities: ExternalActivity[] = [];
  for (const item of Array.isArray(r.activities) ? r.activities : []) {
    const a = migrateHealthActivity(item);
    if (!a || seen.has(a.externalId)) continue;
    seen.add(a.externalId);
    activities.push(a);
  }
  return {
    enabled: r.enabled === true,
    granted,
    ...(isMoment(r.fetchedAt) ? { fetchedAt: r.fetchedAt } : {}),
    ...(isMoment(r.attemptAt) ? { attemptAt: r.attemptAt } : {}),
    ...(lastError ? { lastError } : {}),
    ...(lastRound ? { lastRound } : {}),
    activities,
  };
}

// A real day of the calendar, so not one like 31-02.
function realDay(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const day = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  const at = new Date(`${day}T12:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === day ? day : undefined;
}

// Reads per advice the day it was shown and how often you chose "Niet nu". An older backup does not have it and
// leaves the state on the device.
export function migrateFirstSheet(raw: unknown): { value: FirstSheetMap | undefined; skipped: number } {
  return readFirstSheet(raw);
}

// The day may be tomorrow at most: a backup can come from another time zone, but a series that starts far in the future
// would silently never give a test.
export function migrateShortTestSeries(raw: unknown, today: string = todayISO()): { value: ShortTestSeries | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { value: undefined, skipped: 0 };
  if (!isRecord(raw)) return { value: undefined, skipped: 1 };
  const day = realDay(raw.date);
  const date = day && day <= addDays(today, 1) ? day : undefined;
  if (!date || (raw.answer !== 'accepted' && raw.answer !== 'declined')) return { value: undefined, skipped: 1 };
  if (raw.answer === 'declined') return { value: { answer: 'declined', date }, skipped: 0 };
  const pace = raw.paceSecKm;
  if (typeof pace !== 'number' || !Number.isFinite(pace) || pace < 150 || pace > 900) return { value: undefined, skipped: 1 };
  return { value: { answer: 'accepted', date, paceSecKm: Math.round(pace) }, skipped: 0 };
}

// Reads `publicHolidayOffers` and `publicHolidayCountry`: only a switch and a known country stay. The fetched
// holidays themselves are never in a backup, and neither is a "Liever niet" for a holiday.
export function migrateHolidaySettings(raw: { publicHolidayOffers?: unknown; publicHolidayCountry?: unknown }): {
  value: { publicHolidayOffers?: boolean; publicHolidayCountry?: HolidayCountry };
  skipped: number;
} {
  const value: { publicHolidayOffers?: boolean; publicHolidayCountry?: HolidayCountry } = {};
  let skipped = 0;
  if (raw.publicHolidayOffers !== undefined) {
    if (typeof raw.publicHolidayOffers === 'boolean') value.publicHolidayOffers = raw.publicHolidayOffers;
    else skipped++;
  }
  if (raw.publicHolidayCountry !== undefined) {
    const c = HOLIDAY_COUNTRIES.find((x) => x.value === raw.publicHolidayCountry);
    if (c) value.publicHolidayCountry = c.value;
    else skipped++;
  }
  return { value, skipped };
}

// Reads `withoutRoute`, the kinds of training you do without a route. A backup from before it has none, so the Briefing
// searches as it did; what is no id is dropped and counted.
export function migrateWithoutRoute(raw: unknown): { value: string[] | undefined; skipped: number } {
  const { list, skipped } = parseWithoutRoute(raw);
  return { value: list, skipped };
}

// Reads `routeLongerForDrive` and `routeLongerDeclined`: an unknown value is dropped and the advice then holds; a
// damaged id leaves the list. Both are counted.
export function migrateLongerForDrive(raw: { routeLongerForDrive?: unknown; routeLongerDeclined?: unknown }): {
  value: { routeLongerForDrive?: 'on' | 'off'; routeLongerDeclined?: string[] };
  skipped: number;
} {
  const value: { routeLongerForDrive?: 'on' | 'off'; routeLongerDeclined?: string[] } = {};
  let skipped = 0;
  if (raw.routeLongerForDrive !== undefined) {
    if (raw.routeLongerForDrive === 'on' || raw.routeLongerForDrive === 'off') value.routeLongerForDrive = raw.routeLongerForDrive;
    else skipped++;
  }
  const declines = parseLongerDeclines(raw.routeLongerDeclined);
  if (declines.list) value.routeLongerDeclined = declines.list;
  return { value, skipped: skipped + declines.skipped };
}

// Reads the Forge fields of `strengthModel`, field by field and before `normalizeStrengthSettings`, so that every
// damaged value is counted. A backup without them stays as it is. The strength aim `uiterlijk` of an older file is
// read and written as `hypertrofie`. `budgetChanges` and `levelHistory` are append-only: good rows keep their order
// and only a damaged row is dropped.
type ForgeSlimFields = Pick<StrengthSettings, (typeof FORGE_SLIM_KEYS)[number]> & { forgePlan?: Record<string, ForgePlanEntry>; budgetChanges?: BudgetChange[]; levelHistory?: LevelEntry[]; levelAsked?: Record<string, string>; levelMode?: LevelMode };
// A full restore of a file without `strengthModel` puts these keys back to the advice. The histories and the levels
// are not in this list on purpose, because history never goes back.
export const FORGE_SLIM_KEYS = ['forgeMode', 'strengthAim', 'forgeWhenStuck', 'forgeTrimOrder', 'focusPlaces', 'setsPerSession', 'spareLegs', 'fewerPlacesWhenRunning', 'repsFollowAim', 'lightWeek', 'lightWeekMax', 'lightWeekSets', 'lightWithPlan', 'restartAfterBreak', 'restartDays', 'blockVariety'] as const;
// Every field that migrateForgeSlim cleans.
export const FORGE_SLIM_FIELDS = [...FORGE_SLIM_KEYS, 'forgePlan', 'budgetChanges', 'levelHistory', 'levelAsked', 'levelMode'] as const;
export function migrateForgeSlim(raw: unknown): { value: ForgeSlimFields; skipped: number } {
  const value: ForgeSlimFields = {};
  let skipped = 0;
  if (!isRecord(raw)) return { value, skipped };
  const clean = normalizeStrengthSettings(Object.fromEntries(FORGE_SLIM_KEYS.map((k) => [k, raw[k]]))) ?? {};
  for (const key of FORGE_SLIM_KEYS) {
    if (raw[key] === undefined) continue;
    if (clean[key] !== undefined) (value as Record<string, unknown>)[key] = clean[key];
    else skipped++;
  }
  if (raw.forgePlan !== undefined) {
    const plan = cleanForgePlan(raw.forgePlan);
    if (!plan) skipped++;
    else {
      value.forgePlan = plan;
      if (stableJson(plan) !== stableJson(raw.forgePlan)) skipped += Math.max(1, brokenLightWeeks(raw.forgePlan));
    }
  }
  if (raw.budgetChanges !== undefined) {
    const rows = cleanBudgetChanges(raw.budgetChanges);
    if (!rows) skipped++;
    else {
      value.budgetChanges = rows;
      skipped += (raw.budgetChanges as unknown[]).length - rows.length;
    }
  }
  if (raw.levelHistory !== undefined) {
    const rows = cleanLevelHistory(raw.levelHistory);
    if (!rows) skipped++;
    else {
      value.levelHistory = rows;
      skipped += (raw.levelHistory as unknown[]).length - rows.length;
    }
  }
  if (raw.levelAsked !== undefined) {
    const asked = cleanLevelAsked(raw.levelAsked);
    if (!asked) skipped++;
    else {
      value.levelAsked = asked;
      skipped += Object.keys(raw.levelAsked as object).length - Object.keys(asked).length;
    }
  }
  if (raw.levelMode !== undefined) {
    const mode = LEVEL_MODES.find((v) => v === raw.levelMode);
    if (mode) value.levelMode = mode;
    else skipped++;
  }
  return { value, skipped };
}

/** "Je horloge is leidend" was stored as `garminLeads` until the switch was named after every watch. The new name wins;
 * absent means on. The state of the watch is in no backup, so only the phone itself holds the old name. */
export function migrateWatchLeads(raw: unknown): boolean {
  if (typeof raw !== 'object' || raw === null) return true;
  const state = raw as { watchLeads?: unknown; garminLeads?: unknown };
  return (state.watchLeads ?? state.garminLeads) !== false;
}
