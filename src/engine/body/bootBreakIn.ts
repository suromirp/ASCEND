// Everything is derived from the logs and the recorded date; nothing is stored as completed.

import type { SessionLog, SessionTemplate } from '../../models/training';
import { daysBetween } from '../../utils/dates';
import { isIndoorLog, isWalkOrTripLog, templateSport } from '../history/sports';

export interface BootsState {
  // The first day the new mountain boots are worn (ISO date).
  since: string;
  // Without a name they are called "Bergschoenen".
  name?: string;
}

export const DEFAULT_BREAKIN_KM = 100;
export const DEFAULT_BOOTS_NAME = 'Bergschoenen';
// The boots must be in use at least this many weeks before departure.
export const MIN_BREAKIN_WEEKS = 6;
export const BREAKIN_KM_OPTIONS = [50, 75, 100, 150] as const;

export interface BreakInTotals {
  km: number;
  gainM: number;
  count: number;
}

// Outdoor walks and treks only: a treadmill gives no real kilometres on the boot.
function isWalkOrTrip(log: SessionLog): boolean {
  if (log.type === 'strength' || log.type === 'recovery') return false;
  if (isIndoorLog(log)) return false;
  return isWalkOrTripLog(log);
}

function logsFrom(logs: SessionLog[], since: string): SessionLog[] {
  return logs.filter((l) => l.completedDate >= since && isWalkOrTrip(l)).sort((a, b) => a.completedDate.localeCompare(b.completedDate) || a.completedAt.localeCompare(b.completedAt));
}

const kmOf = (l: SessionLog) => l.outdoorData?.distanceKm ?? l.cardioData?.distanceKm ?? 0;
const gainOf = (l: SessionLog) => l.outdoorData?.elevationGainM ?? l.cardioData?.elevationGainM ?? 0;

export function breakInTotals(logs: SessionLog[], since: string): BreakInTotals {
  let km = 0;
  let gainM = 0;
  let count = 0;
  for (const l of logsFrom(logs, since)) {
    const k = kmOf(l);
    if (k <= 0) continue;
    km += k;
    gainM += gainOf(l);
    count++;
  }
  return { km, gainM, count };
}

type BootBreakInKind = 'none' | 'busy' | 'done' | 'late';

export interface BootBreakInStatus {
  kind: BootBreakInKind;
  km: number;
  gainM: number;
  goalKm: number;
  name: string;
  // Weeks between the date of the boots and departure.
  weeksBeforeDeparture?: number;
  // The day the goal was reached.
  reachedOn?: string;
  line: string;
  detail?: string;
}

const nl = (n: number) => String(Math.round(n));
const weeksWord = (w: number) => (w === 1 ? '1 week' : `${w} weken`);
const LATE = `Te laat voor ${MIN_BREAKIN_WEEKS} weken: loop ze zo veel mogelijk in`;

export function bootBreakInStatus(input: {
  boots: BootsState | undefined;
  logs: SessionLog[];
  goalKm: number;
  today: string;
  departure: string | undefined;
}): BootBreakInStatus {
  const { boots, logs, today, departure } = input;
  const goalKm = input.goalKm > 0 ? input.goalKm : DEFAULT_BREAKIN_KM;
  const name = boots?.name?.trim() || DEFAULT_BOOTS_NAME;

  if (!boots) {
    const left = departure ? Math.floor(daysBetween(today, departure) / 7) : undefined;
    const late = left !== undefined && left < MIN_BREAKIN_WEEKS;
    return {
      kind: 'none', km: 0, gainM: 0, goalKm, name,
      line: late ? LATE : 'Leg de datum vast waarop je je nieuwe bergschoenen voor het eerst draagt, dan tellen de kilometers mee.',
    };
  }

  const { km, gainM } = breakInTotals(logs, boots.since);
  const weeks = departure ? Math.floor(daysBetween(boots.since, departure) / 7) : undefined;
  const enoughTime = weeks === undefined || weeks >= MIN_BREAKIN_WEEKS;
  const reached = km >= goalKm;

  let reachedOn: string | undefined;
  if (reached) {
    let sum = 0;
    for (const l of logsFrom(logs, boots.since)) {
      sum += kmOf(l);
      if (sum >= goalKm) { reachedOn = l.completedDate; break; }
    }
  }

  const progress = `${nl(km)} van ${nl(goalKm)} km`;
  const before = weeks !== undefined ? `, ${weeksWord(Math.max(0, weeks))} voor vertrek` : '';
  const base = { km, gainM, goalKm, name, weeksBeforeDeparture: weeks, reachedOn };
  if (!enoughTime) return { ...base, kind: 'late', line: LATE, detail: `${progress} ingelopen${before}` };
  if (reached) return { ...base, kind: 'done', line: `Ingelopen: ${progress}`, detail: `${progress}${before}` };
  return { ...base, kind: 'busy', line: `${progress} ingelopen`, detail: weeks !== undefined ? `Je draagt ze ${weeksWord(Math.max(0, weeks))} voor vertrek` : undefined };
}

// A trek, or a walk with a backpack target.
function isLongHikeTemplate(t: Pick<SessionTemplate, 'type' | 'sport' | 'outdoorTarget'>): boolean {
  if (t.type === 'strength' || t.type === 'recovery') return false;
  if (t.type === 'adventure') return true;
  return templateSport(t as SessionTemplate) === 'hiking' && (t.outdoorTarget?.backpackWeightKg ?? 0) > 0;
}

/** Only a line: the planning does not change. */
export function bootReminderLine(
  template: Pick<SessionTemplate, 'type' | 'sport' | 'outdoorTarget'>,
  status: BootBreakInStatus | undefined,
  enabled: boolean,
): string | undefined {
  if (!enabled || !status || status.kind === 'none' || status.kind === 'done') return undefined;
  if (status.km >= status.goalKm) return undefined;
  if (!isLongHikeTemplate(template)) return undefined;
  return `Loop je nieuwe bergschoenen in: ${nl(status.km)} van ${nl(status.goalKm)} km.`;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A backup can be old or edited by hand: only a real date counts. */
export function normalizeBoots(raw: unknown): BootsState | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.since !== 'string' || !ISO_DATE.test(r.since)) return undefined;
  const name = typeof r.name === 'string' ? r.name.trim().slice(0, 40) : '';
  return { since: r.since, ...(name ? { name } : {}) };
}

export function bootGoalKm(setting: number | undefined): number {
  return typeof setting === 'number' && Number.isFinite(setting) && setting > 0 ? setting : DEFAULT_BREAKIN_KM;
}
