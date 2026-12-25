import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import { validKindFrom } from '../../engine/week/kindChoice';
import type { AppSettings } from './database';
import { isLeavePeriod, isTrekDetails, isTrekHeight } from '../../engine/week/leave';
import { parseTrekPlace } from '../../engine/goals/trek';
import { parseWeekShape, type WeekShape } from '../../engine/history/sports';
import { parseDirection, parseDirectionStart } from '../../engine/goals/direction';
import { resolveWeekBudget } from '../../engine/week/weekBudget';
import { parseCalmStart } from '../../engine/today/calmStart';
import { parseRaceLeadIn, type RaceLeadIn } from '../../engine/running/raceLeadIn';
import { parseSessionCap, type SessionCap } from '../../engine/planning/sessionCap';
import type { LeavePeriod } from '../../models/leave';
import { isRecord } from '../../utils/guards';
import { isNoGymDetails } from '../../engine/forge/exercises/noGymDetails';

// Reads `settings.leavePeriods`. Backups up to schema 4 do not have the key: that means unknown and never empty, so
// the device keeps its own periods. A record that is incomplete, of an unknown kind or with an end before its start
// is dropped and counted.
export function migrateLeavePeriods(raw: unknown): { periods: LeavePeriod[] | undefined; skipped: number } {
  if (raw === undefined || raw === null) return { periods: undefined, skipped: 0 };
  if (!Array.isArray(raw)) return { periods: undefined, skipped: 1 };
  // A period with damaged details stays a plain period of its kind, because its days are still true. A `no_gym`
  // period without choices reads as the advice.
  const valid = raw.filter((p) => isLeavePeriod(p) || (isRecord(p) && isLeavePeriod({ ...p, trek: undefined, noGym: undefined })));
  // Damaged details are lost, so they are counted: you hear that they are gone.
  let lostDetails = 0;
  const periods = valid.map((p) => {
    const rec = p as LeavePeriod;
    const trek = isTrekDetails(rec.trek) ? rec.trek : undefined;
    if (rec.trek !== undefined && !trek) lostDetails++;
    // A bad highest point is dropped and counted; the trek itself stays.
    const height = trek?.highestM;
    if (height !== undefined && !(isTrekHeight(height) && (trek?.terrain === 'mountain' || trek?.terrain === 'snow'))) lostDetails++;
    // A bad place for the mountain weather is dropped and counted; the trek itself stays.
    const place = parseTrekPlace(trek?.place);
    // Only a period without a gym has these choices.
    const noGym = rec.kind === 'no_gym' && isNoGymDetails(rec.noGym) ? rec.noGym : undefined;
    if (rec.kind === 'no_gym' && rec.noGym !== undefined && !noGym) lostDetails++;
    if (trek?.place !== undefined && !(place && (trek.terrain === 'mountain' || trek.terrain === 'snow'))) lostDetails++;
    return {
      id: rec.id, kind: rec.kind, startDate: rec.startDate, endDate: rec.endDate,
      ...(rec.note ? { note: rec.note } : {}),
      ...(noGym ? { noGym: { amount: noGym.amount, strength: noGym.strength, hills: noGym.hills } } : {}),
      ...(trek ? { trek: { name: trek.name.trim(), terrain: trek.terrain, ...(trek.packKg ? { packKg: trek.packKg } : {}), ...(isTrekHeight(trek.highestM) && (trek.terrain === 'mountain' || trek.terrain === 'snow') ? { highestM: Math.round(trek.highestM) } : {}), ...(place && (trek.terrain === 'mountain' || trek.terrain === 'snow') ? { place } : {}), tent: trek.tent, importance: trek.importance } } : {}),
    };
  });
  return { periods, skipped: raw.length - periods.length + lostDetails };
}

// Only known templates with a weekday of 1 to 7 stay. A damaged value is nothing, and the default pattern then holds.
export function readWeekShape(raw: unknown): WeekShape | undefined {
  return parseWeekShape(raw);
}

// Reads `summarizedAt` and `changeCount` of a proposal that ASCEND summed up. In a wrong form only those fields go. A
// proposal without a list of changes or alternatives gets an empty one, so that every reader can read it.
export function migratePlanChangeProposal(p: PlanChangeProposal): PlanChangeProposal {
  const okStamp = p.summarizedAt === undefined || typeof p.summarizedAt === 'string';
  const okCount = p.changeCount === undefined || (typeof p.changeCount === 'number' && Number.isInteger(p.changeCount) && p.changeCount >= 0);
  const okLists = Array.isArray(p.changes) && Array.isArray(p.alternatives);
  if (okStamp && okCount && okLists) return p;
  const next: PlanChangeProposal = { ...p, changes: Array.isArray(p.changes) ? p.changes : [], alternatives: Array.isArray(p.alternatives) ? p.alternatives : [] };
  if (!okStamp) delete next.summarizedAt;
  if (!okCount) delete next.changeCount;
  return next;
}

// Reads `direction`, `directionStart` and `weekBudget`: only a known value stays, the rest is dropped and counted. A
// direction without a valid start Monday stays without its start, and the wave then begins at the next choice.
export function migrateDirection(raw: { direction?: unknown; directionStart?: unknown; weekBudget?: unknown }): {
  value: { direction?: NonNullable<AppSettings['direction']>; directionStart?: string; weekBudget?: NonNullable<AppSettings['weekBudget']> };
  skipped: number;
} {
  const value: { direction?: NonNullable<AppSettings['direction']>; directionStart?: string; weekBudget?: NonNullable<AppSettings['weekBudget']> } = {};
  let skipped = 0;
  if (raw.direction !== undefined) {
    const direction = parseDirection(raw.direction);
    if (direction) value.direction = direction;
    else skipped++;
  }
  if (raw.directionStart !== undefined) {
    const start = parseDirectionStart(raw.directionStart);
    if (start && value.direction) value.directionStart = start;
    else skipped++;
  }
  if (raw.weekBudget !== undefined) {
    const input = (raw.weekBudget && typeof raw.weekBudget === 'object' && !Array.isArray(raw.weekBudget) ? raw.weekBudget : undefined) as Record<string, unknown> | undefined;
    const clean = resolveWeekBudget(raw.weekBudget);
    const kept: NonNullable<AppSettings['weekBudget']> = {
      ...(clean.minutes !== undefined ? { minutes: clean.minutes } : {}),
      ...(clean.strength !== undefined ? { strength: clean.strength } : {}),
      ...(clean.doubleHard ? {} : { doubleHard: false }),
    };
    // What was there but did not stay counts as dropped.
    if (!input) skipped++;
    else {
      if (input.minutes !== undefined && clean.minutes === undefined) skipped++;
      if (input.strength !== undefined && clean.strength === undefined) skipped++;
      if (input.doubleHard !== undefined && typeof input.doubleHard !== 'boolean') skipped++;
    }
    if (Object.keys(kept).length > 0) value.weekBudget = kept;
  }
  return { value, skipped };
}

// Reads `startChoices`, the answers from the first questions: only known keys with a known value stay. Without the
// field an answer from the start counts as changed by you.
export function migrateStartChoices(raw: unknown): { value?: { beginnerStart?: 'ja' | 'nee' }; skipped: number } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { skipped: 1 };
  const r = raw as Record<string, unknown>;
  let skipped = 0;
  const value: { beginnerStart?: 'ja' | 'nee' } = {};
  for (const [key, v] of Object.entries(r)) {
    if (key === 'beginnerStart' && (v === 'ja' || v === 'nee')) value.beginnerStart = v;
    else skipped++;
  }
  return { value, skipped };
}

// Reads `calmStart`, the calm start with a goal: only a real Monday stays. Without it there is no calm start.
export function migrateCalmStart(raw: unknown): { value?: string; skipped: number } {
  const value = parseCalmStart(raw);
  return value ? { value, skipped: 0 } : { skipped: 1 };
}

// Reads `raceLeadIn`, the run-up to the race block: only a whole record stays, otherwise there is no run-up. A record
// for a goal that is gone is ignored by its readers and stays in the storage.
export function migrateRaceLeadIn(raw: unknown): { value?: RaceLeadIn; skipped: number } {
  const value = parseRaceLeadIn(raw);
  return value ? { value, skipped: 0 } : { skipped: 1 };
}

// Without the field the advice holds, which is `wait`.
export function migrateGoalWithoutDate(raw: unknown): { value?: 'wait' | 'steer'; skipped: number } {
  if (raw === undefined) return { skipped: 0 };
  return raw === 'wait' || raw === 'steer' ? { value: raw, skipped: 0 } : { skipped: 1 };
}

export function migrateSessionCap(raw: unknown): { value?: SessionCap; skipped: number } {
  const value = parseSessionCap(raw);
  return value ? { value, skipped: 0 } : { skipped: 1 };
}

// Reads the choices for waves without a goal: only known values stay, and what is missing is the advice.
interface WaveSettingsValue { beginnerStart?: 'auto' | 'ja' | 'nee'; beginnerBuild?: 'licht' | 'gewoon'; beginnerLadder?: 'agreed'; waves?: { length?: 3 | 6; lightWeek?: false; review?: false; weeksForStep?: number }; waveReviewDone?: string; noGoalWaves?: 'agreed' }
export function migrateWaveSettings(raw: { beginnerStart?: unknown; beginnerBuild?: unknown; beginnerLadder?: unknown; waves?: unknown; waveReviewDone?: unknown; noGoalWaves?: unknown }): { value: WaveSettingsValue; skipped: number } {
  const value: WaveSettingsValue = {};
  let skipped = 0;
  if (raw.beginnerStart !== undefined) {
    const known = (['auto', 'ja', 'nee'] as const).find((c) => c === raw.beginnerStart);
    if (known) value.beginnerStart = known;
    else skipped++;
  }
  // Without the field `gewoon` holds until your "Akkoord".
  if (raw.beginnerBuild !== undefined) {
    const known = (['licht', 'gewoon'] as const).find((c) => c === raw.beginnerBuild);
    if (known) value.beginnerBuild = known;
    else skipped++;
  }
  // Only `agreed` stays. Without the field a start that is under way stays as it was until your "Akkoord".
  if (raw.beginnerLadder !== undefined) {
    if (raw.beginnerLadder === 'agreed') value.beginnerLadder = 'agreed';
    else skipped++;
  }
  if (raw.waves !== undefined) {
    const w = raw.waves && typeof raw.waves === 'object' && !Array.isArray(raw.waves) ? (raw.waves as Record<string, unknown>) : undefined;
    if (!w) skipped++;
    else {
      const length = ([3, 6] as const).find((n) => n === w.length);
      if (w.length !== undefined && w.length !== 4 && !length) skipped++;
      if (w.lightWeek !== undefined && w.lightWeek !== false && w.lightWeek !== true) skipped++;
      if (w.review !== undefined && w.review !== false && w.review !== true) skipped++;
      const step = typeof w.weeksForStep === 'number' && Number.isInteger(w.weeksForStep) && w.weeksForStep >= 1 && w.weeksForStep <= 6 ? w.weeksForStep : undefined;
      if (w.weeksForStep !== undefined && step === undefined) skipped++;
      const kept = {
        ...(length ? { length } : {}), ...(w.lightWeek === false ? { lightWeek: false as const } : {}),
        ...(w.review === false ? { review: false as const } : {}), ...(step !== undefined && step !== 3 ? { weeksForStep: step } : {}),
      };
      if (Object.keys(kept).length > 0) value.waves = kept;
    }
  }
  if (raw.waveReviewDone !== undefined) {
    const monday = typeof raw.waveReviewDone === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.waveReviewDone) ? raw.waveReviewDone : undefined;
    if (monday) value.waveReviewDone = monday;
    else skipped++;
  }
  // Only `agreed` stays. Without the field the plan stays as it is until your "Akkoord".
  if (raw.noGoalWaves !== undefined) {
    if (raw.noGoalWaves === 'agreed') value.noGoalWaves = 'agreed';
    else skipped++;
  }
  return { value, skipped };
}

// Reads `kindFrom`, what a row had before you changed its kind. A damaged value is dropped and the row keeps the kind
// you chose; only the way back to the plan is then gone.
export function migratePlannedKindFrom(s: PlannedSession): PlannedSession {
  if (!('kindFrom' in s)) return s;
  if (validKindFrom((s as { kindFrom?: unknown }).kindFrom)) return s;
  const { kindFrom: _wrong, ...rest } = s as PlannedSession & { kindFrom?: unknown };
  void _wrong;
  return rest as PlannedSession;
}
