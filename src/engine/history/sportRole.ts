// How ASCEND treats a sport, from `AppSettings.sportHandling`: a role per sport, and the slots of a fixed day. Without
// a choice it falls back on `enabledSports`; a sport ASCEND cannot plan then has no role yet.

import { ALL_SPORT_IDS, SPORT_IDS, anySportDefinition, type AnySportId, type SportId, type SportRole } from '../../data/sports';
import { DEFAULT_ENABLED_SPORTS } from './sports';

export interface FixedSlot {
  // 1 is Monday, 7 is Sunday.
  day: number;
  minutes: number;
  intensity: 'low' | 'moderate' | 'high';
}

interface SportHandling {
  role: SportRole;
  fixed?: FixedSlot[];
}

export type SportHandlingMap = Partial<Record<AnySportId, SportHandling>>;

const ROLES: SportRole[] = ['plan', 'fixed', 'count', 'off'];
const INTENSITIES: FixedSlot['intensity'][] = ['low', 'moderate', 'high'];

function parseSlot(raw: unknown): FixedSlot | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const day = typeof r.day === 'number' && Number.isInteger(r.day) && r.day >= 1 && r.day <= 7 ? r.day : undefined;
  const minutes = typeof r.minutes === 'number' && Number.isFinite(r.minutes) && r.minutes >= 10 && r.minutes <= 300 ? Math.round(r.minutes) : undefined;
  const intensity = INTENSITIES.find((i) => i === r.intensity);
  return day && minutes && intensity ? { day, minutes, intensity } : undefined;
}

// An old or damaged backup may hold anything: only known sports, a role that sport has, and slots with a real day,
// duration and intensity get through, at most one per day. `skipped` counts the rest.
export function parseSportHandling(raw: unknown): { value: SportHandlingMap | undefined; skipped: number } {
  if (raw === undefined) return { value: undefined, skipped: 0 };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { value: undefined, skipped: 1 };
  const out: SportHandlingMap = {};
  let skipped = 0;
  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    const id = ALL_SPORT_IDS.find((s) => s === key);
    const e = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : undefined;
    const role = ROLES.find((r) => r === e?.role);
    if (!id || !role || !(anySportDefinition(id).roles as readonly SportRole[]).includes(role)) { skipped++; continue; }
    const slots = Array.isArray(e?.fixed) ? (e!.fixed as unknown[]) : [];
    const fixed: FixedSlot[] = [];
    for (const s of slots) {
      const slot = parseSlot(s);
      if (slot && !fixed.some((f) => f.day === slot.day)) fixed.push(slot);
      else skipped++;
    }
    out[id] = { role, ...(role === 'fixed' && fixed.length > 0 ? { fixed: fixed.sort((a, b) => a.day - b.day) } : {}) };
  }
  return { value: Object.keys(out).length > 0 ? out : undefined, skipped };
}

// The questions about a new sport and how heavy it was, and how long your legs rest after a heavy sport.
export interface SportCounting {
  askNew: boolean;
  askFelt: boolean;
  rest: 'ruim' | 'korter';
}

export function resolveSportCounting(raw: unknown): SportCounting {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    askNew: r.askNew !== false,
    askFelt: r.askFelt !== false,
    rest: r.rest === 'korter' ? 'korter' : 'ruim',
  };
}

// For an import: only known fields with a known value that differs from the advice. Undefined when nothing is left.
export function cleanSportCounting(raw: unknown): { value: Partial<SportCounting> | undefined; skipped: number } {
  if (raw === undefined) return { value: undefined, skipped: 0 };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { value: undefined, skipped: 1 };
  const r = raw as Record<string, unknown>;
  const out: Partial<SportCounting> = {};
  let skipped = 0;
  for (const key of ['askNew', 'askFelt'] as const) {
    if (!(key in r)) continue;
    if (typeof r[key] === 'boolean') out[key] = r[key] as boolean;
    else skipped++;
  }
  if ('rest' in r) {
    if (r.rest === 'ruim' || r.rest === 'korter') out.rest = r.rest;
    else skipped++;
  }
  for (const key of Object.keys(r)) if (!['askNew', 'askFelt', 'rest'].includes(key)) skipped++;
  return { value: Object.keys(out).length > 0 ? out : undefined, skipped };
}

export interface RoleSettings {
  sportHandling?: unknown;
  enabledSports?: Partial<Record<SportId, boolean>>;
  sportCounting?: unknown;
}

// Undefined when nothing is chosen yet for a sport ASCEND cannot plan. With "Vragen bij een nieuwe sport" off such a
// sport starts as counting.
export function sportRole(settings: RoleSettings, sport: AnySportId): SportRole | undefined {
  const chosen = parseSportHandling(settings.sportHandling).value?.[sport]?.role;
  if (chosen) return chosen;
  const planned = SPORT_IDS.find((s) => s === sport);
  if (!planned) return resolveSportCounting(settings.sportCounting).askNew ? undefined : 'count';
  // Off means ASCEND does not plan it, but what you do still counts as a training in your logbook.
  return { ...DEFAULT_ENABLED_SPORTS, ...settings.enabledSports }[planned] ? 'plan' : 'count';
}

// Whether what you did counts for your legs and your week.
export function sportCounts(settings: Parameters<typeof sportRole>[0], sport: AnySportId): boolean {
  const role = sportRole(settings, sport);
  return role !== undefined && role !== 'off';
}
